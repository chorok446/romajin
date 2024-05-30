import { LyricMode } from "@/enums/LyricMode"

type ProviderType = {
  on: boolean,
  desc: string,
  modes: LyricMode[]
}

export enum LyricProvider {
  netease = "netease",
  musixmatch = "musixmatch",
  spotify = "spotify",
  genius = "genius",
}

type MusixmatchProviderType = ProviderType & { token: string };

type ProviderSetting<T extends LyricProvider> =
  T extends LyricProvider.musixmatch ? MusixmatchProviderType : ProviderType;

export type LyricProviderSettingModel = {
  [P in LyricProvider]: ProviderSetting<P>;
}
