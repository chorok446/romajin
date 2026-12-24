import { PlayerPanel, getNativeButton } from '@/components/PlayerPanel';

const WRAPPER_SELECTOR = '[style*="--lyrics-color-active"]';
const SCROLL_IDLE_MS = 2500;

/** Exposes playback state to romajin.extension.scss, which does the Apple Music look. */
export class LyricStyleService {
  private cover = '';
  private panel!: PlayerPanel;
  /** Stands in for the lyrics page when a track has no lyrics. */
  private readonly emptyPage = document.createElement('div');
  private readonly viewport = new ResizeObserver(([{ target }]) => {
    document.documentElement.style.setProperty('--romajin-viewport', `${target.clientHeight}px`);
  });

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

    const update = () => { this.updateCover(); this.mountPanel(); this.updateEmptyPage(); this.markLines() };
    Spicetify.Player.addEventListener('songchange', update);
    new MutationObserver(update).observe(document.body, { childList: true, subtree: true, attributeFilter: ['data-active'] });
    update();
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
    if (url) style.setProperty('--romajin-cover', `url(${JSON.stringify(url)})`);
    else style.removeProperty('--romajin-cover');
  }

  /**
    * Puts the player into the full lyrics page. Only that page starts with an empty background
    * div, the now playing panel doesn't. React never adds children to it, so it's safe to use.
    */
  private mountPanel() {
    const pages = [...document.querySelectorAll<HTMLElement>(WRAPPER_SELECTOR)].filter(({ firstElementChild: first }) =>
      first?.tagName === 'DIV' && (!first.hasChildNodes() || first === this.panel.element.parentElement));
    pages.forEach((page) => { page.dataset.romajinPage = '' });

    // Always the same page if there are several, so that they don't take the panel from each other.
    const page = pages[pages.length - 1];
    if (!page || page.contains(this.panel.element)) return;
    page.firstElementChild!.append(this.panel.element);
    this.panel.refresh();

    // The page is as tall as its lyrics, so the visible height has to come from the scroller.
    let scroller = page.parentElement;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    this.viewport.disconnect();
    this.viewport.observe(scroller ?? document.documentElement);
  }

  /**
    * Without lyrics, Spotify's fullscreen view falls back to the plain cover. Its lyrics button
    * stays active then, unlike when the user picked the cover or a video or ad is playing.
    */
  private updateEmptyPage() {
    const cinema = document.querySelector('.over-cinema-scroll')?.parentElement;
    const isLyricsMode = getNativeButton('web-player.lyrics.title')?.dataset.active === 'true';
    if (!cinema || !isLyricsMode || document.querySelector(`${WRAPPER_SELECTOR}[data-romajin-page]`)) {
      this.emptyPage.remove();
      return;
    }
    if (this.emptyPage.parentElement === cinema) return;

    const background = document.createElement('div');
    background.append(this.panel.element);
    this.emptyPage.className = 'romajin-empty';
    this.emptyPage.dataset.romajinPage = '';
    this.emptyPage.replaceChildren(background);
    cinema.append(this.emptyPage);
    this.panel.refresh();
    this.viewport.disconnect();
    this.viewport.observe(this.emptyPage);
  }

  /**
    * Marks every synced line as past/active/future with its distance to the active line.
    * Only sets attributes, which the observers don't listen to.
    */
  private markLines() {
    document.querySelectorAll(WRAPPER_SELECTOR).forEach((wrapper) => {
      const lines = [...wrapper.querySelectorAll<HTMLElement>('div[dir="auto"]')];

      // In synced lyrics the active line is the only one without a pointer cursor.
      // Lines in the same state share a class name, so one style lookup per class is enough.
      const clickable = new Map<string, boolean>();
      lines.forEach((line) => {
        if (!clickable.has(line.className)) clickable.set(line.className, getComputedStyle(line).cursor === 'pointer');
      });
      const inactive = lines.filter((line) => clickable.get(line.className));
      const active = inactive.length === lines.length - 1
        ? lines.findIndex((line) => !clickable.get(line.className))
        : -1;

      lines.forEach((line, i) => {
        if (active === -1) {
          delete line.dataset.romajinState;
          return;
        }
        line.dataset.romajinState = i === active ? 'active' : i < active ? 'past' : 'future';
        line.style.setProperty('--romajin-distance', String(Math.min(Math.abs(i - active), 5)));
      });
    });
  }
}

export const lyricStyleService = new LyricStyleService();
