import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { start, until } from './spotify.mjs';

const LINES = ['夢を見る', '空が青い', '夢'];

function getMedia({ document }) {
  return [...document.getElementById('romajin').sheet.cssRules].filter(({ media }) => media).map(({ media }) => media.mediaText);
}

test('shows the player and marks the lines', async (t) => {
  const app = await start(t);
  app.showLyrics(LINES, 1);
  await until(() => app.document.querySelector('#page .romajin-player'));
  assert.deepEqual([...app.document.querySelectorAll('#page [dir]')].map(({ dataset }) => dataset.romajinState), ['past', 'active', 'future']);
});

test('updates the player', async (t) => {
  const app = await start(t);
  app.showLyrics(LINES);
  await until(() => app.document.querySelector('.romajin-player'));
  await sleep(1500);
  app.volumeReads = 0;
  await sleep(2000);
  assert.ok(app.volumeReads <= 3, `${app.volumeReads} full refreshes in 2 s`);

  app.position = 500;
  await until(() => app.document.querySelector('.romajin-player-times span').dataset.time === '500', 1000);
  const shuffle = app.document.querySelector('.romajin-player [aria-label="셔플"]');
  shuffle.click();
  await until(() => shuffle.getAttribute('aria-pressed') === 'true', 800);
  app.window.Spicetify.Player.data.item = { name: 'Next' };
  app.fire('songchange');
  assert.equal(app.document.querySelector('.romajin-player-title').textContent, 'Next');
});

test('turns each part of the look off and on', async (t) => {
  const app = await start(t);
  app.showLyrics(LINES);
  await until(() => app.document.querySelector('.romajin-player'));
  const initial = getMedia(app);
  const without = (condition) => initial.map((text) => text.startsWith(`(${condition}: 0`) ? 'not all' : text);
  assert.ok(initial.every((text) => /^\(min-(width|height): 0/.test(text)));

  app.set('style', { app: false });
  assert.deepEqual(getMedia(app), without('min-width'));
  assert.ok(app.document.querySelector('.romajin-player'));

  app.set('style', { lyrics: false, hideSung: false, blur: false });
  assert.deepEqual(getMedia(app), without('min-height'));
  assert.equal(app.document.querySelector('.romajin-player'), null);
  await until(() => app.readings().length);
  const root = app.document.documentElement;
  assert.ok(root.hasAttribute('data-romajin-keep-sung') && root.hasAttribute('data-romajin-sharp'));
  assert.ok(root.hasAttribute('data-romajin-lyrics'));

  app.set('style', {});
  assert.deepEqual(getMedia(app), initial);
  assert.ok(app.document.querySelector('.romajin-player'));
});

test('starts with the look turned off', async (t) => {
  const app = await start(t, { storage: { 'romajin:style': '{"app":false,"lyrics":false}' } });
  app.showLyrics(LINES);
  await until(() => app.readings().length);
  assert.ok(getMedia(app).every((text) => text === 'not all'));
  assert.equal(app.document.querySelector('.romajin-player'), null);
});

test('keeps the lyrics working if the look fails', async (t) => {
  const app = await start(t);
  app.document.querySelector = () => { throw new Error('Unexpected page') };
  app.showLyrics(LINES);
  await until(() => app.readings().length && app.errors.some((error) => error.includes('Unexpected page')));
  assert.equal(app.document.querySelectorAll('.romajin-player').length, 0);
  assert.ok(getMedia(app).includes('not all'));
});

test('only scrolling the lyrics brings sung lines back', async (t) => {
  const app = await start(t);
  app.showLyrics(LINES);
  await until(() => app.document.querySelector('.romajin-player'));
  const { Event, KeyboardEvent } = app.window;
  const root = app.document.documentElement;
  app.document.getElementById('list').dispatchEvent(new Event('wheel', { bubbles: true }));
  assert.ok(!root.hasAttribute('data-romajin-scrolling'));
  app.document.querySelector('#page [dir]').dispatchEvent(new Event('wheel', { bubbles: true }));
  assert.ok(root.hasAttribute('data-romajin-scrolling'));
  root.removeAttribute('data-romajin-scrolling');
  app.document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }));
  assert.ok(root.hasAttribute('data-romajin-scrolling'));

  root.removeAttribute('data-romajin-scrolling');
  const addScrollbar = (id) => {
    const scrollbar = app.document.getElementById(id).appendChild(app.document.createElement('div'));
    scrollbar.className = 'os-scrollbar';
    return scrollbar;
  };
  const other = addScrollbar('list');
  other.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  other.dispatchEvent(new Event('pointerup', { bubbles: true }));
  assert.ok(!root.hasAttribute('data-romajin-scrolling'), 'another scrollbar');
  const scrollbar = addScrollbar('page');
  scrollbar.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  await sleep(2700);
  assert.ok(root.hasAttribute('data-romajin-scrolling'), 'while dragging');
  scrollbar.dispatchEvent(new Event('pointerup', { bubbles: true }));
  await sleep(2700);
  assert.ok(!root.hasAttribute('data-romajin-scrolling'), 'after dragging');
  scrollbar.dispatchEvent(new Event('pointercancel', { bubbles: true }));
  assert.ok(!root.hasAttribute('data-romajin-scrolling'), 'after a later event');
});

