import { getDefaultTargetLanguage } from "@/utils";
import { LANGUAGES } from "@/constants/LANGUAGES";
import { KuroshiroMode, KuroshiroSettingModel, KuroshiroTo } from "@/models/KuroshiroSettingModel";
import { StyleSettingModel, TextSize } from "@/models/StyleSettingModel";
import { AI_ENGINES } from "@/constants/AI_ENGINES";
import { AiEngine, TranslateSettingModel, TranslationEngine, TranslationStyle } from "@/models/TranslateSettingModel"

export class SettingService {
  private readonly translatorSettingKey: string = "romajin:translator"
  private readonly kuroshiroSettingKey: string = "romajin:kuroshiro"
  private readonly styleSettingKey: string = "romajin:style"
  private readonly apiKeysKey: string = "romajin:keys"
  /** Until Spotify is closed, unless the user wants to store them. */
  private sessionApiKeys: Partial<Record<AiEngine, string>> = {}

  public getTranslatorSetting(): TranslateSettingModel {
    const stored: Partial<TranslateSettingModel> = this.read<TranslateSettingModel>(this.translatorSettingKey) ?? { active: false };
    const { active = true, targetLanguage, engine, models, translationStyle, instructions } = stored;
    const getModel = (key: AiEngine) => {
      const ids = AI_ENGINES[key].models.map(({ id }) => id);
      return ids.find((id) => id === models?.[key]) ?? ids[0];
    };
    return {
      // Lyrics are sent to a server, so if it's unclear what the user chose, better not.
      active: active === true,
      targetLanguage: targetLanguage && LANGUAGES.includes(targetLanguage) ? targetLanguage : getDefaultTargetLanguage(),
      engine: Object.values<unknown>(TranslationEngine).includes(engine) ? engine! : 'google',
      models: { gemini: getModel('gemini'), openai: getModel('openai'), claude: getModel('claude') },
      translationStyle: Object.values<unknown>(TranslationStyle).includes(translationStyle) ? translationStyle! : 'natural',
      instructions: typeof instructions === 'string' ? instructions : '',
      fallback: stored.fallback === true,
      save: stored.save !== false,
    }
  }

  public setTranslatorSetting(changes: Partial<TranslateSettingModel>) {
    this.write(this.translatorSettingKey, { active: this.getTranslatorSetting().active, ...changes })
  }

  public getApiKey(engine: AiEngine): string {
    const key = (this.isStoringApiKeys() ? this.read<Record<AiEngine, string>>(this.apiKeysKey) : this.sessionApiKeys)?.[engine];
    return typeof key === 'string' ? key : '';
  }

  public setApiKey(engine: AiEngine, key: string) {
    if (this.isStoringApiKeys()) return this.write(this.apiKeysKey, { [engine]: key });
    this.sessionApiKeys[engine] = key;
    window.dispatchEvent(new Event('romajin:settings'));
  }

  public isStoringApiKeys(): boolean {
    return localStorage.getItem(this.apiKeysKey) !== null;
  }

  public setStoringApiKeys(isStoring: boolean) {
    if (isStoring === this.isStoringApiKeys()) return;
    if (isStoring) {
      this.write(this.apiKeysKey, this.sessionApiKeys);
      this.sessionApiKeys = {};
    } else {
      this.sessionApiKeys = this.read<Record<AiEngine, string>>(this.apiKeysKey) ?? {};
      localStorage.removeItem(this.apiKeysKey);
    }
  }

  public getKuroshiroSetting(): KuroshiroSettingModel {
    const { to, mode } = this.read<KuroshiroSettingModel>(this.kuroshiroSettingKey) ?? {};
    return {
      to: Object.values<unknown>(KuroshiroTo).includes(to) ? to! : 'romaji',
      mode: Object.values<unknown>(KuroshiroMode).includes(mode) ? mode! : 'spaced',
    }
  }

  public setKuroshiroSetting(changes: Partial<KuroshiroSettingModel>) {
    this.write(this.kuroshiroSettingKey, changes)
  }

  public getStyleSetting(): StyleSettingModel {
    const stored = this.read<StyleSettingModel>(this.styleSettingKey) ?? {};
    const isOn = (key: keyof StyleSettingModel) => stored[key] !== false;
    const getSize = (key: 'lyricsSize' | 'furiganaSize' | 'translationSize') => Object.values<unknown>(TextSize).includes(stored[key]) ? stored[key]! : 'medium';
    return {
      app: isOn('app'),
      lyrics: isOn('lyrics'),
      hideSung: isOn('hideSung'),
      blur: isOn('blur'),
      lyricsSize: getSize('lyricsSize'),
      furiganaSize: getSize('furiganaSize'),
      translationSize: getSize('translationSize'),
    }
  }

  public setStyleSetting(changes: Partial<StyleSettingModel>) {
    this.write(this.styleSettingKey, changes)
  }

  /** @returns The stored values, which can be missing or invalid, or null if they aren't readable. */
  private read<T>(key: string): Partial<T> | null {
    try {
      const data = JSON.parse(localStorage.getItem(key) ?? '{}');
      return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
    } catch {
      return null;
    }
  }

  /** Only stores what the user changed, so that the other defaults can still follow Spotify's language. */
  private write<T>(key: string, changes: Partial<T>) {
    localStorage.setItem(key, JSON.stringify({ ...this.read<T>(key), ...changes }))
    window.dispatchEvent(new Event('romajin:settings'))
  }
}

export const settingService = new SettingService()
