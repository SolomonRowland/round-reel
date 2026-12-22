// Background music. The ten built-in tracks are not recordings: each one is a short recipe (tempo,
// key, chords, instruments) that this file turns into sound on the device. That keeps the app free of
// music files and of licensing questions. A track is a loop a little over a minute long.

export const SR = 48000;

// prog: one chord per bar, as steps of the major scale (0 = home chord). parts: which instruments play.
export const TRACKS = [
  { id: 'morning', name: 'Morning Fairway', mood: 'Calm and open', bpm: 76, root: 48, prog: [0, 4, 5, 3], parts: ['pad', 'arp', 'lead'] },
  { id: 'backnine', name: 'Back Nine', mood: 'Easy groove', bpm: 92, root: 43, prog: [5, 3, 0, 4], parts: ['keys', 'bass', 'kick'] },
  { id: 'clubhouse', name: 'Clubhouse', mood: 'Warm and relaxed', bpm: 84, root: 41, prog: [1, 4, 0, 5], parts: ['keys', 'bass', 'pad'], seventh: true },
  { id: 'sunday', name: 'Easy Sunday', mood: 'Slow and gentle', bpm: 68, root: 50, prog: [0, 3, 0, 4], parts: ['pad', 'lead'] },
  { id: 'dew', name: 'Dew Sweep', mood: 'Light and bright', bpm: 100, root: 45, prog: [0, 2, 3, 4], parts: ['arp', 'bass', 'pad'] },
  { id: 'shadows', name: 'Long Shadows', mood: 'Thoughtful', bpm: 72, root: 52, prog: [5, 3, 0, 2], parts: ['pad', 'lead', 'bass'] },
  { id: 'porch', name: 'Front Porch', mood: 'Friendly pluck', bpm: 88, root: 48, prog: [0, 3, 4, 3], parts: ['pluck', 'bass'] },
  { id: 'tailwind', name: 'Tailwind', mood: 'Upbeat', bpm: 104, root: 50, prog: [0, 4, 5, 3], parts: ['arp', 'kick', 'bass', 'keys'] },
  { id: 'golden', name: 'Golden Hour', mood: 'Soft glow', bpm: 80, root: 46, prog: [3, 0, 4, 5], parts: ['pad', 'keys'], seventh: true },
  { id: 'turn', name: 'The Turn', mood: 'Steady and confident', bpm: 96, root: 43, prog: [0, 5, 3, 4], parts: ['keys', 'arp', 'kick', 'bass'] },
];

const SCALE = [0, 2, 4, 5, 7, 9, 11];
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
/** A note of the scale, `step` steps above the root. */
const tone = (root, step) => root + 12 * Math.floor(step / 7) + SCALE[((step % 7) + 7) % 7];
const TAU = Math.PI * 2;

const cache = new Map();

