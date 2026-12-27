import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { start, until } from './spotify.mjs';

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
  Object.assign(globalThis, { window, document });
  const { createRoot } = await import('react-dom/client');
  app.openSettings();
  const dialog = document.body.appendChild(document.createElement('div'));
  const root = createRoot(dialog);
  t.after(() => root.unmount());
  root.render(app.modal);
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
});
