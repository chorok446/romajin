import { LYRICS_SELECTOR, getContextText, hasKana, isJapanese, keepLyricsPosition, observeLyrics, sleep, t, withTimeout } from "@/utils";
import { kuroshiroService } from "./kuroshiro.service";
import { Song, getLineKeys } from "@/translators/ai";
import { toBatches } from "@/translators/google";
import { CancelledError, getTranslationId, translatorService } from "./translator.service";
import { settingService } from "./setting.service";
import { statusService } from "./status.service";
import { TRANSLATE_ICON } from "@/constants/TRANSLATE_ICON";
import ContextNotification from "@/components/ContextNotification";
import React from "react";

// Only lyric lines have `dir="auto"` on a div.
const LINE_SELECTOR = `${LYRICS_SELECTOR} div[dir="auto"]`;
const SUB_CLASS = 'romajin-sub';
/** Shown in place of the original line, which the stylesheet hides. */
const FURIGANA_CLASS = 'romajin-furigana';

const NOTIFICATION_TIMEOUT_MS = 5000;
/** Enough for dozens of songs. */
const MAX_CACHED_LINES = 2000;
/** AI engines cost money, so songs that are skipped right away aren't translated. */
const AI_DELAY_MS = 1000;
/** Its now playing panel only has a few lines of the song. */
const SIDEBAR_SELECTOR = '.Root__right-sidebar';

/** Without a value it is still loading, or failed. */
type Conversion = { value?: string, failed?: boolean }

type Line = { line: HTMLElement, original: HTMLElement, text: string, key: string, isJapanese: boolean }

/** Songs that an AI engine translates, by their lines. */
type SongStates = Map<string, { failed: boolean, isRequesting: boolean, song: Song }>

const getSongKey = ({ lines }: Song) => JSON.stringify(lines);

/** Conversions by original line, for one combination of settings. */
class ConversionCache {
  private entries = new Map<string, Conversion>();
  private settings = '';

  /** @returns Whether the settings changed. */
  public use(settings: string): boolean {
    if (settings === this.settings) return false;
    // Pending loads keep writing to the old entries, so they can't mix with the new settings.
    this.settings = settings;
    this.entries = new Map();
    return true;
  }

  public get(text: string) {
    return this.entries.get(text)?.value;
  }

  public set(text: string, value: string) {
    this.entries.set(text, { value });
  }

  public delete(texts: string[]) {
    texts.forEach((text) => this.entries.delete(text));
  }

  /** Adds entries for the texts that have none yet, which the caller has to load. */
  public addMissing(texts: Set<string>): [string, Conversion][] {
    const missing = [...texts].filter((text) => !this.entries.has(text)).map((text): [string, Conversion] => [text, {}]);
    missing.forEach(([text, conversion]) => this.entries.set(text, conversion));
    return missing;
  }

  public removeFailed() {
    this.entries.forEach(({ failed }, text) => { if (failed) this.entries.delete(text) });
  }

  /** Lets addMissing() return these again, unless the settings changed and they are gone anyway. */
  public remove(conversions: Map<string, Conversion>) {
    conversions.forEach((conversion, text) => { if (this.entries.get(text) === conversion) this.entries.delete(text) });
  }

  /** Not while adding: songs with more lines than the limit would load forever. */
  public trim() {
    const excess = Math.max(this.entries.size - MAX_CACHED_LINES, 0);
    [...this.entries.keys()].slice(0, excess).forEach((text) => this.entries.delete(text));
  }
}

export class RomajinService {
  private contextMenu: Spicetify.ContextMenu.Item | null = null;
  private readonly readings = new ConversionCache();
  private readonly translations = new ConversionCache();
  private songs: SongStates = new Map();
  /** Tells that an AI engine is working, which takes a few seconds. */
  private readonly progress = document.createElement('div');

