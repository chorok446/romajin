import { t } from '@/utils';

const REFRESH_MS = 250;
/** Everything but the time rarely changes, so it is only checked on every nth refresh. */
const FULL_REFRESH_TICKS = 4;

type Track = { name?: string, artists?: { name: string }[], metadata?: Record<string, string> }

function icon(name: Spicetify.Icon) {
  return `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${Spicetify.SVGIcons[name]}</svg>`;
}

function setText(el: HTMLElement, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

/**
 * The stylesheet shows the time from the attribute. Spotify's scrollbar measures the whole page
 * again after every change of a text or style in it, but ignores data attributes.
 */
function setTime(el: HTMLElement, time: string) {
  if (el.dataset.time !== time) el.dataset.time = time;
}

/** Buttons of the hidden playback bar, by the translation key of their label. */
export const NATIVE_BUTTONS = [
  { key: 'playback-control.queue', icon: 'queue' },
  { key: 'playback-control.connect-picker', icon: 'computer' },
] as const;

/** Spicetify finds Locale by scanning Spotify's modules, so it can be missing. */
function getLabel(key: string) {
  return (Spicetify.Locale?.get(key) as string | undefined) ?? '';
}

export function getNativeButton(key: string) {
  const label = getLabel(key);
  return label === '' ? null : document.querySelector<HTMLButtonElement>(`.Root__now-playing-bar button[aria-label=${JSON.stringify(label)}]`);
}

/**
 * Cover, track info and playback controls shown next to the lyrics.
 * Plain DOM because it lives inside a node owned by Spotify's React tree.
 */
export class PlayerPanel {
  public readonly element = document.createElement('div');
  private readonly cover = document.createElement('img');
  private readonly title = document.createElement('div');
  private readonly artist = document.createElement('div');
  private readonly progress = this.slider(t('seek'), 'change', (val) => Spicetify.Player.seek(Math.round(val * Spicetify.Player.getDuration())));
  private readonly elapsed = document.createElement('span');
  private readonly remaining = document.createElement('span');
  private readonly shuffle = this.button(t('shuffle'), () => Spicetify.Player.toggleShuffle());
  private readonly play = this.button(t('playPause'), () => Spicetify.Player.togglePlay());
  private readonly repeat = this.button(t('repeat'), () => Spicetify.Player.toggleRepeat());
  private readonly volume = this.slider(t('volume'), 'input', (val) => Spicetify.Player.setVolume(val));
  /** Click the native buttons, which open Spotify's own side panels next to the lyrics. */
  private readonly panelButtons = NATIVE_BUTTONS.map(({ key, icon: name }) => {
    const button = this.button(getLabel(key), () => getNativeButton(key)?.click());
    button.innerHTML = icon(name);
    return { key, button };
  });
  private dragging: HTMLInputElement | null = null;
  private ticks = 0;
  /** How many of the next refreshes are full ones, because Spotify applies changes with a delay. */
  private settling = 0;

  public constructor() {
    this.element.className = 'romajin-player';
    this.play.className = 'romajin-player-play';
    this.cover.alt = '';
    this.element.append(this.cover);

    this.title.className = 'romajin-player-title';
    this.artist.className = 'romajin-player-artist';
    const text = document.createElement('div');
    text.append(this.title, this.artist);
    this.add('div', 'romajin-player-track').append(text, ...this.panelButtons.map(({ button }) => button));

    this.element.append(this.progress);

    this.add('div', 'romajin-player-times').append(this.elapsed, this.remaining);

    const previous = this.button(t('previous'), () => Spicetify.Player.back());
    previous.innerHTML = icon('skip-back');
    const next = this.button(t('next'), () => Spicetify.Player.next());
    next.innerHTML = icon('skip-forward');
    this.shuffle.innerHTML = icon('shuffle');
    this.add('div', 'romajin-player-controls').append(this.shuffle, previous, this.play, next, this.repeat);

    const volumeRow = this.add('div', 'romajin-player-volume');
    volumeRow.innerHTML = icon('volume');
    volumeRow.append(this.volume);

    setInterval(() => {
      if (!this.element.isConnected || document.hidden) return;
      this.ticks += 1;
      if (this.settling > 0 || this.ticks % FULL_REFRESH_TICKS === 0) {
        this.settling = Math.max(this.settling - 1, 0);
        this.refresh();
      } else {
        this.refreshTime();
      }
    }, REFRESH_MS);
    ['songchange', 'onplaypause'].forEach((type) => Spicetify.Player.addEventListener(type, () => this.refreshSoon()));
  }

  public setCover(url: string) {
    this.cover.hidden = !url;
    if (url) this.cover.src = url;
  }

  public refresh() {
    const { Player } = Spicetify;
    const track = Player.data?.item as Track | undefined;
    if (!track) return;

    setText(this.title, track.name ?? track.metadata?.title ?? '');
    setText(this.artist, [
      track.artists?.map(({ name }) => name).join(', ') || track.metadata?.artist_name,
      track.metadata?.album_title
    ].filter(Boolean).join(' — '));

    this.refreshTime();
    this.setSlider(this.volume, Player.getVolume());

    this.setIcon(this.play, Player.isPlaying() ? 'pause' : 'play');
    const repeat = Player.getRepeat();
    this.setIcon(this.repeat, repeat === 2 ? 'repeat-once' : 'repeat');
    this.repeat.setAttribute('aria-pressed', String(repeat > 0));
    this.shuffle.setAttribute('aria-pressed', String(Boolean(Player.getShuffle())));

    this.panelButtons.forEach(({ key, button }) => {
      const native = getNativeButton(key);
      button.setAttribute('aria-label', getLabel(key));
      button.disabled = !native || native.disabled;
      button.setAttribute('aria-pressed', String(native?.dataset.active === 'true'));
    });
  }

  private refreshSoon() {
    this.settling = FULL_REFRESH_TICKS;
    if (this.element.isConnected) this.refresh();
  }

  private refreshTime() {
    const { Player } = Spicetify;
    if (!Player.data?.item) return;

    const duration = Player.getDuration() || 1;
    const position = this.dragging === this.progress
      ? this.progress.valueAsNumber * duration
      : Math.min(Player.getProgress(), duration);
    setTime(this.elapsed, Player.formatTime(position));
    setTime(this.remaining, `-${Player.formatTime(duration - position)}`);
    this.setSlider(this.progress, position / duration);
  }

  private setIcon(button: HTMLButtonElement, name: Spicetify.Icon) {
    if (button.dataset.icon === name) return;
    button.dataset.icon = name;
    button.innerHTML = icon(name);
  }

  private setSlider(slider: HTMLInputElement, value: number) {
    if (this.dragging !== slider) slider.value = String(value);
  }

  private add(tag: string, className: string) {
    const el = document.createElement(tag);
    el.className = className;
    this.element.append(el);
    return el;
  }

  private button(label: string, onClick: () => void) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => {
      onClick();
      this.refreshSoon();
    });
    return button;
  }

  /** @param event 'change' to commit on release, 'input' to commit while dragging. */
  private slider(label: string, event: 'change' | 'input', onCommit: (value: number) => void) {
    const slider = document.createElement('input');
    Object.assign(slider, { type: 'range', min: '0', max: '1', step: '0.001' });
    slider.setAttribute('aria-label', label);
    slider.addEventListener('input', () => {
      this.dragging = slider;
      this.refresh();
    });
    slider.addEventListener(event, () => onCommit(slider.valueAsNumber));
    // 'change' doesn't fire when the thumb is released where it started.
    ['change', 'pointerup', 'pointercancel'].forEach((type) => slider.addEventListener(type, () => { this.dragging = null }));
    return slider;
  }
}
