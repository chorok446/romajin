import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { start, until } from './spotify.mjs';

const block = (lines) => `<div style="--lyrics-color-active: red">${lines.map((line) => `<div dir="auto"><div>${line}</div></div>`).join('')}</div>`;

test('translates and reads only Japanese lines', async (t) => {
  const app = await start(t);
  app.showLyrics(['夢を見る', 'Hello！', '夢', '별이 빛나★', 'Go →']);
  await until(() => app.translations().length && app.readings().length);
  assert.deepEqual(app.requests, [['夢を見る', '夢']]);
  assert.deepEqual(app.translations(), ['T:夢を見る', 'T:夢']);
  assert.deepEqual(app.readings(), ['romaji:夢を見る', 'romaji:夢']);
});

test('leaves Chinese songs alone', async (t) => {
  const app = await start(t);
  app.showLyrics(['你好世界', '我愛你']);
  await sleep(200);
  assert.deepEqual(app.requests, []);
  assert.deepEqual(app.readings(), []);
});

test('changing how readings are shown does not translate again', async (t) => {
  const app = await start(t);
  app.showLyrics(['夢を見る']);
  await until(() => app.translations().length);
  app.set('kuroshiro', { to: 'hiragana', mode: 'furigana' });
  await until(() => app.readings()[0]?.includes('<ruby>'));
  app.set('translator', { active: false });
  assert.deepEqual(app.translations(), []);
  app.set('translator', { active: true });
  assert.deepEqual(app.translations(), ['T:夢を見る']);
  assert.equal(app.requests.length, 1);
  app.set('translator', { targetLanguage: 'en' });
  await until(() => app.requests.length === 2);
});

test('escapes lyrics in furigana', async (t) => {
  const app = await start(t, { storage: { 'romajin:kuroshiro': '{"mode":"furigana"}' } });
  app.showLyrics(['夢の&lt;img src=x&gt;']);
  await until(() => app.readings().length);
  assert.equal(app.document.querySelector('.romajin-furigana img'), null);
  assert.match(app.readings()[0], /&lt;img src=x&gt;/);
});

test('retries temporary translation errors, others on the next song', async (t) => {
  const app = await start(t);
  app.statuses = [503];
  app.showLyrics(['夢を見る']);
  await until(() => app.translations().length);
  assert.equal(app.requests.length, 2);

  app.statuses = [400];
  app.showLyrics(['空が青い']);
  await sleep(1500);
  assert.equal(app.requests.length, 3);
  app.fire('songchange');
  app.showLyrics(['空が青い']);
  await until(() => app.translations().length);
});

test('splits long lyrics into several requests', async (t) => {
  const app = await start(t);
  app.showLyrics(Array.from({ length: 250 }, (_, i) => `あ${i}`));
  await until(() => app.translations().length === 250);
  assert.deepEqual(app.requests.map(({ length }) => length), [100, 100, 50]);
});

test('works without the dictionary and recovers once online', async (t) => {
  const app = await start(t, { dictionary: false });
  app.showLyrics(['夢を見る']);
  await until(() => app.translations().length);
  await until(() => app.errors.some((error) => error.includes('Could not load')));
  app.installDictionary();
  await sleep(100);
  app.window.dispatchEvent(new app.window.Event('online'));
  await until(() => app.readings().length);
});

test('shows plain text in the notification, even with furigana', async (t) => {
  const app = await start(t, { storage: { 'romajin:kuroshiro': '{"to":"hiragana","mode":"furigana"}' } });
  app.document.body.insertAdjacentHTML('beforeend', '<div class="main-entityHeader-title" data-context-menu-open="true">夢</div>');
  assert.equal(app.contextMenu.isShown(), true);
  await app.contextMenu.open();
  assert.match(app.notifications[0], /hiragana:夢/);
  assert.doesNotMatch(app.notifications[0], /ruby/);
});

test('ignores changes that have nothing to do with the lyrics', async (t) => {
  const app = await start(t);
  app.showLyrics(['夢を見る']);
  await until(() => app.readings().length && app.translations().length);
  await sleep(700);
  let renders = 0;
  const { document } = app;
  const querySelectorAll = document.querySelectorAll.bind(document);
  document.querySelectorAll = (selector) => {
    if (selector.includes('--lyrics-color-active') && selector.includes('dir=')) renders += 1;
    return querySelectorAll(selector);
  };
  for (let i = 0; i < 50; i += 1) {
    document.getElementById('list').append(document.createElement('p'));
    await sleep(5);
  }
  await sleep(700);
  assert.ok(renders <= 3, `${renders} renders`);
  renders = 0;
  await sleep(700);
  assert.equal(renders, 0);
});

test('sends nothing anymore once the translation is turned off', async (t) => {
  const app = await start(t);
  app.statuses = [503];
  app.showLyrics(['夢を見る']);
  await until(() => app.requests.length === 1);
  app.set('translator', { active: false });
  await sleep(1300);
  assert.equal(app.requests.length, 1);
  assert.deepEqual(app.errors, []);
  app.set('translator', { active: true });
  await until(() => app.translations().length);
});

test('stops long lyrics halfway when the language changes', async (t) => {
  const app = await start(t);
  app.delay = 100;
  app.showLyrics(Array.from({ length: 250 }, (_, i) => `あ${i}`));
  await sleep(150);
  assert.equal(app.requests.length, 2, 'one request at a time');
  app.set('translator', { targetLanguage: 'en' });
  await until(() => app.translations().length === 250);
  assert.deepEqual(app.languages, ['ko', 'ko', 'en', 'en', 'en']);
});

test('tells apart the songs of different blocks', async (t) => {
  const app = await start(t);
  app.document.getElementById('page').innerHTML = block(['夢を見る', '空']) + block(['你好世界']) + block(['空']);
  await until(() => app.readings().length);
  assert.deepEqual(app.requests, [['夢を見る', '空']]);
  assert.deepEqual(app.readings(), ['romaji:夢を見る', 'romaji:空', 'romaji:空']);
});

test('only loads the dictionary for Japanese lyrics', async (t) => {
  const app = await start(t, { dictionary: false });
  app.showLyrics(['Hello', '你好世界']);
  await sleep(200);
  assert.equal(app.document.querySelectorAll('script').length, 0);
  assert.deepEqual(app.errors, []);
});

test('the notification does not wait for a slow dictionary', async (t) => {
  const app = await start(t);
  app.window.Kuroshiro.default.prototype.init = () => new Promise(() => { });
  app.document.body.insertAdjacentHTML('beforeend', '<div class="main-entityHeader-title" data-context-menu-open="true">夢</div>');
  app.contextMenu.isShown();
  await app.contextMenu.open();
  assert.match(app.notifications[0], /T:夢/);
  app.set('translator', { active: false });
  await app.contextMenu.open();
  assert.match(app.notifications[1], /잠시 후/);
});
