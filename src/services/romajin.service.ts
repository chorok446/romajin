import { getContextText, isJapanese, isOutsidePlayer, t } from "@/utils";
import { kuroshiroService } from "./kuroshiro.service";
import { translatorService } from "./translator.service";
import { settingService } from "./setting.service";
import { TRANSLATE_ICON } from "@/constants/TRANSLATE_ICON";
import ContextNotification from "@/components/ContextNotification";
import React from "react";

// Spotify's class names are hashed and change between releases, so match on what is stable:
// the inline color variables of the lyrics wrapper (full page and now playing panel)
// and the `dir="auto"` that only lyric lines have on a div.
const LINE_SELECTOR = '[style*="--lyrics-color-active"] div[dir="auto"]';
const SUB_CLASS = 'romajin-sub';
/** Shown in place of the original line, which the stylesheet hides. */
const FURIGANA_CLASS = 'romajin-furigana';

type Conversion = { romaji?: string, translation?: string, failed?: boolean }

export class RomajinService {
  private contextMenu: Spicetify.ContextMenu.Item | null = null;
  /** Conversions by original line. An entry without values is still loading. */
  private cache = new Map<string, Conversion>();
  private settings = '';

  public async init() {
    await kuroshiroService.init()
    this.initContextMenu()

    // Spotify remounts a line whenever it becomes (in)active. Observer callbacks run before
    // the next paint, so cached lines are restored without flickering.
    new MutationObserver((records) => {
      if (records.some(isOutsidePlayer)) this.renderLyric();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    window.addEventListener('romajin:settings', () => this.renderLyric());
    Spicetify.Player.addEventListener('songchange', () => {
      this.cache.forEach((val, key) => { if (val.failed) this.cache.delete(key) })
    })
    this.renderLyric()
  }

  /**
    * Renders the conversions of all visible lyric lines, loading the missing ones.
    */
  public renderLyric(): void {
    const lines = document.querySelectorAll<HTMLElement>(LINE_SELECTOR);
    if (lines.length === 0) return;

    const kuroshiroSetting = settingService.getKuroshiroSetting();
    const isFurigana = kuroshiroSetting.mode === 'furigana';
    const settings = JSON.stringify([settingService.getTranslatorSetting(), kuroshiroSetting]);
    if (settings !== this.settings) {
      // Pending loads keep writing to the old map, so they can't mix with the new settings.
      this.settings = settings;
      this.cache = new Map();
    }

    const missing = new Set<string>();
    lines.forEach((line) => {
      const original = line.querySelector<HTMLElement>(`:scope > div:not(.${SUB_CLASS})`);
      if (!original) return;
      const text = original.textContent ?? '';
      const conversion = isJapanese(text) ? this.cache.get(text) : {};
      if (!conversion) missing.add(text);
      this.renderSub(line, original, 'beforebegin', false, conversion?.translation);
      this.renderSub(line, original, 'afterend', isFurigana, conversion?.romaji);
      original.toggleAttribute('data-romajin-replaced', isFurigana && Boolean(conversion?.romaji));
    });

    if (missing.size > 0) this.load([...missing], this.cache);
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

  private async load(texts: string[], cache: Map<string, Conversion>) {
    const conversions = texts.map((text) => {
      const conversion: Conversion = {};
      cache.set(text, conversion);
      return conversion;
    });

    const romaji = Promise.all(texts.map(async (text, i) => {
      conversions[i].romaji = await kuroshiroService.convert(text);
    }));
    const translation = settingService.getTranslatorSetting().active
      ? translatorService.translate(texts).then((res) => res.forEach((val, i) => { conversions[i].translation = val }))
      : Promise.resolve();

    await Promise.all([romaji, translation].map((task) => (task as Promise<unknown>)
      .catch((e) => {
        console.error('[romajin]', e);
        // Retried on the next song instead of on every DOM change.
        conversions.forEach((conversion) => { conversion.failed = true });
      })
      .then(() => this.renderLyric())
    ));
  }

  private initContextMenu() {
    if (this.contextMenu) this.contextMenu.deregister()

    let selectedText = "";

    this.contextMenu = new Spicetify.ContextMenu.Item(
      t('contextMenu'),
      async () => {
        const ori = selectedText;
        const translated = settingService.getTranslatorSetting().active
          ? await translatorService.translate([ori]).then(([val]) => val).catch((e) => {
            console.error('[romajin]', e);
            return undefined;
          })
          : undefined;
        Spicetify.showNotification(React.createElement(ContextNotification, {
          ori,
          romaji: await kuroshiroService.convert(ori),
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
