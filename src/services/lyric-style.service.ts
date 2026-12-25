import { NATIVE_BUTTONS, PlayerPanel, getNativeButton } from '@/components/PlayerPanel';
import { isOutsidePlayer } from '@/utils';

const WRAPPER_SELECTOR = '[style*="--lyrics-color-active"]';
const SCROLL_IDLE_MS = 2500;
const BACKDROP_SIZE = 128;
const CINEMA_MODES = ['artwork', 'hero', 'canvas'];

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

/** Exposes playback state to romajin.extension.scss, which does the Apple Music look. */
export class LyricStyleService {
  private cover = '';
  /** Whether lines with a class are clickable. Spotify has one class per state. */
  private readonly clickable = new Map<string, boolean>();
  /** Classes and states of the lines after the last run of markLines(). */
  private readonly lineKeys = new WeakMap<Element, string>();
  private panel!: PlayerPanel;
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
    document.addEventListener('wheel', () => {
      root.toggleAttribute('data-romajin-scrolling', true);
      clearTimeout(timer);
      timer = setTimeout(() => root.removeAttribute('data-romajin-scrolling'), SCROLL_IDLE_MS);
    }, { passive: true });

    // Below the fold are Spotify's info cards. Scroll the page away like the view it covers.
    document.addEventListener('scroll', ({ target }) => {
      if (target instanceof HTMLElement && this.cinemaPage.parentElement?.contains(target) && target.scrollHeight > target.clientHeight) {
        this.cinemaPage.style.transform = `translateY(${-target.scrollTop}px)`;
      }
    }, { capture: true, passive: true });

    let frame = 0;
    const update = () => {
      frame = 0;
      this.updateCover();
      // Not both: while Spotify animates between modes, they would keep taking the panel from each other.
      if (!this.updateCinemaPage()) this.mountPanel();
      // The queue and device panels. The sidebar has others, which keep Spotify's look.
      root.toggleAttribute('data-romajin-sidebar', NATIVE_BUTTONS.some(({ key }) => getNativeButton(key)?.dataset.active === 'true'));
    };
    Spicetify.Player.addEventListener('songchange', update);
    new MutationObserver((records) => {
      if (!records.some(isOutsidePlayer)) return;
      // Right away, so that remounted lines don't flicker. The rest can wait for the next frame.
      this.markLines();
      frame ||= requestAnimationFrame(update);
    }).observe(document.body, { childList: true, subtree: true, attributeFilter: ['aria-checked', 'data-active'] });
    update();
    this.markLines();
  }

  /**
    * Runs on every DOM change too, because 'songchange' doesn't fire for the track that is
    * restored on startup.
    */
  private updateCover() {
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
    const pages = [...document.querySelectorAll<HTMLElement>(WRAPPER_SELECTOR)].filter(({ firstElementChild: first }) =>
      first?.tagName === 'DIV' && (!first.hasChildNodes() || first === this.panel.element.parentElement));
    pages.forEach((page) => { page.dataset.romajinPage = '' });
    document.documentElement.toggleAttribute('data-romajin-lyrics', pages.length > 0);

    // Always the same page if there are several, so that they don't take the panel from each other.
    const page = pages[pages.length - 1];
    if (!page || page.contains(this.panel.element)) return;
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
    if (!cinema || !mode || !CINEMA_MODES.includes(mode)) {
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
    document.querySelectorAll(WRAPPER_SELECTOR).forEach((wrapper) => {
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
      this.lineKeys.set(wrapper, getKey());
    });
  }
}

export const lyricStyleService = new LyricStyleService();
