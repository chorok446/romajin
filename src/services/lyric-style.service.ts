import { NATIVE_BUTTONS, PlayerPanel, getNativeButton } from '@/components/PlayerPanel';
import { settingService } from './setting.service';
import { statusService } from './status.service';
import { LYRICS_SELECTOR, isOutsidePlayer, keepLyricsPosition, observeLyrics } from '@/utils';

const SCROLL_IDLE_MS = 2500;
const BACKDROP_SIZE = 128;
const CINEMA_MODES = ['artwork', 'hero', 'canvas'];
const LYRICS_SCALES = { small: '0.85', medium: '1', large: '1.15', extraLarge: '1.3' };
/** Relative to the kanji below. */
const FURIGANA_SIZES = { small: '0.32em', medium: '0.4em', large: '0.5em', extraLarge: '0.6em' };
/** Relative to the original line. */
const TRANSLATION_SIZES = { small: '0.45em', medium: '0.55em', large: '0.68em', extraLarge: '0.8em' };
const SCROLL_KEYS = ['PageUp', 'PageDown', 'Home', 'End'];

/**
  * Blurs the cover once into a small image, which is cheaper to draw than a CSS filter over the
  * whole screen.
  */
async function createBackdrop(url: string) {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = BACKDROP_SIZE;
  const context = canvas.getContext('2d')!;
  context.filter = 'blur(8px) saturate(1.6) brightness(0.42)';
  // Larger than the canvas, because the blur fades out at the edges.
  context.drawImage(image, -24, -24, BACKDROP_SIZE + 48, BACKDROP_SIZE + 48);
  return canvas.toDataURL();
}

/** Set by spicetify-creator, from nameId in settings.json. */
const STYLE_ID = 'romajin';
const STYLE_CONDITIONS = { app: 'min-width', lyrics: 'min-height' };
const styleRules = new Map<string, { media: MediaList, original: string }[]>();

/** Turns the part of the stylesheet off that is wrapped in an always true media query, see app.scss. */
function setStyleActive(name: keyof typeof STYLE_CONDITIONS, active: boolean) {
  if (!styleRules.has(name)) {
    const sheet = (document.getElementById(STYLE_ID) as HTMLStyleElement | null)?.sheet;
    // Sass merges nested media queries into "(min-width: 0) and ...", so there are several.
    const condition = new RegExp(`^\\(${STYLE_CONDITIONS[name]}: *0(px)?\\)`);
    styleRules.set(name, [...sheet?.cssRules ?? []]
      .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule && condition.test(rule.media.mediaText))
      .map(({ media }) => ({ media, original: media.mediaText })));
  }
  styleRules.get(name)!.forEach(({ media, original }) => {
    const text = active ? original : 'not all';
    if (media.mediaText !== text) media.mediaText = text;
  });
}

/** Exposes playback state to romajin.extension.scss, which does the Apple Music look. */
export class LyricStyleService {
  private cover = '';
  /** Whether lines with a class are clickable. Spotify has one class per state. */
  private readonly clickable = new Map<string, boolean>();
  /** Classes and states of the lines after the last run of markLines(). */
  private readonly lineKeys = new WeakMap<Element, string>();
  private panel!: PlayerPanel;
  private enabled = true;
  /** Set when Spotify's page isn't what this expects. Its own look stays until the next start. */
  private broken = false;
  /** Laid over the cover, artist photo and Canvas modes of Spotify's fullscreen view. */
  private readonly cinemaPage = document.createElement('div');

