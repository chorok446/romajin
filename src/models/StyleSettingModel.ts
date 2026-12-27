export enum TextSize {
  small = 'small',
  medium = 'medium',
  large = 'large',
  extraLarge = 'extraLarge',
}

export type StyleSettingModel = {
  /** Colors, home, search and the playback bar. */
  app: boolean
  /** The player and background next to the lyrics, and the highlighted line. */
  lyrics: boolean
  hideSung: boolean
  blur: boolean
  /** Only while `lyrics` is on, Spotify chooses the size otherwise. */
  lyricsSize: `${TextSize}`
  furiganaSize: `${TextSize}`
  translationSize: `${TextSize}`
}
