export enum TranslationEngine {
  google = 'google',
  gemini = 'gemini',
  openai = 'openai',
  claude = 'claude',
}

/** Translates a whole song at once, with an API key of the user. */
export type AiEngine = Exclude<`${TranslationEngine}`, 'google'>

export enum TranslationStyle {
  literal = 'literal',
  natural = 'natural',
  emotional = 'emotional',
  meaning = 'meaning',
  custom = 'custom',
}

export type TranslateSettingModel = {
  active: boolean
  targetLanguage: string
  engine: `${TranslationEngine}`
  /** The rest is only used by AI engines. */
  models: Record<AiEngine, string>
  translationStyle: `${TranslationStyle}`
  /** For the custom style. */
  instructions: string
  /** Whether Google Translate steps in when the engine fails. */
  fallback: boolean
  /** Whether translations are kept for the next start of Spotify. */
  save: boolean
}