  public init() {
    const root = document.documentElement;
    this.panel = new PlayerPanel();
    // The size is 0 when the panel is unmounted or the page is too narrow for it.
    new ResizeObserver(([{ contentRect }]) => {
      root.toggleAttribute('data-romajin-player', contentRect.width > 0);
    }).observe(this.panel.element);

    // Unblur everything while the user is browsing the lyrics.
    let timer: ReturnType<typeof setTimeout>;
    const showAll = () => {
      root.toggleAttribute('data-romajin-scrolling', true);
      clearTimeout(timer);
      timer = setTimeout(() => root.removeAttribute('data-romajin-scrolling'), SCROLL_IDLE_MS);
    };
    // Not 'scroll', which also fires when Spotify follows the song.
    document.addEventListener('wheel', ({ target }) => {
      if (target instanceof Element && target.closest(LYRICS_SELECTOR)) showAll();
    }, { passive: true });
    let isDragging = false;
    document.addEventListener('pointerdown', ({ target }) => {
      // Scrollbars are next to what they scroll.
      const scrolled = target instanceof Element ? target.closest('.os-scrollbar')?.parentElement : null;
      if (!scrolled?.querySelector(`${LYRICS_SELECTOR}[data-romajin-page]`)) return;
      isDragging = true;
      clearTimeout(timer);
      root.toggleAttribute('data-romajin-scrolling', true);
    }, { capture: true });
    ['pointerup', 'pointercancel'].forEach((type) => document.addEventListener(type, () => {
      if (isDragging) showAll();
      isDragging = false;
    }, { capture: true }));
    document.addEventListener('keydown', ({ key, target }) => {
      const isTyping = target instanceof Element && target.matches('input, textarea, select, [contenteditable="true"]');
      if (SCROLL_KEYS.includes(key) && !isTyping && root.hasAttribute('data-romajin-lyrics')) showAll();
    });

    // Below the fold are Spotify's info cards. Scroll the page away like the view it covers.
    document.addEventListener('scroll', ({ target }) => {
      if (target instanceof HTMLElement && this.cinemaPage.parentElement?.contains(target) && target.scrollHeight > target.clientHeight) {
        this.cinemaPage.style.transform = `translateY(${-target.scrollTop}px)`;
      }
    }, { capture: true, passive: true });

    let frame = 0;
    const update = () => this.guard(() => {
      frame = 0;
      this.updateCover();
      // Not both: while Spotify animates between modes, they would keep taking the panel from each other.
      if (!this.updateCinemaPage()) this.mountPanel();
      // The queue and device panels. The sidebar has others, which keep Spotify's look.
      root.toggleAttribute('data-romajin-sidebar', NATIVE_BUTTONS.some(({ key }) => getNativeButton(key)?.dataset.active === 'true'));
    });
    const applySettings = () => {
      const { app, lyrics, hideSung, blur, lyricsSize, furiganaSize, translationSize } = settingService.getStyleSetting();
      this.enabled = lyrics && !this.broken;
      setStyleActive('app', app);
      setStyleActive('lyrics', this.enabled);
      root.toggleAttribute('data-romajin-keep-sung', !hideSung);
      root.toggleAttribute('data-romajin-sharp', !blur);
      keepLyricsPosition(() => {
        root.style.setProperty('--romajin-lyrics-scale', LYRICS_SCALES[lyricsSize]);
        root.style.setProperty('--romajin-furigana-size', FURIGANA_SIZES[furiganaSize]);
        root.style.setProperty('--romajin-translation-size', TRANSLATION_SIZES[translationSize]);
      });
      update();
    };
    window.addEventListener('romajin:settings', applySettings);
    Spicetify.Player.addEventListener('songchange', update);
    new MutationObserver((records) => {
      if (!frame && records.some(isOutsidePlayer)) frame = requestAnimationFrame(update);
    }).observe(document.body, { childList: true, subtree: true, attributeFilter: ['aria-checked', 'data-active'] });
    // Right away, so that remounted lines don't flicker. The rest can wait for the next frame.
    observeLyrics(() => this.guard(() => this.markLines()));
    applySettings();
    this.guard(() => this.markLines());
  }

  /** Goes back to Spotify's own look after an error, instead of leaving a page half changed. */
  private guard(task: () => void) {
    if (this.broken) return;
    try {
      task();
    } catch (e) {
      console.error('[romajin]', e);
      this.broken = true;
      this.enabled = false;
      setStyleActive('lyrics', false);
      this.panel.element.remove();
      this.cinemaPage.remove();
      ['data-romajin-player', 'data-romajin-cinema', 'data-romajin-sidebar'].forEach((name) => document.documentElement.removeAttribute(name));
      statusService.fail('look', 'restartHint');
    }
  }

  /**
    * Runs on every DOM change too, because 'songchange' doesn't fire for the track that is
    * restored on startup.
    */
  private updateCover() {
    // Only the lyrics page and the panels next to it show the cover.
    if (!this.enabled) return;

    // Urls are either spotify:image:<id> or https on one of several image hosts.
    const images = (Spicetify.Player.data?.item as { images?: { url: string, label: string }[] } | undefined)?.images;
    const url = (images?.find(({ label }) => label === 'xlarge') ?? images?.[0])?.url
      .replace(/^spotify:image:/, 'https://i.scdn.co/image/') ?? '';
    if (url === this.cover) return;

    this.cover = url;
    this.panel.setCover(url);
    const { style } = document.documentElement;
    if (!url) {
      style.removeProperty('--romajin-backdrop');
      return;
    }
    createBackdrop(url).then(
      (backdrop) => { if (url === this.cover) style.setProperty('--romajin-backdrop', `url(${backdrop})`) },
      (e) => {
        console.error('[romajin]', e);
        if (url === this.cover) style.removeProperty('--romajin-backdrop');
      }
    );
  }

