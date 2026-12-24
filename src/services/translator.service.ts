import { settingService } from "./setting.service";

// Sends `access-control-allow-origin: *`, so no CORS proxy is needed.
const ENDPOINT = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=ja';

export class TranslatorService {

  /**
   * Translates Japanese texts to the target language in a single request.
   * @returns The translations, in the same order as the input.
   */
  public async translate(texts: string[]): Promise<string[]> {
    const { targetLanguage } = settingService.getTranslatorSetting();
    const res = await fetch(`${ENDPOINT}&tl=${encodeURIComponent(targetLanguage)}`, {
      method: 'POST',
      body: new URLSearchParams(texts.map((text) => ['q', text])),
    });
    if (!res.ok) throw new Error(`Google Translate responded with ${res.status}`);

    const translations = await res.json();
    if (!Array.isArray(translations) || translations.length !== texts.length) {
      throw new Error('Unexpected Google Translate response');
    }
    return translations;
  }
}

export const translatorService = new TranslatorService()
