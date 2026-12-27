import { retry } from "@/utils";
import { settingService } from "./setting.service";
import { statusService } from "./status.service";

// Sends `access-control-allow-origin: *`, so no CORS proxy is needed.
const ENDPOINT = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=ja';
const TIMEOUT_MS = 10_000;
const RETRY_DELAYS_MS = [1000, 4000];
const MAX_BATCH_LINES = 100;
const MAX_BATCH_LENGTH = 4000;

/** An answer that would be the same the next time. */
class PermanentError extends Error { }

/** The user turned the translation off or chose another language in the meantime. */
export class CancelledError extends Error { }

export class TranslatorService {
  private controller = new AbortController();
  /** The setting that running requests were started with. */
  private setting = '';

  public constructor() {
    // Registered before the listener that renders the lyrics, which may start new requests.
    window.addEventListener('romajin:settings', () => {
      if (JSON.stringify(settingService.getTranslatorSetting()) === this.setting) return;
      this.controller.abort(new CancelledError());
      this.controller = new AbortController();
    });
  }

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
   * @returns The translations, in the same order as the input. Rejects with a CancelledError when
   * the settings change, so that nothing is sent anymore that the user didn't agree to.
   */
  public async translate(texts: string[]): Promise<string[]> {
    const setting = settingService.getTranslatorSetting();
    this.setting = JSON.stringify(setting);
    const { signal } = this.controller;
    statusService.start('translation');
    try {
      const translations = await retry(
        () => this.request(texts, setting.targetLanguage, signal),
        RETRY_DELAYS_MS,
        (e) => !signal.aborted && !(e instanceof PermanentError),
        signal,
      );
      statusService.clear('translation');
      return translations;
    } catch (e) {
      if (signal.aborted) {
        statusService.clear('translation');
        throw signal.reason;
      }
      statusService.fail('translation');
      throw e;
    }
  }

  private async request(texts: string[], targetLanguage: string, signal: AbortSignal): Promise<string[]> {
    const res = await fetch(`${ENDPOINT}&tl=${encodeURIComponent(targetLanguage)}`, {
      method: 'POST',
      body: new URLSearchParams(texts.map((text) => ['q', text])),
      // Missing in the types of this TypeScript version.
      signal: (AbortSignal as any).any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    if (!res.ok) {
      const message = `Google Translate responded with ${res.status}`;
      throw res.status === 429 || res.status >= 500 ? new Error(message) : new PermanentError(message);
    }

    const translations = await res.json();
    signal.throwIfAborted();
    if (!Array.isArray(translations) || translations.length !== texts.length || !translations.every((val) => typeof val === 'string')) {
      throw new PermanentError('Unexpected Google Translate response');
    }
    return translations;
  }
}

export const translatorService = new TranslatorService()