test('follows lines that only change their class', async (t) => {
  const app = await start(t);
  app.showLyrics(LINES);
  await until(() => app.document.querySelector('.romajin-player') && app.readings().length);
  const lines = [...app.document.querySelectorAll('#page [dir]')];
  const setActive = (line, active) => { line.className = active ? 'on' : 'off'; line.style.cursor = active ? 'auto' : 'pointer' };
  const getStates = () => lines.map(({ dataset }) => dataset.romajinState);
  // Halfway through, no line is active.
  setActive(lines[0], false);
  await sleep(0);
  assert.deepEqual(getStates(), [undefined, undefined, undefined]);
  setActive(lines[1], true);
  await sleep(0);
  assert.deepEqual(getStates(), ['past', 'active', 'future']);
});

test("keeps the background of Spotify's lyrics page when only the app look is on", async (t) => {
  const app = await start(t, { storage: { 'romajin:style': '{"lyrics":false}' } });
  const { document } = app;
  document.body.innerHTML = '<div class="main-view-container__scroll-node-child"><main id="page"></main></div>';
  app.showLyrics(LINES);
  const background = document.querySelector('#page > div > div');
  const hidden = [...document.getElementById('romajin').sheet.cssRules]
    .flatMap((rule) => (rule.media && rule.media.mediaText !== 'not all' ? [...rule.cssRules] : []))
    .filter(({ style, selectorText }) => style?.display === 'none' && background.matches(selectorText));
  assert.deepEqual(hidden.map(({ selectorText }) => selectorText), []);
});

test('the current line stays in place when translations arrive', async (t) => {
  const app = await start(t);
  const { document, window } = app;
  const page = document.getElementById('page');
  page.dataset.overlayscrollbarsViewport = '';
  // jsdom has no layout: lines are 50px high, plus 30px for a translation.
  let scrollTop = 100;
  Object.defineProperty(page, 'scrollTop', { get: () => scrollTop });
  page.scrollBy = ({ top }) => { scrollTop += top };
  window.Element.prototype.getBoundingClientRect = function () {
    if (this === page) return { top: 0, bottom: 200 };
    const getHeight = (line) => 50 + 30 * line.querySelectorAll('[data-position="beforebegin"]').length;
    const lines = [...document.querySelectorAll('#page [dir]')];
    const top = lines.slice(0, lines.indexOf(this)).reduce((sum, line) => sum + getHeight(line), 0) - scrollTop;
    return { top, bottom: top + getHeight(this) };
  };
  app.showLyrics(['夢を1', '夢を2', '夢を3', '夢を4', '夢を5'], 3);
  const getTop = () => document.querySelector('#page .on').getBoundingClientRect().top;
  assert.equal(getTop(), 50);
  await until(() => app.translations().length === 5);
  assert.equal(getTop(), 50);
  assert.equal(scrollTop, 190);
});

test('cleans up when Spotify reuses the lyrics page', async (t) => {
  const app = await start(t);
  app.showLyrics(LINES);
  await until(() => app.document.querySelector('.romajin-player'));
  const page = app.document.querySelector('[data-romajin-page]');
  page.removeAttribute('style');
  page.append(app.document.createElement('p'));
  await until(() => !app.document.querySelector('.romajin-player'));
  assert.equal(app.document.querySelector('[data-romajin-page]'), null);
  assert.ok(!app.document.documentElement.hasAttribute('data-romajin-lyrics'));
});

test('only loads the cover while the look needs it', async (t) => {
  const app = await start(t, { storage: { 'romajin:style': '{"lyrics":false}' } });
  let images = 0;
  app.window.Image = class { decode() { images += 1; return new Promise(() => { }) } };
  app.window.Spicetify.Player.data.item.images = [{ url: 'https://example.invalid/a' }];
  app.fire('songchange');
  assert.equal(images, 0);
  app.set('style', {});
  assert.equal(images, 1);
});
