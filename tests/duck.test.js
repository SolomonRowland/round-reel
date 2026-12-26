// Music ducking: the bed drops under talking and comes back in the quiet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ducker } from '../js/music.js';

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

// Cleaning the clips' own sound: wind rumble goes, a quiet voice is lifted, a loud one is brought down, and the quiet is left alone.
test('the sound cleaner cuts rumble and evens out voices', async () => {
  const { cleaner } = await import('../js/music.js');
  const R = 48000, tone = (f, amp, secs) => { const d = new Float32Array(secs * R * 2); for (let i = 0; i < secs * R; i++) d[2 * i] = d[2 * i + 1] = amp * Math.sin((2 * Math.PI * f * i) / R); return d; };
  const rms = (d) => { let s = 0, n = 0; for (let i = 4 * R * 2; i < d.length; i += 2) { s += d[i] * d[i]; n++; } return Math.sqrt(s / n); };
  const run = (f, amp) => { const d = tone(f, amp, 6), was = rms(d); cleaner()(d); let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v)); return { was, now: rms(d), peak }; };
  const rumble = run(40, 0.3); assert.ok(rumble.now < rumble.was / 30, 'wind rumble is cut hard');
  const quiet = run(300, 0.042); assert.ok(quiet.now > quiet.was * 2 && quiet.now < 0.13, 'a quiet voice is lifted');
  const normal = run(300, 0.141); assert.ok(Math.abs(normal.now - normal.was) < 0.01, 'a voice at a good level is left where it is');
  const loud = run(1000, 0.5); assert.ok(loud.now < loud.was * 0.6, 'a loud voice is brought down');
  const hush = run(2000, 0.01); assert.ok(Math.abs(hush.now - hush.was) < 0.001, 'the quiet background is not lifted');
  const over = run(1000, 1.2); assert.ok(over.peak <= 1, 'nothing is pushed past full level');
});
