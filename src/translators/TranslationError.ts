export type TranslationHint = 'connectionHint' | 'keyMissingHint' | 'keyInvalidHint' | 'quotaHint' | 'serverHint' | 'busyHint' | 'answerHint'

export class TranslationError extends Error {
  public constructor(
    message: string,
    /** What to tell the user. */
    public readonly hint: TranslationHint,
    /** Whether the next attempt could work without the user doing anything. */
    public readonly isTemporary: boolean,
  ) {
    super(message);
  }
}