  /**
    * Puts the player into the full lyrics page. Only that page starts with an empty background
    * div, the now playing panel doesn't. React never adds children to it, so it's safe to use.
    */
  private mountPanel() {
    const pages = [...document.querySelectorAll<HTMLElement>(LYRICS_SELECTOR)].filter(({ firstElementChild: first }) =>
      first?.tagName === 'DIV' && (!first.hasChildNodes() || first === this.panel.element.parentElement));
    // Spotify can reuse the elements of a page for something else.
    document.querySelectorAll<HTMLElement>('[data-romajin-page]').forEach((page) => {
      if (!pages.includes(page)) delete page.dataset.romajinPage;
    });
    pages.forEach((page) => { page.dataset.romajinPage = '' });
    document.documentElement.toggleAttribute('data-romajin-lyrics', pages.length > 0);

    // Always the same page if there are several, so that they don't take the panel from each other.
    const page = pages[pages.length - 1];
    if (!this.enabled || !page) {
      this.panel.element.remove();
      return;
    }
    if (page.contains(this.panel.element)) return;
    page.firstElementChild!.append(this.panel.element);
    this.panel.refresh();
  }

  /**
    * Spotify also shows the cover mode for tracks without lyrics. There are no mode buttons
    * during ads and podcasts, so those keep Spotify's own look.
    * @returns Whether the page is shown.
    */
  private updateCinemaPage(): boolean {
    const cinema = document.querySelector('.over-cinema-scroll')?.parentElement;
    const mode = cinema?.querySelector<HTMLButtonElement>('button[role="radio"][aria-checked="true"]')?.value;
    if (!this.enabled || !cinema || !mode || !CINEMA_MODES.includes(mode)) {
      this.cinemaPage.remove();
      document.documentElement.removeAttribute('data-romajin-cinema');
      return false;
    }

    document.documentElement.dataset.romajinCinema = mode;
    cinema.dataset.romajinCinemaView = '';
    this.cinemaPage.className = `romajin-cinema romajin-${mode}`;
    if (this.cinemaPage.parentElement === cinema && this.cinemaPage.contains(this.panel.element)) return true;

    const background = document.createElement('div');
    background.append(this.panel.element);
    this.cinemaPage.dataset.romajinPage = '';
    this.cinemaPage.style.transform = '';
    this.cinemaPage.replaceChildren(background);
    cinema.append(this.cinemaPage);
    this.panel.refresh();
    return true;
  }

  /**
    * Marks every synced line as past/active/future with its distance to the active line.
    * Only sets attributes, which the observers don't listen to.
    */
  private markLines() {
    document.querySelectorAll(LYRICS_SELECTOR).forEach((wrapper) => {
      const lines = [...wrapper.querySelectorAll<HTMLElement>('div[dir="auto"]')];
      // Reading styles is slow, and most DOM changes have nothing to do with the lyrics.
      const getKey = () => lines.map(({ className, dataset }) => `${className}:${dataset.romajinState}`).join();
      if (this.lineKeys.get(wrapper) === getKey()) return;

      // In synced lyrics the active line is the only one without a pointer cursor.
      const clickable = new Map(this.clickable);
      lines.forEach((line) => {
        if (!clickable.has(line.className)) clickable.set(line.className, getComputedStyle(line).cursor === 'pointer');
      });
      const inactive = lines.filter((line) => clickable.get(line.className));
      const active = inactive.length === lines.length - 1
        ? lines.findIndex((line) => !clickable.get(line.className))
        : -1;
      if (active !== -1) clickable.forEach((value, className) => this.clickable.set(className, value));

      lines.forEach((line, i) => {
        if (active === -1) {
          delete line.dataset.romajinState;
          return;
        }
        line.dataset.romajinState = i === active ? 'active' : i < active ? 'past' : 'future';
        line.dataset.romajinDistance = String(Math.min(Math.abs(i - active), 5));
      });
      // Spotify may be halfway through changing lines, so look again next time if there is no active one.
      if (active === -1) this.lineKeys.delete(wrapper);
      else this.lineKeys.set(wrapper, getKey());
    });
  }
}

export const lyricStyleService = new LyricStyleService();
