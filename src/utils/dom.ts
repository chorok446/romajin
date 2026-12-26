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

/**
 * Calls back before the next paint when lyrics change. Other changes, like scrolling through a
 * playlist, are frequent and only lead to an occasional call, in case one did affect the lyrics.
 */
export function observeLyrics(callback: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    clearTimeout(timer);
    timer = undefined;
    callback();
  };
  new MutationObserver((records) => {
    const relevant = records.filter(isOutsidePlayer);
    if (relevant.some(affectsLyrics)) run();
    else if (relevant.length > 0) timer ??= setTimeout(run, FALLBACK_MS);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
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