  public init() {
    this.initContextMenu()
    this.progress.className = 'romajin-progress';
    this.progress.setAttribute('role', 'status');
    document.body.append(this.progress);

    // Spotify remounts a line whenever it becomes (in)active. Observer callbacks run before
    // the next paint, so cached lines are restored without flickering.
    observeLyrics(() => this.renderLyric());
    window.addEventListener('romajin:settings', () => keepLyricsPosition(() => this.renderLyric()));
    // Failed lines are retried here instead of on every DOM change.
    Spicetify.Player.addEventListener('songchange', () => {
      this.removeFailed();
      this.readings.trim();
      this.translations.trim();
    })
    window.addEventListener('online', () => this.retryFailed());
    this.renderLyric()
  }

  /** Tries everything again that failed. */
  public retryFailed() {
    this.removeFailed();
    this.renderLyric(true);
    // Without lyrics on the page nothing has started. The dictionary can be loaded anyway, and
    // whether translations work again shows with the next song.
    if (statusService.get('dictionary') === 'failed') kuroshiroService.init().catch((e) => console.error('[romajin]', e));
    if (statusService.get('translation') === 'failed') {
      if ([...this.songs.values()].some(({ failed }) => !failed)) statusService.start('translation');
      else statusService.clear('translation');
    }
  }

  /**
    * Asks the AI engine again for the songs on the page.
    * @returns Whether there are any.
    */
  public async translateAgain(): Promise<boolean> {
    const songs = this.getSongs(this.getLines());
    // Those that are loading are new anyway.
    await Promise.all(songs.filter((song) => this.songs.get(getSongKey(song))?.failed !== false).map(async (song) => {
      await translatorService.deleteSaved(song);
      this.songs.delete(getSongKey(song));
      this.translations.delete(getLineKeys(song.texts));
    }));
    this.renderLyric(true);
    return songs.length > 0;
  }

  private removeFailed() {
    this.readings.removeFailed();
    this.translations.removeFailed();
    this.songs.forEach(({ failed, song }, key) => {
      if (!failed) return;
      this.songs.delete(key);
      // May be there from Google, as a fallback.
      this.translations.delete(getLineKeys(song.texts));
    });
  }

  /**
    * Renders the conversions of all visible lyric lines, loading the missing ones.
    * @param isRequested Whether the user is waiting, so that AI engines should start right away.
    */
  public renderLyric(isRequested = false): void {
    const lines = this.getLines();
    this.renderProgress(lines);
    if (lines.length === 0) return;

    const kuroshiroSetting = settingService.getKuroshiroSetting();
    const translatorSetting = settingService.getTranslatorSetting();
    const { active, engine } = translatorSetting;
    const isFurigana = kuroshiroSetting.mode === 'furigana';
    this.readings.use(JSON.stringify(kuroshiroSetting));
    if (this.translations.use(getTranslationId(translatorSetting))) this.songs = new Map();

    lines.forEach(({ line, original, text, key, isJapanese }) => {
      const reading = isJapanese ? this.readings.get(text) : undefined;
      const translation = active && isJapanese ? this.translations.get(key) ?? this.translations.get(text) : undefined;
      this.renderSub(line, original, 'beforebegin', false, translation);
      this.renderSub(line, original, 'afterend', isFurigana, reading);
      original.toggleAttribute('data-romajin-replaced', isFurigana && Boolean(reading));
    });

    const japanese = new Set(lines.filter(({ isJapanese }) => isJapanese).map(({ text }) => text));
    this.loadReadings(this.readings.addMissing(japanese));
    if (!active) return;
    if (engine === 'google') this.loadTranslations(this.translations.addMissing(japanese));
    else this.getSongs(lines).forEach((song) => this.loadSong(song, isRequested));
  }

  /** Only touches the DOM when something changed, like renderSub(). */
  private renderProgress(lines: Line[]) {
    const isShown = settingService.getTranslatorSetting().active
      && [...this.songs.values()].some(({ isRequesting }) => isRequesting)
      && this.getSongs(lines).some((song) => this.songs.get(getSongKey(song))?.isRequesting);
    const text = isShown ? t('translating') : '';
    if (this.progress.textContent !== text) this.progress.textContent = text;
  }

