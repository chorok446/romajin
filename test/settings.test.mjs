import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { start, until } from './spotify.mjs';

async function openDialog(t, app) {
  const { window, document } = app;
  Object.assign(globalThis, { window, document });
  const { createRoot } = await import('react-dom/client');
  app.openSettings();
  const dialog = document.body.appendChild(document.createElement('div'));
  const root = createRoot(dialog);
  t.after(() => root.unmount());
  root.render(app.modal);
  await until(() => dialog.querySelector('input'));
  return dialog;
}

test('replaces broken settings with the defaults', async (t) => {
  const app = await start(t, { storage: { 'romajin:translator': '{broken', 'romajin:kuroshiro': '{"to":"klingon"}', 'romajin:style': 'null' } });
  app.showLyrics(['夢を見る']);
  await until(() => app.readings().length);
  assert.deepEqual(app.readings(), ['romaji:夢を見る']);
  // The user may have turned the translation off, which sends lyrics to Google.
  assert.deepEqual(app.requests, []);
  app.set('translator', { targetLanguage: 'en' });
  await until(() => app.translations().length);
});

test('the settings dialog only stores what the user changes', async (t) => {
  const app = await start(t);
  const { window, document } = app;
  const dialog = await openDialog(t, app);
  await until(() => dialog.querySelector('input'));
  await sleep(50);
  assert.equal(window.localStorage.length, 0);

  dialog.querySelector('input').click();
  await until(() => !dialog.querySelector('input').checked);
  assert.equal(window.localStorage.getItem('romajin:translator'), '{"active":false}');

  const getSwitches = () => dialog.querySelectorAll('.group:last-child input');
  assert.equal(getSwitches().length, 4);
  getSwitches()[1].click();
  await until(() => getSwitches().length === 2);
  assert.equal(window.localStorage.getItem('romajin:style'), '{"lyrics":false}');

  // The size of the lyrics is up to Spotify without the look, and there is no furigana yet.
  const getSelects = () => dialog.querySelectorAll('select');
  assert.equal(getSelects().length, 2);
  const select = (element, value) => {
    element.value = value;
    element.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  select(getSelects()[1], 'furigana');
  await until(() => getSelects().length === 3);
  select(getSelects()[2], 'large');
  await until(() => document.documentElement.style.getPropertyValue('--romajin-furigana-size') === '0.5em');
  getSwitches()[1].click();
  await until(() => getSelects().length === 4);
  select(getSelects()[3], 'extraLarge');
  await until(() => document.documentElement.style.getPropertyValue('--romajin-lyrics-scale') === '1.3');
  assert.deepEqual(JSON.parse(window.localStorage.getItem('romajin:style')), { lyrics: true, furiganaSize: 'large', lyricsSize: 'extraLarge' });
});

test('the settings dialog shows what failed and tries again', async (t) => {
  const app = await start(t, { dictionary: false });
  const dialog = await openDialog(t, app);
  const getProblems = () => [...dialog.querySelectorAll('[role="status"] .row')].map(({ textContent }) => textContent);
  assert.deepEqual(getProblems(), []);

  app.statuses = [400];
  app.showLyrics(['夢を見る']);
  await until(() => getProblems().length === 2);
  assert.match(getProblems()[0], /발음 사전.*다시 시도/);
  assert.match(getProblems()[1], /번역하지 못했습니다.*다시 시도/);
  assert.equal(app.notifications.length, 2);

  app.delay = 200;
  app.installDictionary();
  dialog.querySelector('[role="status"] button').click();
  await until(() => getProblems().some((text) => text.includes('시도하는 중')));
  await until(() => getProblems().length === 0);
  assert.deepEqual([app.translations(), app.readings()], [['T:夢を見る'], ['romaji:夢を見る']]);
});

test('failures are announced only once', async (t) => {
  const app = await start(t);
  app.statuses = [400, 400];
  app.showLyrics(['夢を見る']);
  await until(() => app.requests.length === 1);
  app.fire('songchange');
  app.showLyrics(['空が青い']);
  await until(() => app.requests.length === 2);
  await sleep(100);
  assert.equal(app.notifications.length, 1);
});
