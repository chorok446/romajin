/**
 * The parent of the lyric lines, on the full page and in the now playing panel. Spotify's class
 * names are hashed and change between releases, but these inline color variables are stable.
 */
export const LYRICS_SELECTOR = '[style*="--lyrics-color-active"]';
const FALLBACK_MS = 500;

/** The player updates its own text several times per second, which never affects the lyrics. */
export function isOutsidePlayer({ target }: MutationRecord): boolean {
  return !(target instanceof Element ? target : target.parentElement)?.closest('.romajin-player');
}

function affectsLyrics({ target, addedNodes }: MutationRecord): boolean {
  if ((target instanceof Element ? target : target.parentElement)?.closest(LYRICS_SELECTOR)) return true;
  return [...addedNodes].some((node) => node instanceof Element
    && (node.matches(LYRICS_SELECTOR) || node.querySelector(LYRICS_SELECTOR) !== null));
}

const lyricsCallbacks: (() => void)[] = [];

function startObservingLyrics() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    clearTimeout(timer);
    timer = undefined;
    lyricsCallbacks.forEach((callback) => {
      // One feature shouldn't take the others with it.
      try { callback() } catch (e) { console.error('[romajin]', e) }
    });
  };
  new MutationObserver((records) => {
    const relevant = records.filter(isOutsidePlayer);
    if (relevant.some(affectsLyrics)) run();
    // Classes change all the time, for example while hovering over a list.
    else if (relevant.some(({ type }) => type !== 'attributes')) timer ??= setTimeout(run, FALLBACK_MS);
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributeFilter: ['class'] });
}

/**
 * Calls back before the next paint when lyrics change. Other changes, like scrolling through a
 * playlist, are frequent and only lead to an occasional call, in case one did affect the lyrics.
 */
export function observeLyrics(callback: () => void) {
  if (lyricsCallbacks.length === 0) startObservingLyrics();
  lyricsCallbacks.push(callback);
}

/**
 * Runs a task that changes the height of lyric lines without moving the line that is sung, or the
 * first visible one if the user scrolled away. Otherwise the lines above push it out of the page,
 * and Spotify stops following the song.
 */
export function keepLyricsPosition(task: () => void) {
  const anchors = [...document.querySelectorAll(LYRICS_SELECTOR)].flatMap((wrapper) => {
    const viewport = wrapper.closest('[data-overlayscrollbars-viewport]');
    if (!viewport) return [];
    const { top, bottom } = viewport.getBoundingClientRect();
    const isVisible = (line: Element) => {
      const rect = line.getBoundingClientRect();
      return rect.bottom > top && rect.top < bottom;
    };
    const active = wrapper.querySelector('[data-romajin-state="active"]');
    const line = active && isVisible(active) ? active : [...wrapper.querySelectorAll('div[dir="auto"]')].find(isVisible);
    // At the top nothing is above the lines, so they only grow downwards.
    return line && viewport.scrollTop > 0 ? [{ viewport, line, top: line.getBoundingClientRect().top }] : [];
  });
  task();
  anchors.forEach(({ viewport, line, top }) => {
    const moved = line.getBoundingClientRect().top - top;
    if (Math.abs(moved) >= 1) viewport.scrollBy({ top: moved, behavior: 'instant' });
  });
}

export function getContextText(): string | null {
  const elements = document.querySelector('[data-context-menu-open="true"]');
  if (elements === null) {
    return null;
  }

  let name: string | null = null;

  if (elements.matches('.main-trackList-selected')) {
    // Track row: get the name from div
    const trackTitle = elements.querySelector(
      '.main-trackList-rowTitle',
    );
    name = trackTitle?.textContent ?? null;
  } else if (elements.matches('.main-entityHeader-title')) {
    // Title of playlist, album, etc. from the details page header
    name = elements.textContent;
  } else {
    // Artist or album name selected from a track row
    const link = elements.matches('a[draggable]')
      ? elements
      : elements.querySelector('a[draggable]');
    name = link?.textContent ?? null;
  }
  return name;
}