  private getLines(): Line[] {
    const lines = [...document.querySelectorAll<HTMLElement>(LINE_SELECTOR)].flatMap((line) => {
      const original = line.querySelector<HTMLElement>(`:scope > div:not(.${SUB_CLASS})`);
      return original ? [{ line, original, text: original.textContent ?? '' }] : [];
    });
    const isJapaneseLine = this.getJapaneseLines(lines);
    const keys = new Map<Element | null, string[]>();
    const blocks = lines.map(({ line }) => line.closest(LYRICS_SELECTOR));
    new Set(blocks).forEach((block) => keys.set(block, getLineKeys(lines.filter((_, i) => blocks[i] === block).map(({ text }) => text))));
    return lines.map((line, i) => ({ ...line, key: keys.get(blocks[i])!.shift()!, isJapanese: isJapaneseLine[i] }));
  }

  /** Complete songs with Japanese lines, normally only one. */
  private getSongs(lines: Line[]): Song[] {
    const blocks = new Map<Element, Line[]>();
    lines.forEach((line) => {
      const block = line.line.closest(LYRICS_SELECTOR)!;
      if (!block.closest(SIDEBAR_SELECTOR)) blocks.set(block, [...blocks.get(block) ?? [], line]);
    });
    const { name: title, artists } = (Spicetify.Player.data?.item ?? {}) as { name?: string, artists?: { name: string }[] };
    return [...blocks.values()].map((block) => ({
      title,
      artist: artists?.map(({ name }) => name).join(', '),
      lines: block.map(({ text }) => text).filter((text) => text.trim()),
      texts: block.filter(({ isJapanese }) => isJapanese).map(({ text }) => text),
    })).filter(({ texts }) => texts.length > 0);
  }

  /**
    * Lines with only kanji are Chinese, unless there is kana elsewhere in the song. While songs
    * change, the lyrics of both can be on the page, so this looks at each block of lyrics. A preview
    * may only have lines with kanji, but shares them with the full lyrics.
    */
  private getJapaneseLines(lines: { line: HTMLElement, text: string }[]): boolean[] {
    const blocks = lines.map(({ line }) => line.closest(LYRICS_SELECTOR));
    const japaneseBlocks = new Set(blocks.filter((_, i) => hasKana(lines[i].text)));
    const known = new Set(lines.filter((_, i) => japaneseBlocks.has(blocks[i])).map(({ text }) => text));
    return lines.map(({ text }, i) => isJapanese(text, japaneseBlocks.has(blocks[i]) || known.has(text)));
  }

  /**
    * Adds, updates or removes one sub line. Must not touch the DOM when nothing changed,
    * otherwise the observer would trigger itself forever.
    */
  private renderSub(line: HTMLElement, original: HTMLElement, position: 'beforebegin' | 'afterend', isFurigana: boolean, value?: string) {
    const current = line.querySelector<HTMLElement>(`:scope > .${SUB_CLASS}[data-position="${position}"]`);
    if (!value) {
      current?.remove();
      return;
    }
    if (current?.dataset.value === value && current.classList.contains(FURIGANA_CLASS) === isFurigana) return;

    const sub = current ?? document.createElement('div');
    sub.className = isFurigana ? `${SUB_CLASS} ${FURIGANA_CLASS}` : SUB_CLASS;
    sub.dataset.position = position;
    sub.dataset.value = value;
    // Only furigana is HTML (<ruby>); kuroshiroService escapes its input in that mode.
    if (isFurigana) sub.innerHTML = value;
    else sub.textContent = value;
    if (!current) original.insertAdjacentElement(position, sub);
  }

  private async loadReadings(missing: [string, Conversion][]) {
    if (missing.length === 0) return;
    const errors = new Set<unknown>();
    await Promise.all(missing.map(async ([text, conversion]) => {
      try {
        conversion.value = await kuroshiroService.convert(text);
      } catch (e) {
        conversion.failed = true;
        errors.add(e);
      }
    }));
    errors.forEach((e) => console.error('[romajin]', e));
    keepLyricsPosition(() => this.renderLyric());
  }

