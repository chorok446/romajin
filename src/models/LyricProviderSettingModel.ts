import { LyricMode } from "@/enums/LyricMode"

type ProviderType = {
  on: string,
  desc: string,
  modes: LyricMode[]
}

export enum LyricProvider {
  netease = "netease",
  musixmatch = "musixmatch",
  spotify = "spotify",
  genis = "genis",
}

type MusixmatchProviderType = ProviderType & { token: string };

type ProviderSetting<T extends LyricProvider> =
  T extends LyricProvider.musixmatch ? MusixmatchProviderType : ProviderType;

export type LyricProviderSettingModel = {
  [P in LyricProvider]: ProviderSetting<P>;
}
