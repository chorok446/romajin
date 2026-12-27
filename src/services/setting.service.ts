import { getDefaultTargetLanguage } from "@/utils";
import { LANGUAGES } from "@/constants/LANGUAGES";
import { KuroshiroMode, KuroshiroSettingModel, KuroshiroTo } from "@/models/KuroshiroSettingModel";
import { StyleSettingModel, TextSize } from "@/models/StyleSettingModel";
import { TranslateSettingModel } from "@/models/TranslateSettingModel"

export class SettingService {
  private readonly translatorSettingKey: string = "romajin:translator"
  private readonly kuroshiroSettingKey: string = "romajin:kuroshiro"
  private readonly styleSettingKey: string = "romajin:style"

  public getTranslatorSetting(): TranslateSettingModel {
    const { active = true, targetLanguage } = this.read<TranslateSettingModel>(this.translatorSettingKey) ?? { active: false };
    return {
      // Lyrics are sent to Google, so if it's unclear what the user chose, better not.
      active: active === true,
      targetLanguage: targetLanguage && LANGUAGES.includes(targetLanguage) ? targetLanguage : getDefaultTargetLanguage(),
    }
  }

  public setTranslatorSetting(changes: Partial<TranslateSettingModel>) {
    this.write(this.translatorSettingKey, { active: this.getTranslatorSetting().active, ...changes })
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
    const getSize = (key: 'lyricsSize' | 'furiganaSize') => Object.values<unknown>(TextSize).includes(stored[key]) ? stored[key]! : 'medium';
    return {
      app: isOn('app'),
      lyrics: isOn('lyrics'),
      hideSung: isOn('hideSung'),
      blur: isOn('blur'),
      lyricsSize: getSize('lyricsSize'),
      furiganaSize: getSize('furiganaSize'),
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
