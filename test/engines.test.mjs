import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import { start, until } from './spotify.mjs';

const LINES = ['夢を見る', 'Hello', '空が青い', '♪', '夢を見る'];
const TRANSLATED = ['AI:夢を見る', 'AI:空が青い', 'AI:夢を見る'];

const withEngine = (engine, setting = {}) => ({
  storage: {
    'romajin:translator': JSON.stringify({ active: true, engine, ...setting }),
    'romajin:keys': JSON.stringify({ [engine]: 'secret' }),
  },
});

const KEY_HEADERS = {
  gemini: ['x-goog-api-key', 'secret'],
  openai: ['authorization', 'Bearer secret'],
  claude: ['x-api-key', 'secret'],
};
Object.entries(KEY_HEADERS).forEach(([engine, [header, value]]) => {
  test(`translates whole songs with ${engine}`, async (t) => {
    const app = await start(t, withEngine(engine));
    app.showLyrics(LINES);
    await until(() => app.translations().length);
    assert.deepEqual(app.translations(), TRANSLATED);
    assert.equal(app.aiRequests.length, 1);
    assert.deepEqual(app.requests, [], 'nothing is sent to Google');
    const [{ headers, prompt, request }] = app.aiRequests;
    assert.equal(headers[header], value);
    assert.deepEqual(prompt, {
      title: 'Song', artist: 'Singer',
      lines: [{ id: 1, text: '夢を見る' }, { text: 'Hello' }, { id: 2, text: '空が青い' }, { text: '♪' }, { id: 3, text: '夢を見る' }],
    });
    assert.match(JSON.stringify(request), /into Korean.*십 대/s);
    if (engine === 'gemini') assert.equal(request.generationConfig.thinkingConfig.thinkingLevel, 'high');
  });
});

test('keeps translated songs for the next start', async (t) => {
  const indexedDB = new IDBFactory();
  const first = await start(t, { ...withEngine('gemini'), indexedDB });
  first.showLyrics(LINES);
  await until(() => first.translations().length);

  const second = await start(t, { ...withEngine('gemini'), indexedDB });
  second.showLyrics(LINES);
  await until(() => second.translations().length);
  assert.deepEqual(second.translations(), TRANSLATED);
  assert.equal(second.aiRequests.length, 0);

  // Another style is another translation.
  second.set('translator', { active: true, engine: 'gemini', translationStyle: 'literal' });
  await until(() => second.aiRequests.length === 1);
});

test('works without a database', async (t) => {
  const app = await start(t, { ...withEngine('gemini'), indexedDB: undefined });
  app.window.indexedDB = undefined;
  app.showLyrics(LINES);
  await until(() => app.translations().length);
});

test('does not pay for skipped songs and previews', async (t) => {
  const app = await start(t, withEngine('gemini'));
  app.showLyrics(['夢を見る']);
  await sleep(200);
  app.showLyrics(['空が青い']);
  await until(() => app.translations().length);
  app.document.getElementById('page').innerHTML = '<div class="Root__right-sidebar"><div style="--lyrics-color-active: red"><div dir="auto"><div>夢だけ</div></div></div></div>';
  await sleep(1300);
  assert.deepEqual(app.aiRequests.map(({ prompt }) => prompt.lines[0].text), ['空が青い']);
});

test('tries once more when lines are missing', async (t) => {
  const app = await start(t, withEngine('openai'));
  app.aiReplies = [{ lines: [{ id: 1, text: 'only one' }] }];
  app.showLyrics(LINES);
  await until(() => app.translations().length);
  assert.deepEqual(app.translations(), TRANSLATED);
  assert.equal(app.aiRequests.length, 2);
});

test('explains what is wrong without trying in vain', async (t) => {
  const replies = [
    ['gemini', { status: 400, response: { error: { details: [{ reason: 'API_KEY_INVALID' }] } } }, /올바르지 않습니다/],
    ['openai', { status: 429, response: { error: { code: 'insufficient_quota' } } }, /잔액/],
    ['claude', { status: 400, response: { error: { message: 'Your credit balance is too low' } } }, /잔액/],
    ['claude', { response: { stop_reason: 'refusal', content: [] } }, /다른 모델/],
    ['gemini', { response: { promptFeedback: { blockReason: 'OTHER' } } }, /다른 모델/],
  ];
  for (const [engine, reply, message] of replies) {
    const app = await start(t, withEngine(engine));
    app.aiReplies = [reply];
    app.showLyrics(LINES);
    await until(() => app.notifications.length);
    assert.match(app.notifications[0], message);
    await sleep(50);
    assert.deepEqual([app.aiRequests.length, app.requests.length, app.translations().length], [1, 0, 0]);
    assert.ok(!app.errors.join().includes('secret'));
  }
});