  private async loadTranslations(missing: [string, Conversion][]) {
    const conversions = new Map(missing);
    // One after another, so that long lyrics don't run into Google's limits.
    for (const texts of toBatches([...conversions.keys()])) {
      try {
        const translations = await translatorService.translateBatch(texts);
        texts.forEach((text, i) => {
          conversions.get(text)!.value = translations[i];
          conversions.delete(text);
        });
      } catch (e) {
        if (e instanceof CancelledError) {
          this.translations.remove(conversions);
          this.renderLyric();
          return;
        }
        console.error('[romajin]', e);
        texts.forEach((text) => {
          conversions.get(text)!.failed = true;
          conversions.delete(text);
        });
      }
      keepLyricsPosition(() => this.renderLyric());
    }
  }

  /** With an AI engine, which needs the whole song for the context. */
  private async loadSong(song: Song, isRequested: boolean) {
    const { songs } = this;
    const key = getSongKey(song);
    if (songs.has(key) || getLineKeys(song.texts).every((line) => this.translations.get(line) !== undefined)) return;
    const state = { failed: false, isRequesting: false, song };
    songs.set(key, state);
    try {
      let result = await translatorService.getSaved(song);
      if (result) {
        // Someone may be waiting for the next attempt after a failure.
        if (statusService.get('translation') === 'retrying') statusService.clear('translation');
      } else {
        if (!isRequested) {
          await sleep(AI_DELAY_MS);
          const isShown = this.getSongs(this.getLines()).some((shown) => getSongKey(shown) === key);
          if (!isShown || !settingService.getTranslatorSetting().active) {
            songs.delete(key);
            return;
          }
        }
        if (songs !== this.songs) return;
        state.isRequesting = true;
        this.renderLyric();
        result = await translatorService.translateSong(song).finally(() => { state.isRequesting = false });
      }
      // The settings changed, so this isn't what the user wants anymore.
      if (songs !== this.songs) return;
      result.translations.forEach((value, line) => this.translations.set(line, value));
      if (result.isFallback) state.failed = true;
      else songs.delete(key);
    } catch (e) {
      if (e instanceof CancelledError) {
        songs.delete(key);
      } else {
        state.failed = true;
        console.error('[romajin]', e);
      }
    }
    keepLyricsPosition(() => this.renderLyric());
  }

  private initContextMenu() {
    if (this.contextMenu) this.contextMenu.deregister()

    let selectedText = "";

    this.contextMenu = new Spicetify.ContextMenu.Item(
      t('contextMenu'),
      async () => {
        const ori = selectedText;
        const setting = settingService.getKuroshiroSetting();
        // Shows what there is after a while. The dictionary alone can take minutes on a slow connection.
        const orUndefined = (task: Promise<string>) => withTimeout(task, NOTIFICATION_TIMEOUT_MS, 'Too slow for the notification')
          .catch((e) => {
            if (!(e instanceof CancelledError)) console.error('[romajin]', e);
            return undefined;
          });
        const [romaji, translated] = await Promise.all([
          // The notification shows plain text, but furigana is HTML.
          orUndefined(kuroshiroService.convert(ori, setting.mode === 'furigana' ? { ...setting, mode: 'spaced' } : setting)),
          settingService.getTranslatorSetting().active
            ? orUndefined(translatorService.translateTitle(ori))
            : undefined,
        ]);
        Spicetify.showNotification(React.createElement(ContextNotification, {
          ori,
          romaji: romaji ?? (translated ? undefined : t('notReady')),
          translated
        }) as any, false, 3500)
      },
      () => {
        selectedText = getContextText() ?? '';
        return isJapanese(selectedText);
      },
      TRANSLATE_ICON as any
    )
    this.contextMenu.register()
  }
}

export const romajinService = new RomajinService()
