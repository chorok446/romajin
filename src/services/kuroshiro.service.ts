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
    // Furigana output is rendered as HTML and kuroshiro doesn't escape its input.
    const input = mode === 'furigana' ? value.replace(/&/g, '＆').replace(/</g, '＜').replace(/>/g, '＞') : value;
    return await this.kuroshiro.convert(input, { to, mode });
  }
}

export const kuroshiroService: KuroshiroService = new KuroshiroService();