/** Build a track. Returns { L, R } at 48 kHz that loops cleanly. */
export function renderTrack(id) {
  if (cache.has(id)) return cache.get(id);
  const t = TRACKS.find((x) => x.id === id) || TRACKS[0];
  const beat = 60 / t.bpm, bar = beat * 4, reps = 8, bars = t.prog.length * reps;
  const N = Math.round(bars * bar * SR), L = new Float32Array(N), R = new Float32Array(N);
  let seed = [...t.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const has = (p) => t.parts.includes(p);

  /** One note. `shape(time, length)` is its loudness over time; notes that run past the end wrap round to the start. */
  const note = (midi, start, len, amp, pan, shape, overtone = 0.25, detune = 0) => {
    const f = hz(midi), i0 = Math.round(start * SR), n = Math.round(len * SR), gl = amp * (1 - pan) * 0.7, gr = amp * (1 + pan) * 0.7;
    const w1 = (TAU * f * (1 + detune)) / SR, w2 = (TAU * f * (1 - detune)) / SR, w3 = (TAU * f * 2) / SR;
    for (let i = 0; i < n; i++) {
      const e = shape(i / SR, len);
      if (e < 0.0005) continue;
      const s = (Math.sin(w1 * i) + (detune ? Math.sin(w2 * i) : 0) + overtone * Math.sin(w3 * i)) * e, k = (i0 + i) % N;
      L[k] += s * gl; R[k] += s * gr;
    }
  };
  const swell = (x, len) => Math.min(1, x / (len * 0.3)) * Math.min(1, (len - x) / (len * 0.35));
  const ring = (rate) => (x) => Math.min(1, x / 0.006) * Math.exp(-x * rate);

  for (let b = 0; b < bars; b++) {
    const at = b * bar, rep = Math.floor(b / t.prog.length), deg = t.prog[b % t.prog.length];
    const chord = [0, 2, 4].concat(t.seventh ? [6] : []).map((s) => tone(t.root, deg + s));
    // the arrangement builds and thins so the loop does not feel like four bars on repeat
    const full = rep >= 2 && rep <= 6, top = rep >= 4 && rep <= 6;
    if (has('pad')) chord.forEach((m, i) => note(m + 12, at - bar * 0.08, bar * 1.25, 0.05, (i - 1) * 0.35, swell, 0.15, 0.0025));
    if (has('keys')) [0, 2].forEach((bt) => chord.forEach((m, i) => note(m + 12, at + bt * beat + i * 0.012, beat * 2.4, bt ? 0.04 : 0.055, (i - 1.5) * 0.25, ring(1.9), 0.45)));
    if (has('bass') && rep >= 1) { note(tone(t.root, deg) - 12, at, beat * 2.2, 0.16, 0, ring(1.4), 0.2); if (full) note(tone(t.root, deg) - 12, at + beat * 2.5, beat * 1.2, 0.11, 0, ring(2.2), 0.2); }
    if (has('arp') && rep >= 1) for (let e = 0; e < 8; e++) { const m = chord[[0, 1, 2, 1, 0, 2, 1, 2][e] % chord.length] + 24; note(m, at + e * beat * 0.5, beat * 1.1, full ? 0.045 : 0.03, e % 2 ? 0.45 : -0.45, ring(5), 0.3); }
    if (has('pluck')) for (let e = 0; e < 8; e++) { if (e === 3 || (e === 6 && !full)) continue; const m = chord[[0, 2, 1, 2, 0, 1, 2, 1][e] % chord.length] + 12; note(m, at + e * beat * 0.5, beat * 1.6, e % 4 ? 0.05 : 0.075, e % 2 ? 0.3 : -0.3, ring(3.2), 0.6); }
    if (has('kick') && full) [0, 2].forEach((bt) => { const i0 = Math.round((at + bt * beat) * SR); for (let i = 0; i < SR * 0.22; i++) { const x = i / SR, s = Math.sin(TAU * (48 * x + 9 * (1 - Math.exp(-x * 30)))) * Math.exp(-x * 16) * 0.2, k = (i0 + i) % N; L[k] += s; R[k] += s; } });
    if (has('lead') && top) { // a slow, simple tune made from chord notes
      const pick = () => chord[Math.floor(rnd() * chord.length)] + 24;
      note(pick(), at, beat * 2.2, 0.05, 0.15, swell, 0.1, 0.0012);
      if (rnd() > 0.35) note(pick(), at + beat * 2, beat * (rnd() > 0.5 ? 2.2 : 1.2), 0.045, -0.15, swell, 0.1, 0.0012);
    }
  }
  // an echo that bounces left to right gives the dry notes some room
  const d = Math.round(beat * 0.75 * SR);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) { const j = (i + d) % N, l = L[i] * 0.28, r = R[i] * 0.28; L[j] += r; R[j] += l; }
  // soften the top end, then set the level
  let pl = 0, pr = 0, peak = 0;
  for (let i = 0; i < N; i++) { pl += (L[i] - pl) * 0.45; pr += (R[i] - pr) * 0.45; L[i] = pl; R[i] = pr; peak = Math.max(peak, Math.abs(pl), Math.abs(pr)); }
  const k = peak ? 0.85 / peak : 1;
  for (let i = 0; i < N; i++) { L[i] *= k; R[i] *= k; }
  const out = { L, R };
  cache.set(id, out);
  return out;
}

/** Turn a music file the user picked into the same shape as a built-in track. */
export async function decodeFile(blob) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const buf = await new Ctx(2, SR, SR).decodeAudioData(await blob.arrayBuffer());
  const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  let peak = 0;
  for (let i = 0; i < L.length; i += 7) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const k = peak ? 0.85 / peak : 1, l = new Float32Array(L.length), r = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) { l[i] = L[i] * k; r[i] = R[i] * k; }
  return { L: l, R: r };
}

/** How loud the music sits under the video for a 0 to 1 volume setting. Half way is a soft bed. */
export const bedGain = (vol) => 0.36 * vol * vol + 0.02 * vol;
export const LIFT = 1.9; // how much louder on the cards, when "lift on the cards" is on
export const LEVELS = [[0, 'Off'], [0.5, 'Soft'], [1, 'Normal'], [2, 'Loud']];
export const DEFAULT_MUSIC = { on: false, track: 'morning', vol: 0.5, lift: true };

let player = null;
/** Play a short sample through the speaker. Calling it again, or with nothing, stops it. */
export function preview(track, vol = 0.6, seconds = 12, from = 0) {
  if (player) { try { player.src.stop(); } catch (e) { /* already ended */ } player = null; }
  if (!track) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = (preview.ctx = preview.ctx || new Ctx());
  if (ctx.state === 'suspended') ctx.resume();
  const n = Math.min(track.L.length, Math.round(seconds * SR)), start = Math.min(Math.round(from * SR), Math.max(0, track.L.length - n));
  const buf = ctx.createBuffer(2, n, SR);
  buf.copyToChannel(track.L.subarray(start, start + n), 0); buf.copyToChannel(track.R.subarray(start, start + n), 1);
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buf; g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.setValueAtTime(vol, ctx.currentTime + seconds - 1.5); g.gain.linearRampToValueAtTime(0, ctx.currentTime + seconds);
  src.connect(g); g.connect(ctx.destination); src.start();
  player = { src };
  src.onended = () => { if (player && player.src === src) player = null; if (preview.onend) preview.onend(); };
  return player;
}
