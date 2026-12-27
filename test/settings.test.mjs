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

test('the settings dialog sets up an AI engine', async (t) => {
  const app = await start(t);
  const { window } = app;
  app.showLyrics(['夢を見る']);
  await until(() => app.translations().length);
  const dialog = await openDialog(t, app);
  const getRow = (label) => [...dialog.querySelectorAll('.row')].find(({ textContent }) => textContent.startsWith(label));
  const type = (element, value) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set.call(element, value);
    element.dispatchEvent(new window.Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  };
  assert.equal(getRow('API 키'), undefined);

  type(getRow('번역 엔진').querySelector('select'), 'claude');
  await until(() => getRow('API 키'));
  assert.match(getRow('번역 엔진').textContent, /Claude 서버로 전송/);
  await until(() => dialog.querySelector('[role="status"]')?.textContent.includes('API 키를 입력하세요'));
  assert.equal(app.aiRequests.length, 0);

  app.aiReplies = [{ status: 401 }];
  type(getRow('API 키').querySelector('input'), ' secret ');
  await until(() => !getRow('API 키').querySelector('button').disabled);
  getRow('API 키').querySelector('button').click();
  await until(() => app.aiRequests.length === 2);
  await until(() => /연결됐습니다: AI:夢を見る|올바르지 않습니다/.test(getRow('API 키').textContent));
  assert.equal(app.aiRequests[0].headers['x-api-key'], 'secret');
  assert.ok(!JSON.stringify({ ...window.localStorage }).includes('secret'), 'only stored if the user wants to');

  // The test only asks once, so that the user gets an answer soon.
  await until(() => !getRow('API 키').querySelector('button').disabled && app.translations()[0] === 'AI:夢を見る');
  const count = app.aiRequests.length;
  app.aiReplies = [{ status: 529 }];
  getRow('API 키').querySelector('button').click();
  await until(() => getRow('API 키').textContent.includes('몰려 있습니다'));
  assert.equal(app.aiRequests.length, count + 1);

  getRow('API 키 저장').querySelector('input').click();
  await until(() => window.localStorage.getItem('romajin:keys') === '{"claude":"secret"}');
  getRow('API 키 저장').querySelector('input').click();
  await until(() => window.localStorage.getItem('romajin:keys') === null);

  type(getRow('번역 스타일').querySelector('select'), 'custom');
  await until(() => dialog.querySelector('textarea'));
  assert.ok(app.errors.every((error) => !error.includes('secret')));
});

test('the size of the translation can be changed while it is shown', async (t) => {
  const app = await start(t, { storage: { 'romajin:style': '{"translationSize":"huge"}' } });
  const getSize = () => app.document.documentElement.style.getPropertyValue('--romajin-translation-size');
  assert.equal(getSize(), '0.55em');
  const dialog = await openDialog(t, app);
  const getSelect = () => [...dialog.querySelectorAll('label')].find(({ textContent }) => textContent.startsWith('번역 글자 크기'))?.querySelector('select');
  getSelect().value = 'large';
  getSelect().dispatchEvent(new app.window.Event('change', { bubbles: true }));
  await until(() => getSize() === '0.68em');
  dialog.querySelector('input').click();
  await until(() => !getSelect());
});
