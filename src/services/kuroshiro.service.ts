import { retry } from "@/utils";
import { KuroshiroBuilder } from "@/utils/kuromojiBuilder";
import { KuroshiroSettingModel } from "@/models/KuroshiroSettingModel";
import { settingService } from "./setting.service";
import { statusService } from "./status.service";

const RETRY_DELAYS_MS = [1000, 5000];

export class KuroshiroService {
  private kuroshiro: Promise<Kuroshiro> | null = null;

  /**
   * Loads the dictionary, unless it is loaded or loading already. After a failure the next call
   * starts over.
   */
  public init(): Promise<Kuroshiro> {
    if (!this.kuroshiro) {
      this.kuroshiro = retry(() => new KuroshiroBuilder().createKuroshiro(), RETRY_DELAYS_MS);
      statusService.start('dictionary');
      this.kuroshiro.then(() => statusService.clear('dictionary'), () => {
        this.kuroshiro = null;
        statusService.fail('dictionary');
      });
    }
    return this.kuroshiro;
  }

  /**
   * Convert a value, once the dictionary is loaded.
   * @param value The japanese value to convert.
   * @returns HTML in furigana mode, plain text otherwise.
   */
  public async convert(value: string, { to, mode }: KuroshiroSettingModel = settingService.getKuroshiroSetting()): Promise<string> {
    const kuroshiro = await this.init();
    if (mode !== 'furigana') return await kuroshiro.convert(value, { to, mode });

    // Furigana output is rendered as HTML and kuroshiro doesn't escape its input. Entities would be
    // split up as words, so pass private use characters through and escape them afterwards.
    const input = value.replace(/[&<>]/g, (char) => String.fromCharCode(0xE000 + '&<>'.indexOf(char)));
    const html = await kuroshiro.convert(input, { to, mode });
    return html.replace(/[\uE000-\uE002]/g, (char) => ['&amp;', '&lt;', '&gt;'][char.charCodeAt(0) - 0xE000]);
  }
}

export const kuroshiroService: KuroshiroService = new KuroshiroService();
