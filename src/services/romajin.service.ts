import { LYRICS_SELECTOR, getContextText, hasKana, isJapanese, keepLyricsPosition, observeLyrics, t, withTimeout } from "@/utils";
import { kuroshiroService } from "./kuroshiro.service";
import { CancelledError, translatorService } from "./translator.service";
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

/** Without a value it is still loading, or failed. */
type Conversion = { value?: string, failed?: boolean }

/** Conversions by original line, for one combination of settings. */
class ConversionCache {
  private entries = new Map<string, Conversion>();
  private settings = '';

  public use(settings: string) {
    if (settings === this.settings) return;
    // Pending loads keep writing to the old entries, so they can't mix with the new settings.
    this.settings = settings;
    this.entries = new Map();
  }

  public get(text: string) {
    return this.entries.get(text)?.value;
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

  public init() {
    this.initContextMenu()

    // Spotify remounts a line whenever it becomes (in)active. Observer callbacks run before
    // the next paint, so cached lines are restored without flickering.
    observeLyrics(() => this.renderLyric());
    window.addEventListener('romajin:settings', () => keepLyricsPosition(() => this.renderLyric()));
    // Failed lines are retried here instead of on every DOM change.
    Spicetify.Player.addEventListener('songchange', () => {
      [this.readings, this.translations].forEach((cache) => {
        cache.removeFailed();
        cache.trim();
      });
    })
    window.addEventListener('online', () => this.retryFailed());
    this.renderLyric()
  }

  /** Tries everything again that failed. */
  public retryFailed() {
    this.readings.removeFailed();
    this.translations.removeFailed();
    this.renderLyric();
    // Without lyrics on the page nothing has started. The dictionary can be loaded anyway, and
    // whether translations work again shows with the next song.
    if (statusService.get('dictionary') === 'failed') kuroshiroService.init().catch((e) => console.error('[romajin]', e));
    if (statusService.get('translation') === 'failed') statusService.clear('translation');
  }

  /**
    * Renders the conversions of all visible lyric lines, loading the missing ones.
    */
  public renderLyric(): void {
    const lines = [...document.querySelectorAll<HTMLElement>(LINE_SELECTOR)].flatMap((line) => {
      const original = line.querySelector<HTMLElement>(`:scope > div:not(.${SUB_CLASS})`);
      return original ? [{ line, original, text: original.textContent ?? '' }] : [];
    });
    if (lines.length === 0) return;

    const kuroshiroSetting = settingService.getKuroshiroSetting();
    const { active, targetLanguage } = settingService.getTranslatorSetting();
    const isFurigana = kuroshiroSetting.mode === 'furigana';
    this.readings.use(JSON.stringify(kuroshiroSetting));
    this.translations.use(targetLanguage);

    const isJapaneseLine = this.getJapaneseLines(lines);
    lines.forEach(({ line, original, text }, i) => {
      const reading = isJapaneseLine[i] ? this.readings.get(text) : undefined;
      const translation = active && isJapaneseLine[i] ? this.translations.get(text) : undefined;
      this.renderSub(line, original, 'beforebegin', false, translation);
      this.renderSub(line, original, 'afterend', isFurigana, reading);
      original.toggleAttribute('data-romajin-replaced', isFurigana && Boolean(reading));
    });

    const japanese = new Set(lines.filter((_, i) => isJapaneseLine[i]).map(({ text }) => text));
    this.loadReadings(this.readings.addMissing(japanese));
    if (active) this.loadTranslations(this.translations.addMissing(japanese));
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
    for (const texts of translatorService.toBatches([...conversions.keys()])) {
      try {
        const translations = await translatorService.translate(texts);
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
            ? orUndefined(translatorService.translate([ori]).then(([val]) => val))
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
