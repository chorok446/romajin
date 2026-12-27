import { AI_ENGINES } from "@/constants/AI_ENGINES";
import { AiEngine, TranslateSettingModel } from "@/models/TranslateSettingModel";
import { Song, getLineKeys, requestAi } from "@/translators/ai";
import { requestGoogle, toBatches } from "@/translators/google";
import { TranslationError } from "@/translators/TranslationError";
import { retry } from "@/utils";
import { settingService } from "./setting.service";
import { statusService } from "./status.service";
import { translationStoreService } from "./translation-store.service";

const GOOGLE_RETRY_DELAYS_MS = [1000, 4000];
/** Only one, because every answer costs something. */
const AI_RETRY_DELAYS_MS = [2000];
/** The user is watching, and a short text only takes a few seconds. */
const TEST_TIMEOUT_MS = 20_000;
const TEST_TEXT = '夢を見る';

/** The user turned the translation off or changed how to translate in the meantime. */
export class CancelledError extends Error { }

export type SongTranslation = {
  /** By the keys from getLineKeys(). */
  translations: Map<string, string>
  /** From Google, because the chosen engine failed. */
  isFallback: boolean
}

/** Everything that translations depend on. */
export function getTranslationId({ engine, models, targetLanguage, translationStyle, instructions }: TranslateSettingModel): string {
  if (engine === 'google') return JSON.stringify([engine, targetLanguage]);
  return JSON.stringify([engine, models[engine], targetLanguage, translationStyle, translationStyle === 'custom' ? instructions : '']);
}

const getConsentId = (setting: TranslateSettingModel) => JSON.stringify([setting.active, setting.fallback, getTranslationId(setting)]);
const getStoreKey = (setting: TranslateSettingModel, { lines }: Song) => JSON.stringify([getTranslationId(setting), lines]);
const toMap = (texts: string[], translations: string[]) => new Map(getLineKeys(texts).map((key, i) => [key, translations[i]]));

/**
 * Rejects with a CancelledError when the settings change, so that nothing is sent anymore that the
 * user didn't agree to.
 */
export class TranslatorService {
  private controller = new AbortController();
  /** The setting that running requests were started with. */
  private consentId = '';

  public constructor() {
    // Registered before the listener that renders the lyrics, which may start new requests.
    window.addEventListener('romajin:settings', () => {
      if (getConsentId(settingService.getTranslatorSetting()) === this.consentId) return;
      this.controller.abort(new CancelledError());
      this.controller = new AbortController();
      statusService.clear('translation');
    });
  }

  /**
   * Translates texts with Google in a single request.
   * @param texts One of the batches from toBatches().
   * @returns The translations, in the same order as the texts.
   */
  public translateBatch(texts: string[]): Promise<string[]> {
    return this.run((setting, signal) => this.askGoogle(texts, setting, signal));
  }

  /** A single text without context, like a song title. */
  public async translateTitle(text: string): Promise<string> {
    if (settingService.getTranslatorSetting().engine === 'google') return (await this.translateBatch([text]))[0];
    const { translations } = await this.translateSong({ lines: [text], texts: [text] }, false);
    return translations.get(text)!;
  }

  /** @returns The translations from an earlier time, if there are any. */
  public async getSaved(song: Song): Promise<SongTranslation | undefined> {
    const setting = settingService.getTranslatorSetting();
    const translations = setting.save ? await translationStoreService.get(getStoreKey(setting, song)) : undefined;
    return translations?.length === song.texts.length ? { translations: toMap(song.texts, translations), isFallback: false } : undefined;
  }

  public deleteSaved(song: Song): Promise<void> {
    return translationStoreService.delete(getStoreKey(settingService.getTranslatorSetting(), song));
  }

  /** Translates a whole song with the chosen AI engine. */
  public translateSong(song: Song, isSaved = true): Promise<SongTranslation> {
    return this.run(async (setting, signal) => {
      const engine = setting.engine as AiEngine;
      try {
        const translations = await this.askAi(engine, song, setting, signal);
        if (setting.save && isSaved) await translationStoreService.set(getStoreKey(setting, song), translations);
        return { translations: toMap(song.texts, translations), isFallback: false };
      } catch (e) {
        if (!setting.fallback || signal.aborted) throw e;
        console.error('[romajin]', e);
        const translations: string[] = [];
        for (const texts of toBatches(song.texts)) translations.push(...await this.askGoogle(texts, setting, signal));
        this.fail(e);
        return { translations: toMap(song.texts, translations), isFallback: true };
      }
    });
  }

  /** Tries the chosen AI engine once with a short text, without falling back to Google. */
  public async test(): Promise<string> {
    const setting = settingService.getTranslatorSetting();
    const song = { lines: [TEST_TEXT], texts: [TEST_TEXT] };
    const engine = setting.engine as AiEngine;
    return (await requestAi(engine, this.getApiKey(engine), song, setting, new AbortController().signal, TEST_TIMEOUT_MS))[0];
  }

  /** Keeps the status up to date, unless the task already reported a failure itself. */
  private async run<T>(task: (setting: TranslateSettingModel, signal: AbortSignal) => Promise<T>): Promise<T> {
    const setting = settingService.getTranslatorSetting();
    this.consentId = getConsentId(setting);
    const { signal } = this.controller;
    statusService.start('translation');
    try {
      const result = await task(setting, signal);
      signal.throwIfAborted();
      if (!(result as Partial<SongTranslation>).isFallback) statusService.clear('translation');
      return result;
    } catch (e) {
      if (signal.aborted) throw signal.reason;
      this.fail(e);
      throw e;
    }
  }

  private fail(e: unknown) {
    statusService.fail('translation', e instanceof TranslationError ? e.hint : 'connectionHint');
  }

  private askGoogle(texts: string[], { targetLanguage }: TranslateSettingModel, signal: AbortSignal): Promise<string[]> {
    return this.retry(() => requestGoogle(texts, targetLanguage, signal), GOOGLE_RETRY_DELAYS_MS, signal);
  }

  private async askAi(engine: AiEngine, song: Song, setting: TranslateSettingModel, signal: AbortSignal): Promise<string[]> {
    const key = this.getApiKey(engine);
    return this.retry(() => requestAi(engine, key, song, setting, signal), AI_RETRY_DELAYS_MS, signal);
  }

  private getApiKey(engine: AiEngine): string {
    const key = settingService.getApiKey(engine);
    if (!key) throw new TranslationError(`No API key for ${AI_ENGINES[engine].name}`, 'keyMissingHint', false);
    return key;
  }

  private retry<T>(task: () => Promise<T>, delays: number[], signal: AbortSignal): Promise<T> {
    return retry(task, delays, (e) => !signal.aborted && !(e instanceof TranslationError && !e.isTemporary), signal);
  }
}

export const translatorService = new TranslatorService()
