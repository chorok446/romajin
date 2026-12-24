const WRAPPER_SELECTOR = '[style*="--lyrics-color-active"]';
const SCROLL_IDLE_MS = 2500;

/** Exposes playback state to romajin.extension.scss, which does the Apple Music look. */
export class LyricStyleService {
  private cover = '';

  public init() {
    const root = document.documentElement;

    // Unblur everything while the user is browsing the lyrics.
    let timer: ReturnType<typeof setTimeout>;
    document.addEventListener('wheel', () => {
      root.toggleAttribute('data-romajin-scrolling', true);
      clearTimeout(timer);
      timer = setTimeout(() => root.removeAttribute('data-romajin-scrolling'), SCROLL_IDLE_MS);
    }, { passive: true });

    const update = () => { this.updateCover(); this.markLines() };
    Spicetify.Player.addEventListener('songchange', update);
    new MutationObserver(update).observe(document.body, { childList: true, subtree: true });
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
    const { style } = document.documentElement;
    if (url) style.setProperty('--romajin-cover', `url(${JSON.stringify(url)})`);
    else style.removeProperty('--romajin-cover');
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
