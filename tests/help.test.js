// The Help Center: every guide is complete, and every picture it shows is in the app and kept for offline use.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { HELP } from '../js/settings.js';

const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const pics = HELP.flatMap((t) => [t.pic, ...(t.steps || []).map((s) => s[2])]).filter(Boolean);

test('every guide has a title, a blurb and questions, and ids are not repeated', () => {
  HELP.forEach((t) => { assert.ok(t.id && t.title && t.blurb && t.qa.length, t.id); (t.steps || []).forEach((s) => assert.ok(s[0] && s[1], t.id + ' step')); });
  assert.equal(new Set(HELP.map((t) => t.id)).size, HELP.length);
});
test('every guide shows at least one picture of the app, apart from the reel, sound and fix guides', () => {
  HELP.forEach((t) => { if (!['reel', 'sound', 'fix'].includes(t.id)) assert.ok(t.pic || (t.steps || []).some((s) => s[2]), t.id); });
});
test('every picture exists and is cached for use on the course', () => {
  assert.ok(pics.length >= 15);
  pics.forEach((p) => { assert.ok(existsSync(new URL('../assets/help/' + p + '.jpg', import.meta.url)), p + ' is missing'); assert.ok(sw.includes(`'assets/help/${p}.jpg'`), p + ' is not cached'); });
});
test('the guides no longer mention buttons that have gone', () => {
  const all = JSON.stringify(HELP);
  ['red button', 'Wrong Player', 'Add Note', 'Open Shot Details before'].forEach((w) => assert.ok(!all.includes(w), w));
});
