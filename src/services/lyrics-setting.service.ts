import { LyricMode } from "@/enums/LyricMode";
import { LyricProvider, LyricProviderSettingModel } from "@/models/LyricProviderSettingModel";
import { LyricVisualSettingModel } from "@/models/LyricVisualSettingModel"

export class LyricSettingService {
  private readonly LYRIC_SETTING_KEY: string = "romajin:lyric"
  public visual!: LyricVisualSettingModel;
  public providers!: LyricProviderSettingModel;
  public providersOrder!: LyricProvider[] | undefined;
  public modes!: LyricMode[] | undefined;
  public locked!: LyricMode | undefined;

  public constructor() {
    this.visual = this.getVisualSetting();
    this.providers = this.getProvidersSetting();
    this.providersOrder = this.getProvidersOrder();
    this.modes = this.getModes();
    this.locked = this.getLocked();
  }

  private getLocked() {
    return getConfig<LyricMode | undefined>(`${this.LYRIC_SETTING_KEY}:lock-mode`)
  }

  private getModes(): LyricMode[] {
    return Object.values(LyricMode).filter(value => typeof value === 'number') as LyricMode[];
  }

  private getProvidersOrder() {
    return getConfig<LyricProvider[] | undefined>(`${this.LYRIC_SETTING_KEY}:services-order`)
  }
  private getProvidersSetting(): LyricProviderSettingModel {
    return {
      netease: {
        on: getConfig<boolean>(`${this.LYRIC_SETTING_KEY}:provider:netease:on`, { defaultVal: false }),
        desc: `Crowdsourced lyrics provider ran by Chinese developers and users.`,
        modes: [LyricMode.KARAOKE, LyricMode.SYNCED, LyricMode.UNSYNCED]
      },
      musixmatch: {
        on: getConfig(`${this.LYRIC_SETTING_KEY}:provider:musixmatch:on`, { defaultVal: true }),
        desc: `Fully compatible with Spotify. Requires a token that can be retrieved from the official Musixmatch app. Follow instructions on <a href="https://spicetify.app/docs/faq#sometimes-popup-lyrics-andor-${this.LYRIC_SETTING_KEY}-seem-to-not-work">Spicetify Docs</a>.`,
        token: getConfig<string>(`${this.LYRIC_SETTING_KEY}:provider:musixmatch:token`, { defaultVal: "21051986b9886beabe1ce01c3ce94c96319411f8f2c122676365e3" }),
        modes: [LyricMode.SYNCED, LyricMode.UNSYNCED]
      },
      spotify: {
        on: getConfig<boolean>(`${this.LYRIC_SETTING_KEY}:provider:spotify:on`, { defaultVal: false }),
        desc: `Lyrics sourced from official Spotify API.`,
        modes: [LyricMode.SYNCED, LyricMode.UNSYNCED]
      },
      genius: {
        on: getConfig<boolean>(`${this.LYRIC_SETTING_KEY}:provider:genius:on`, { defaultVal: false }),
        desc: `Provide unsynced lyrics with insights from artists themselves.`,
        modes: [LyricMode.GENIUS]
      }
    }
  }

  private getVisualSetting() {
    return {
      colorful: getConfig<boolean>(`${this.LYRIC_SETTING_KEY}:visual:colorful`, { defaultVal: false }),
      noise: getConfig<boolean>(`${this.LYRIC_SETTING_KEY}:visual:noise`, { defaultVal: false }),
      ["background-color"]: getConfig(`${this.LYRIC_SETTING_KEY}:visual:background-color`, { defaultVal: "var(--spice-main)" }),
      ["active-color"]: getConfig(`${this.LYRIC_SETTING_KEY}:visual:active-color`, { defaultVal: "var(--spice-text)" }),
      ["inactive-color"]: getConfig(`${this.LYRIC_SETTING_KEY}:visual:inactive-color`, { defaultVal: "rgba(var(--spice-rgb-subtext),0.5)" }),
      ["highlight-color"]: getConfig(`${this.LYRIC_SETTING_KEY}:visual:highlight-color`, { defaultVal: "var(--spice-button)" }),
      alignment: getConfig(`${this.LYRIC_SETTING_KEY}:visual:alignment`, { defaultVal: "center" }),
      ["lines-before"]: getConfig(`${this.LYRIC_SETTING_KEY}:visual:lines-before`, { defaultVal: "0" }),
      ["lines-after"]: getConfig(`${this.LYRIC_SETTING_KEY}:visual:lines-after`, { defaultVal: "2" }),
      ["font-size"]: getConfig(`${this.LYRIC_SETTING_KEY}:visual:font-size`, { defaultVal: "32" }),
      ["translation-mode"]: getConfig(`${this.LYRIC_SETTING_KEY}:visual:translation-mode`, { defaultVal: "furigana" }),
      ["translate"]: getConfig<boolean>(`${this.LYRIC_SETTING_KEY}:visual:translate`, { defaultVal: true }),
      ["fade-blur"]: getConfig<boolean>(`${this.LYRIC_SETTING_KEY}:visual:fade-blur`, { defaultVal: false }),
      ["fullscreen-key"]: getConfig(`${this.LYRIC_SETTING_KEY}:visual:fullscreen-key`, { defaultVal: "f12" }),
      ["synced-compact"]: getConfig<boolean>(`${this.LYRIC_SETTING_KEY}:visual:synced-compact`, { defaultVal: false }),
      ["dual-genius"]: getConfig<boolean>(`${this.LYRIC_SETTING_KEY}:visual:dual-genius`, { defaultVal: false }),
      delay: 0
    }
  }
}


