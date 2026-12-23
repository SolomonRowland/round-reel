// Music ducking: the bed drops under talking and comes back in the quiet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ducker, chime } from '../js/music.js';

const run = (f, secs, amp) => { let g = 1; for (let i = 0; i < secs * 48000; i++) { const v = amp * Math.sin(i * 0.05); g = f(v, v); } return g; };

test('quiet sound such as wind and birds leaves the music alone', () => {
  assert.ok(run(ducker(), 2, 0.008) > 0.99);
});
test('talking drops the music to about a third within half a second', () => {
  const g = run(ducker(), 0.5, 0.2);
  assert.ok(g < 0.4 && g > 0.3, String(g));
});
test('a short gap between words does not let the music back in, a long quiet does', () => {
  const f = ducker(); run(f, 1, 0.2);
  assert.ok(run(f, 0.25, 0) < 0.5, 'a quarter second of quiet');
  assert.ok(run(f, 3, 0) > 0.95, 'three seconds of quiet');
});

test('the pop-up chime is short, quiet, and starts and ends on silence', () => {
  const c = chime(48000); let peak = 0; for (const v of c) peak = Math.max(peak, Math.abs(v));
  assert.ok(c.length > 48000 && c.length < 48000 * 1.6, 'a little over a second');
  assert.ok(peak > 0.08 && peak < 0.3, 'heard, but never loud: ' + peak);
  assert.ok(Math.abs(c[0]) < 0.001 && Math.abs(c[c.length - 1]) < 0.001, 'no click at either end');
});
