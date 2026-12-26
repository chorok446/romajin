import { retry } from "@/utils";
import { settingService } from "./setting.service";

// Sends `access-control-allow-origin: *`, so no CORS proxy is needed.
const ENDPOINT = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=ja';
const TIMEOUT_MS = 10_000;
const RETRY_DELAYS_MS = [1000, 4000];
const MAX_BATCH_LINES = 100;
const MAX_BATCH_LENGTH = 4000;

/** An answer that would be the same the next time. */
class PermanentError extends Error { }

export class TranslatorService {

  /** Splits texts into batches for translate(). Most songs fit into one. */
  public toBatches(texts: string[]): string[][] {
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

  /**
   * Translates Japanese texts to the target language in a single request.
   * @returns The translations, in the same order as the input.
   */
  public translate(texts: string[]): Promise<string[]> {
    const { targetLanguage } = settingService.getTranslatorSetting();
    return retry(() => this.request(texts, targetLanguage), RETRY_DELAYS_MS, (e) => !(e instanceof PermanentError));
  }

  private async request(texts: string[], targetLanguage: string): Promise<string[]> {
    const res = await fetch(`${ENDPOINT}&tl=${encodeURIComponent(targetLanguage)}`, {
      method: 'POST',
      body: new URLSearchParams(texts.map((text) => ['q', text])),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      const message = `Google Translate responded with ${res.status}`;
      throw res.status === 429 || res.status >= 500 ? new Error(message) : new PermanentError(message);
    }

    const translations = await res.json();
    if (!Array.isArray(translations) || translations.length !== texts.length || !translations.every((val) => typeof val === 'string')) {
      throw new PermanentError('Unexpected Google Translate response');
    }
    return translations;
  }
}

export const translatorService = new TranslatorService()
