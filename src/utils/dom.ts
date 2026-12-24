/** The player updates its own text several times per second, which never affects the lyrics. */
export function isOutsidePlayer({ target }: MutationRecord): boolean {
  return !(target instanceof Element ? target : target.parentElement)?.closest('.romajin-player');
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