test('falls back to Google only if the user wants to, and tries the engine again', async (t) => {
  const app = await start(t, withEngine('claude', { fallback: true }));
  app.aiReplies = [{ status: 401 }];
  app.showLyrics(LINES);
  await until(() => app.translations().length);
  assert.deepEqual(app.translations(), ['T:夢を見る', 'T:空が青い', 'T:夢を見る']);
  assert.equal(app.notifications.length, 1);
  await sleep(1200);
  assert.equal(app.aiRequests.length, 1);

  app.fire('songchange');
  app.showLyrics(LINES);
  await until(() => app.translations()[0] === 'AI:夢を見る');
  assert.equal(app.requests.length, 1);
});

test('drops the answer when the engine changes meanwhile', async (t) => {
  const app = await start(t, withEngine('gemini'));
  app.delay = 300;
  app.showLyrics(LINES);
  await until(() => app.aiRequests.length === 1);
  app.set('translator', { active: true, engine: 'google' });
  await until(() => app.translations().length);
  await sleep(400);
  assert.equal(app.translations()[0], 'T:夢を見る');
  assert.deepEqual(app.errors, []);
});

test('tells while an engine is working on the shown song', async (t) => {
  const app = await start(t, withEngine('gemini'));
  const getProgress = () => app.document.querySelector('.romajin-progress').textContent;
  app.delay = 1000;
  app.showLyrics(LINES);
  await sleep(200);
  assert.equal(getProgress(), '');
  await until(() => getProgress() === '번역하는 중…');
  app.document.getElementById('page').innerHTML = '';
  await until(() => getProgress() === '');
  app.showLyrics(LINES);
  await until(() => getProgress() !== '');
  await until(() => app.translations().length);
  assert.equal(getProgress(), '');

  app.aiReplies = [{ status: 401 }];
  app.showLyrics(['空が高い']);
  await until(() => getProgress() !== '');
  await until(() => app.notifications.length);
  await until(() => getProgress() === '');
});

test('recommends another model when one is overloaded', async (t) => {
  const app = await start(t, withEngine('gemini'));
  app.aiReplies = [{ status: 503 }, { status: 503 }];
  app.showLyrics(LINES);
  await until(() => app.notifications.length);
  assert.match(app.notifications[0], /몰려 있습니다. 다른 모델/);
  assert.equal(app.aiRequests.length, 2);
});

test('translates songs again that were saved with older instructions', async (t) => {
  const indexedDB = new IDBFactory();
  const first = await start(t, { ...withEngine('gemini'), indexedDB });
  first.showLyrics(LINES);
  await until(() => first.translations().length);
  first.window.close();
  // What version 1 left behind, with the same key.
  const read = (request) => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) });
  const [key] = await read((await read(indexedDB.open('romajin'))).transaction('translations').objectStore('translations').getAllKeys());
  const old = new IDBFactory();
  const request = old.open('romajin', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('translations').put(['old', 'old', 'old'], key);
  (await read(request)).close();

  const second = await start(t, { ...withEngine('gemini'), indexedDB: old });
  second.showLyrics(LINES);
  await until(() => second.translations().length);
  assert.deepEqual(second.translations(), TRANSLATED);
});

test('repeated lines can have different translations', async (t) => {
  const app = await start(t, withEngine('gemini'));
  app.aiReplies = [{ lines: [{ id: 1, text: 'first' }, { id: 2, text: 'other' }, { id: 3, text: 'second' }] }];
  app.showLyrics(LINES);
  await until(() => app.translations().length);
  assert.deepEqual(app.translations(), ['first', 'other', 'second']);
  // The panel doesn't tell which of them it shows.
  app.document.getElementById('page').innerHTML = '<div class="Root__right-sidebar"><div style="--lyrics-color-active: red"><div dir="auto"><div>夢を見る</div></div></div></div>';
  await until(() => app.translations().length === 1);
  assert.deepEqual(app.translations(), ['first']);
  assert.equal(app.aiRequests.length, 1);
});
