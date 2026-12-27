import { TranslationError } from './TranslationError';

// Sends `access-control-allow-origin: *`, so no CORS proxy is needed.
const ENDPOINT = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=ja';
const TIMEOUT_MS = 10_000;
const MAX_BATCH_LINES = 100;
const MAX_BATCH_LENGTH = 4000;

/** Splits texts into batches for requestGoogle(). Most songs fit into one. */
export function toBatches(texts: string[]): string[][] {
  const batches: string[][] = [];
  let length = 0;
  texts.forEach((text) => {
    const batch = batches[batches.length - 1];
    if (batch && batch.length < MAX_BATCH_LINES && length + text.length <= MAX_BATCH_LENGTH) {
      batch.push(text);
      length += text.length;
    } else {
      batches.push([text]);
      length = text.length;
    }
  });
  return batches;
}

/** @returns The translations, in the same order as the texts. */
export async function requestGoogle(texts: string[], targetLanguage: string, signal: AbortSignal): Promise<string[]> {
  const res = await fetch(`${ENDPOINT}&tl=${encodeURIComponent(targetLanguage)}`, {
    method: 'POST',
    body: new URLSearchParams(texts.map((text) => ['q', text])),
    // Missing in the types of this TypeScript version.
    signal: (AbortSignal as any).any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
  });
  if (!res.ok) {
    throw new TranslationError(`Google Translate responded with ${res.status}`, 'connectionHint', res.status === 429 || res.status >= 500);
  }

  const translations = await res.json();
  signal.throwIfAborted();
  if (!Array.isArray(translations) || translations.length !== texts.length || !translations.every((val) => typeof val === 'string')) {
    throw new TranslationError('Unexpected Google Translate response', 'connectionHint', false);
  }
  return translations;
}
