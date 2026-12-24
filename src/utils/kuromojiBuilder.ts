const kuroshiroPath =
  'https://cdn.jsdelivr.net/npm/kuroshiro@1.2.0/dist/kuroshiro.min.js';
const kuromojiPath =
  'https://cdn.jsdelivr.net/npm/kuroshiro-analyzer-kuromoji@1.1.0/dist/kuroshiro-analyzer-kuromoji.min.js';

const dictPath = 'https:/cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict';

export class KuroshiroBuilder {
  constructor() {
    this.addScript(kuroshiroPath);
    this.addScript(kuromojiPath);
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

  private addScript(url: string): void {
    if (document.body.querySelector(`script[src='${url}']`) !== null) {
      // script already added by another extension
      return;
    }

    const script = document.createElement('script');
    script.setAttribute('type', 'text/javascript');
    script.setAttribute('src', url);

    document.body.prepend(script);
  }
}
