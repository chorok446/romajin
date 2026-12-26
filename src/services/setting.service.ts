import { getDefaultTargetLanguage } from "@/utils";
import { LANGUAGES } from "@/constants/LANGUAGES";
import { KuroshiroMode, KuroshiroSettingModel, KuroshiroTo } from "@/models/KuroshiroSettingModel";
import { StyleSettingModel } from "@/models/StyleSettingModel";
import { TranslateSettingModel } from "@/models/TranslateSettingModel"

export class SettingService {
  private readonly translatorSettingKey: string = "romajin:translator"
  private readonly kuroshiroSettingKey: string = "romajin:kuroshiro"
  private readonly styleSettingKey: string = "romajin:style"

  public getTranslatorSetting(): TranslateSettingModel {
    const { active, targetLanguage } = this.read<TranslateSettingModel>(this.translatorSettingKey);
    return {
      active: typeof active === 'boolean' ? active : true,
      targetLanguage: targetLanguage && LANGUAGES.includes(targetLanguage) ? targetLanguage : getDefaultTargetLanguage(),
    }
  }

  public setTranslatorSetting(changes: Partial<TranslateSettingModel>) {
    this.write(this.translatorSettingKey, changes)
  }

  public getKuroshiroSetting(): KuroshiroSettingModel {
    const { to, mode } = this.read<KuroshiroSettingModel>(this.kuroshiroSettingKey);
    return {
      to: Object.values<unknown>(KuroshiroTo).includes(to) ? to! : 'romaji',
      mode: Object.values<unknown>(KuroshiroMode).includes(mode) ? mode! : 'spaced',
    }
  }

  public setKuroshiroSetting(changes: Partial<KuroshiroSettingModel>) {
    this.write(this.kuroshiroSettingKey, changes)
  }

  public getStyleSetting(): StyleSettingModel {
    const stored = this.read<StyleSettingModel>(this.styleSettingKey);
    const isOn = (key: keyof StyleSettingModel) => stored[key] !== false;
    return { app: isOn('app'), lyrics: isOn('lyrics'), hideSung: isOn('hideSung'), blur: isOn('blur') }
  }

  public setStyleSetting(changes: Partial<StyleSettingModel>) {
    this.write(this.styleSettingKey, changes)
  }

  /** The stored values, which can be missing or invalid. */
  private read<T>(key: string): Partial<T> {
    try {
      const data = JSON.parse(localStorage.getItem(key) ?? '{}');
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  }

  /** Only stores what the user changed, so that the other defaults can still follow Spotify's language. */
  private write<T>(key: string, changes: Partial<T>) {
    localStorage.setItem(key, JSON.stringify({ ...this.read<T>(key), ...changes }))
    window.dispatchEvent(new Event('romajin:settings'))
  }
}

export const settingService = new SettingService()
