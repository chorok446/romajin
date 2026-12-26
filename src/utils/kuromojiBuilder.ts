import { withTimeout } from './async';

const kuroshiroPath =
  'https://cdn.jsdelivr.net/npm/kuroshiro@1.2.0/dist/kuroshiro.min.js';
const kuroshiroIntegrity =
  'sha384-i0fCgQX2L7yc7QngiOa1uCpsr11LT0znqyCpGi9XWIr9w+M5RQ8Re6hZomt4U4DN';
const kuromojiPath =
  'https://cdn.jsdelivr.net/npm/kuroshiro-analyzer-kuromoji@1.1.0/dist/kuroshiro-analyzer-kuromoji.min.js';
const kuromojiIntegrity =
  'sha384-NOit6gdHi5KYKpNeXLjskpn7d2o9z+7yU2g2Ea5KBWsU9gb7CVKF4C5C7llA9X9m';

const dictPath = 'https:/cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict';

const SCRIPT_TIMEOUT_MS = 30_000;
/** Generous, because the dictionary has 17 MB. */
const DICT_TIMEOUT_MS = 180_000;

export class KuroshiroBuilder {
  /** Rejects if a script or the dictionary can't be loaded. */
  public async createKuroshiro(): Promise<Kuroshiro> {
    await Promise.all([
      this.loadScript(kuroshiroPath, kuroshiroIntegrity, () => typeof Kuroshiro !== 'undefined'),
      this.loadScript(kuromojiPath, kuromojiIntegrity, () => typeof KuromojiAnalyzer !== 'undefined'),
    ]);

    // eslint-disable-next-line new-cap
    const kuroshiro = new (Kuroshiro as any).default();

    const restoreXHR = this.applyKuromojiFix();
    try {
      await withTimeout(kuroshiro.init(new KuromojiAnalyzer({ dictPath })), DICT_TIMEOUT_MS, 'The dictionary took too long to load');
    } finally {
      restoreXHR();
    }

    return kuroshiro;
  }

  /**
   * Fix an issue with kuromoji when loading dict from external urls
   * See: https://github.com/takuyaa/kuromoji.js/issues/37
   * Adapted from: https://github.com/mobilusoss/textlint-browser-runner/pull/7
   * @returns A function that restores the original XMLHttpRequest.
   */
  private applyKuromojiFix(): () => void {
    const prototype = XMLHttpRequest.prototype as any;
    const realOpen = prototype.open;

    prototype.open = function(method: string, url: string | URL, ...rest: unknown[]) {
      const fixed = typeof url === 'string' && url.startsWith(dictPath)
        ? url.replace('https:/', 'https://')
        : url;
      return realOpen.call(this, method, fixed, ...rest);
    };

    return () => { prototype.open = realOpen; };
  }

  /** @param integrity Keeps a changed file from running. Update it along with the version. */
  private async loadScript(url: string, integrity: string, isLoaded: () => boolean): Promise<void> {
    if (isLoaded()) return;

    // Another extension may have added it already.
    const existing = document.body.querySelector<HTMLScriptElement>(`script[src='${url}']`);
    const script = existing ?? document.createElement('script');
    const loaded = new Promise<void>((resolve, reject) => {
      script.addEventListener('load', () => resolve());
      script.addEventListener('error', () => reject(new Error(`Could not load ${url}`)));
    });

    if (!existing) {
      script.setAttribute('type', 'text/javascript');
      script.setAttribute('integrity', integrity);
      script.setAttribute('crossorigin', 'anonymous');
      script.setAttribute('src', url);
      document.body.prepend(script);
    }

    try {
      await withTimeout(loaded, SCRIPT_TIMEOUT_MS, `Loading ${url} took too long`);
    } catch (e) {
      // A failed script never loads again, so the next attempt needs a new one.
      script.remove();
      throw e;
    }
  }
}
