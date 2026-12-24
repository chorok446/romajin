const kuroshiroPath =
  'https://cdn.jsdelivr.net/npm/kuroshiro@1.2.0/dist/kuroshiro.min.js';
const kuroshiroIntegrity =
  'sha384-i0fCgQX2L7yc7QngiOa1uCpsr11LT0znqyCpGi9XWIr9w+M5RQ8Re6hZomt4U4DN';
const kuromojiPath =
  'https://cdn.jsdelivr.net/npm/kuroshiro-analyzer-kuromoji@1.1.0/dist/kuroshiro-analyzer-kuromoji.min.js';
const kuromojiIntegrity =
  'sha384-NOit6gdHi5KYKpNeXLjskpn7d2o9z+7yU2g2Ea5KBWsU9gb7CVKF4C5C7llA9X9m';

const dictPath = 'https:/cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict';

export class KuroshiroBuilder {
  constructor() {
    this.addScript(kuroshiroPath, kuroshiroIntegrity);
    this.addScript(kuromojiPath, kuromojiIntegrity);
  }

  public async createKuroshiro(): Promise<Kuroshiro> {
    // Wait for JSDeliver to load Kuroshiro and Kuromoji
    while (
      typeof Kuroshiro === 'undefined' ||
      typeof KuromojiAnalyzer === 'undefined'
    ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    // eslint-disable-next-line new-cap
    const kuroshiro = new (Kuroshiro as any).default();

    const restoreXHR = this.applyKuromojiFix();
    try {
      await kuroshiro.init(new KuromojiAnalyzer({ dictPath }));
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
  private addScript(url: string, integrity: string): void {
    if (document.body.querySelector(`script[src='${url}']`) !== null) {
      // script already added by another extension
      return;
    }

    const script = document.createElement('script');
    script.setAttribute('type', 'text/javascript');
    script.setAttribute('integrity', integrity);
    script.setAttribute('crossorigin', 'anonymous');
    script.setAttribute('src', url);

    document.body.prepend(script);
  }
}
