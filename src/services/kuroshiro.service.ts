import { KuroshiroBuilder } from "@/utils/kuromojiBuilder";
import { settingService } from "./setting.service";

export class KuroshiroService {
  private kuroshiro: Kuroshiro | null = null;

  /**
   * Init the Kuroshiro service.
   */
  public async init(): Promise<void> {
    this.kuroshiro = await new KuroshiroBuilder().createKuroshiro();
  }

  /**
   * Convert a value using the stored settings.
   * @param value The japanese value to convert.
   */
  public async convert(value: string): Promise<string> {
    if (this.kuroshiro === null) {
      console.error(
        "Property 'kuroshiro' is null. Call 'init' before using the service.",
      );
      return '';
    }

    const { to, mode } = settingService.getKuroshiroSetting();
    if (mode !== 'furigana') return await this.kuroshiro.convert(value, { to, mode });

    // Furigana output is rendered as HTML and kuroshiro doesn't escape its input. Entities would be
    // split up as words, so pass private use characters through and escape them afterwards.
    const input = value.replace(/[&<>]/g, (char) => String.fromCharCode(0xE000 + '&<>'.indexOf(char)));
    const html = await this.kuroshiro.convert(input, { to, mode });
    return html.replace(/[\uE000-\uE002]/g, (char) => ['&amp;', '&lt;', '&gt;'][char.charCodeAt(0) - 0xE000]);
  }
}

export const kuroshiroService: KuroshiroService = new KuroshiroService();
