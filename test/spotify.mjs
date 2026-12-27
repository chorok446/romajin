import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { JSDOM, VirtualConsole } from 'jsdom';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const source = readFileSync(new URL('../romajin.js', import.meta.url), 'utf8');

export async function until(condition, timeout = 10_000) {
  const end = Date.now() + timeout;
  while (!condition()) {
    if (Date.now() > end) throw new Error(`Timed out waiting for ${condition}`);
    await sleep(20);
  }
}

/** Runs the built romajin.js in a page with fakes of Spotify, Google Translate and the dictionary. */
export async function start(t, { storage = {}, dictionary = true, locale = 'ko' } = {}) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('error', (...args) => errors.push(args.map(String).join(' ')));
  const { window } = new JSDOM('<body><div id="list"></div><div id="page" class="Root__main-view"></div></body>', {
    url: 'https://xpui.app.spotify.com/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole,
  });
  const { document } = window;
  t.after(() => window.close());
  Object.entries(storage).forEach(([key, value]) => window.localStorage.setItem(key, value));

  const app = {
    window, document, errors, locale,
    requests: [], languages: [], delay: 0, statuses: [], notifications: [], volumeReads: 0, position: 10, shuffle: false,
    set(key, value) {
      window.localStorage.setItem(`romajin:${key}`, JSON.stringify(value));
      window.dispatchEvent(new window.Event('romajin:settings'));
    },
    fire: (type) => (listeners[type] ?? []).forEach((listener) => listener()),
    /** Like Spotify's full lyrics page. The active line is the one without a pointer cursor. */
    showLyrics(lines, active = 0) {
      document.getElementById('page').innerHTML = `<div style="--lyrics-color-active: red"><div></div><div>${
        lines.map((line, i) => `<div dir="auto" class="${i === active ? 'on' : 'off'}" style="cursor: ${i === active ? 'auto' : 'pointer'}"><div>${line}</div></div>`).join('')
      }</div></div>`;
    },
    subs: (position) => [...document.querySelectorAll(`.romajin-sub[data-position="${position}"]`)].map((el) => el.innerHTML),
    translations: () => app.subs('beforebegin'),
    readings: () => app.subs('afterend'),
    installDictionary() {
      const words = { 夢: 'ゆめ', 空: 'そら' };
      window.Kuroshiro = {
        default: class {
          async init() { }
          async convert(text, { to, mode }) {
            return mode === 'furigana'
              ? text.replace(/[夢空]/g, (char) => `<ruby>${char}<rt>${words[char]}</rt></ruby>`)
              : `${to}:${text}`;
          }
        },
      };
      window.KuromojiAnalyzer = class { };
    },
  };

  window.ResizeObserver = class { observe() { } };
  window.fetch = async (url, { body }) => {
    const texts = [...body].map(([, text]) => text);
    app.requests.push(texts);
    app.languages.push(new URL(url).searchParams.get('tl'));
    await sleep(app.delay);
    const status = app.statuses.shift() ?? 200;
    return { ok: status === 200, status, json: async () => texts.map((text) => `T:${text}`) };
  };

  if (dictionary) app.installDictionary();
  // jsdom doesn't load scripts here, so report them as blocked.
  new window.MutationObserver((records) => records.forEach(({ addedNodes }) => addedNodes.forEach((node) => {
    if (node.nodeName === 'SCRIPT') node.dispatchEvent(new window.Event(window.Kuroshiro ? 'load' : 'error'));
  }))).observe(document.body, { childList: true });

  const listeners = {};
  window.Spicetify = {
    React, ReactDOM: {}, Platform: {}, SVGIcons: {},
    Locale: { getLocale: () => app.locale, get: (key) => key },
    PopupModal: { display: ({ content }) => { app.modal = content } },
    Menu: { Item: class { constructor(name, enabled, open) { app.openSettings = open } register() { } } },
    ContextMenu: { Item: class { constructor(name, open, isShown) { app.contextMenu = { open, isShown } } register() { } deregister() { } } },
    showNotification: (content) => app.notifications.push(typeof content === 'string' ? content : renderToStaticMarkup(content)),
    Player: {
      data: { item: { name: 'Song' } },
      addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
      getDuration: () => 1000, getProgress: () => app.position, formatTime: String,
      getVolume: () => { app.volumeReads += 1; return 1 },
      isPlaying: () => true, getRepeat: () => 0, getShuffle: () => app.shuffle,
      toggleShuffle: () => setTimeout(() => { app.shuffle = !app.shuffle }, 100),
    },
  };
  window.eval(source);
  await until(() => app.contextMenu && document.getElementById('romajin'));
  await sleep(50);
  return app;
}
