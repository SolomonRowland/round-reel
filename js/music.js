// Background music. The ten built-in tracks are not recordings: each one is a short recipe (tempo,
// key, chords, drum pattern, bass line) that this file turns into sound on the device. That keeps the
// app free of music files and of licensing questions. A track is a loop of about a minute.
// Every track is built on drums and bass, with chords on top.

export const SR = 48000;

// prog: one chord per bar, as scale steps (0 = home chord). Drum patterns are 16 steps to the bar:
// k kick, s snare, h closed hat, o open hat, c clap, r rim, a shaker. bass: [step, length in steps, note]
// where note is in chord steps (0 root, 2 third, 4 fifth, 7 octave). chords: [style, steps it plays on].
export const TRACKS = [
  { id: 'fairway', name: 'Fairway Groove', mood: 'Laid back hip hop beat', bpm: 84, root: 41, minor: true, seventh: true, swing: 0.3, prog: [0, 5, 3, 4],
    drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, bass: [[0, 3, 0], [6, 2, 0], [10, 2, 4], [13, 2, 7]], chords: ['keys', [0, 10]] },
  { id: 'bounce', name: 'Back Nine Bounce', mood: 'Funky and upbeat', bpm: 102, root: 40, minor: true, seventh: true, swing: 0.12, prog: [0, 0, 3, 4],
    drums: { k: 'x..x......x..x..', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', c: '............x...' }, bass: [[0, 2, 0], [3, 1, 0], [6, 1, 7], [8, 2, 0], [11, 1, 4], [14, 2, 6]], chords: ['stab', [2, 7, 10]] },
  { id: 'clubhouse', name: 'Clubhouse Soul', mood: 'Warm guitar and a slow beat', bpm: 88, root: 43, seventh: true, swing: 0.2, prog: [0, 5, 1, 4],
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', r: '.......x........' }, bass: [[0, 4, 0], [6, 2, 4], [8, 3, 0], [12, 2, 2], [14, 2, 4]], chords: ['strum', [0, 6, 8, 14]] },
  { id: 'driver', name: 'Sunday Driver', mood: 'Smooth dance pulse', bpm: 114, root: 45, minor: true, seventh: true, prog: [0, 3, 5, 4],
    drums: { k: 'x...x...x...x...', c: '....x.......x...', o: '..x...x...x...x.', a: 'x.xxx.xxx.xxx.xx' }, bass: [[2, 2, 0], [6, 2, 0], [10, 2, 7], [14, 2, 0]], chords: ['pad', [0]], pump: 0.75 },
  { id: 'island', name: 'Island Green', mood: 'Easy reggae sway', bpm: 78, root: 45, swing: 0.1, prog: [0, 3, 0, 4],
    drums: { k: '........x.......', r: '........x.......', h: 'x.x.x.x.x.x.x.x.', o: '..............x.' }, bass: [[0, 3, 0], [4, 2, 4], [6, 2, 7], [10, 2, 4], [12, 3, 2]], chords: ['stab', [2, 6, 10, 14]] },
  { id: 'shadows', name: 'Long Shadows', mood: 'Deep bass, slow and heavy', bpm: 72, root: 37, minor: true, prog: [0, 5, 3, 6],
    drums: { k: 'x.........x.....', s: '........x.......', h: 'x.x.x.xxx.x.x.x.', c: '........x.......' }, bass: [[0, 9, 0], [10, 5, 0]], sub: true, chords: ['pad', [0]], pump: 0.4 },
  { id: 'porch', name: 'Front Porch', mood: 'Acoustic guitar with a foot tap beat', bpm: 96, root: 43, swing: 0.15, prog: [0, 3, 5, 4],
    drums: { k: 'x.......x.......', r: '....x.......x...', a: 'x.x.x.x.x.x.x.x.' }, bass: [[0, 4, 0], [8, 3, 4], [12, 4, 0]], chords: ['pick', [0, 2, 4, 6, 8, 10, 12, 14]] },
  { id: 'tailwind', name: 'Tailwind', mood: 'Driving and bright', bpm: 118, root: 43, prog: [0, 4, 5, 3],
    drums: { k: 'x.....x.x.....x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', o: '..............x.' }, bass: [[0, 2, 0], [2, 2, 0], [4, 2, 0], [6, 2, 0], [8, 2, 0], [10, 2, 0], [12, 2, 0], [14, 2, 4]], chords: ['stab', [0, 3, 6, 11]] },
  { id: 'golden', name: 'Golden Hour', mood: 'Retro synth cruise', bpm: 98, root: 38, minor: true, prog: [0, 5, 2, 6],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' }, bass: [[0, 1, 0], [2, 1, 0], [4, 1, 7], [6, 1, 0], [8, 1, 0], [10, 1, 0], [12, 1, 7], [14, 1, 0]], chords: ['pad', [0]], pump: 0.55 },
  { id: 'turn', name: 'The Turn', mood: 'Head nod drums and bass', bpm: 90, root: 39, minor: true, seventh: true, swing: 0.28, prog: [0, 3, 0, 4],
    drums: { k: 'x..x....x.x.....', s: '....x..x....x...', h: 'x.x.x.x.x.x.x.x.', o: '......x.........' }, bass: [[0, 2, 0], [3, 2, 0], [8, 1, 7], [10, 3, 2], [14, 2, 4]], chords: ['keys', [0, 7]] },
];

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const TAU = Math.PI * 2;

const cache = new Map(); // tracks are large, so only the last two are kept

/** Build a track. Returns { L, R } at 48 kHz that loops cleanly. */
export function renderTrack(id) {
  if (cache.has(id)) return cache.get(id);
  const t = TRACKS.find((x) => x.id === id) || TRACKS[0];
  const scale = t.minor ? MINOR : MAJOR, tone = (step) => t.root + 12 * Math.floor(step / 7) + scale[((step % 7) + 7) % 7];
  const beat = 60 / t.bpm, step = beat / 4, bar = beat * 4, reps = Math.max(4, Math.round(60 / (bar * t.prog.length))), bars = t.prog.length * reps;
  const N = Math.round(bars * bar * SR);
  const mk = () => [new Float32Array(N), new Float32Array(N)];
  const drums = mk(), low = mk(), mid = mk(); // three groups, so the chords can duck under the kick
  let seed = [...t.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const put = (bus, i, s, pan = 0) => { const k = ((i % N) + N) % N; bus[0][k] += s * (1 - pan); bus[1][k] += s * (1 + pan); };
  const when = (b, st) => b * bar + st * step + (st % 2 ? (t.swing || 0) * step : 0);
  const kicks = [];

  /* ---- drums ---- */
  const kick = (at, amp) => { kicks.push(at); const i0 = Math.round(at * SR); for (let i = 0; i < SR * 0.3; i++) { const x = i / SR; put(drums, i0 + i, Math.sin(TAU * (46 * x + 2.6 * (1 - Math.exp(-x * 38)))) * Math.exp(-x * 11) * Math.min(1, x / 0.002) * amp); } };
  /** A burst of noise. `bright` 0 to 1 moves it from a dull thud to a hiss; `tone` adds a drum body. */
  const noise = (at, len, amp, bright, decay, pan = 0, body = 0) => {
    const i0 = Math.round(at * SR), a = 0.04 + bright * 0.5; let lp = 0, lp2 = 0;
    for (let i = 0; i < SR * len; i++) {
      const x = i / SR, w = rnd() * 2 - 1; lp += (w - lp) * a; lp2 += (lp - lp2) * 0.5;
      const hiss = bright > 0.6 ? w - lp : lp2 - (bright > 0.3 ? 0 : 0);
      put(drums, i0 + i, (hiss * Math.exp(-x * decay) + (body ? Math.sin(TAU * body * x) * Math.exp(-x * 22) * 0.7 : 0)) * amp * Math.min(1, x / 0.001), pan);
    }
  };
  const HIT = {
    k: (at, v) => kick(at, 0.95 * v),
    s: (at, v) => noise(at, 0.22, 0.55 * v, 0.45, 20, 0, 185),
    c: (at, v) => { for (const d of [0, 0.011, 0.023]) noise(at + d, 0.14, 0.2 * v, 0.5, 30, 0.1); },
    r: (at, v) => noise(at, 0.06, 0.3 * v, 0.35, 70, -0.2, 420),
    h: (at, v) => noise(at, 0.05, 0.19 * v, 0.9, 90, 0.25),
    o: (at, v) => noise(at, 0.22, 0.16 * v, 0.9, 16, 0.25),
    a: (at, v) => noise(at, 0.07, 0.13 * v, 0.75, 45, -0.3),
  };

  /* ---- pitched voices ---- */
  /** A bass note: a round low tone with a little grit so it is heard on small speakers. */
  const bassNote = (midi, at, len, amp) => {
    const f = hz(midi), i0 = Math.round(at * SR), n = Math.round((len + 0.08) * SR), w = (TAU * f) / SR; let lp = 0;
    for (let i = 0; i < n; i++) {
      const x = i / SR, env = Math.min(1, x / 0.006) * (x > len ? Math.max(0, 1 - (x - len) / 0.08) : 1) * (t.sub ? Math.exp(-x * 0.6) : 0.55 + 0.45 * Math.exp(-x * 5));
      const ph = w * i, saw = ((ph / TAU) % 1) * 2 - 1; lp += (saw - lp) * (t.sub ? 0.02 : 0.07);
      put(low, i0 + i, Math.tanh((Math.sin(ph) * 0.9 + lp * (t.sub ? 0.25 : 0.6)) * 1.6) * env * amp);
    }
  };
  /** A synth note: two slightly detuned saw waves through a filter that closes as the note goes on. */
  const synth = (midi, at, len, amp, pan, open, attack, release) => {
    const f = hz(midi), i0 = Math.round(at * SR), n = Math.round((len + release) * SR), d1 = f * 1.004 / SR, d2 = f * 0.996 / SR; let p1 = rnd(), p2 = rnd(), y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) {
      const x = i / SR, env = Math.min(1, x / attack) * (x > len ? Math.max(0, 1 - (x - len) / release) : 1);
      p1 += d1; p2 += d2; if (p1 >= 1) p1 -= 1; if (p2 >= 1) p2 -= 1;
      const a = Math.min(0.9, (open * (0.35 + 0.65 * Math.exp(-x * 3)) * TAU) / SR); y1 += (p1 + p2 - 1 - y1) * a; y2 += (y1 - y2) * a;
      put(mid, i0 + i, y2 * env * amp, pan);
    }
  };
  /** An electric piano note: soft and round, with a slow wobble. */
  const keys = (midi, at, len, amp, pan) => {
    const f = hz(midi), i0 = Math.round(at * SR), n = Math.round((len + 0.25) * SR), w = (TAU * f) / SR;
    for (let i = 0; i < n; i++) {
      const x = i / SR, env = Math.min(1, x / 0.012) * (x > len ? Math.max(0, 1 - (x - len) / 0.25) : 1) * (0.45 + 0.55 * Math.exp(-x * 1.6));
      put(mid, i0 + i, Math.sin(w * i + 0.9 * Math.exp(-x * 5) * Math.sin(w * i)) * env * amp * (1 + 0.12 * Math.sin(TAU * 4.5 * x)), pan * Math.sin(TAU * 0.8 * x + pan));
    }
  };
  /** A plucked guitar string. */
  const pluck = (midi, at, amp, pan, damp = 0.996) => {
    const size = Math.round(SR / hz(midi)), line = new Float32Array(size), i0 = Math.round(at * SR); let lp = 0;
    for (let i = 0; i < size; i++) { lp += ((rnd() * 2 - 1) - lp) * 0.35; line[i] = lp; }
    for (let i = 0, p = 0; i < SR * 1.6; i++) { const q = (p + 1) % size, v = line[p]; line[p] = (v + line[q]) * 0.5 * damp; p = q; put(mid, i0 + i, v * amp * 2.2, pan); }
  };

  for (let b = 0; b < bars; b++) {
    const rep = Math.floor(b / t.prog.length), deg = t.prog[b % t.prog.length], last = b % t.prog.length === t.prog.length - 1;
    const chord = [0, 2, 4].concat(t.seventh ? [6] : []).map((s) => tone(deg + s));
    // the arrangement builds and thins so the loop does not feel like four bars on repeat
    const beatOn = rep >= 1 && rep < reps - 1 || reps < 6 && rep > 0, full = rep >= 2 || reps < 6, light = rep === 0;
    for (const [name, pat] of Object.entries(t.drums)) for (let st = 0; st < 16; st++) {
      if (pat[st] !== 'x') continue;
      const timeKeeper = 'hoa'.includes(name);
      if (light && !timeKeeper) continue; // the intro is chords and hats only
      if (!beatOn && !light && name === 'c') continue;
      HIT[name](when(b, st), (timeKeeper ? (st % 4 === 0 ? 1 : st % 2 ? 0.55 : 0.8) : 1) * (0.92 + rnd() * 0.16));
    }
    if (full && last && rep % 2 === 1) { HIT.s(when(b, 13), 0.5); HIT.s(when(b, 15), 0.7); } // a small fill into the next phrase
    if (!light) for (const [st, len, n] of t.bass) bassNote(tone(deg + n) - (tone(deg + n) > t.root + 9 ? 12 : 0), when(b, st), len * step * 0.92, 0.42);
    const [style, hits] = t.chords;
    for (const st of hits) {
      const at = when(b, st);
      if (style === 'pad') chord.forEach((m, i) => synth(m + 12, at, bar * 0.98, 0.1, (i - 1.5) * 0.3, 1400, 0.08, 0.2));
      if (style === 'stab') chord.forEach((m, i) => synth(m + 12, at, step * 1.1, 0.16, (i - 1.5) * 0.3, 2600, 0.004, 0.06));
      if (style === 'keys') chord.forEach((m, i) => keys(m + 12, at + i * 0.014, step * 7, 0.11, (i - 1.5) * 0.3));
      if (style === 'strum') { const up = hits.indexOf(st) % 2; (up ? [...chord].reverse() : chord).forEach((m, i) => pluck(m + 12, at + i * 0.018, up ? 0.05 : 0.075, (i - 1.5) * 0.25)); }
      if (style === 'pick') { const i = [0, 2, 1, 2, 0, 1, 2, 1][hits.indexOf(st) % 8] % chord.length; pluck(chord[i] + 12, at, st % 4 ? 0.075 : 0.1, i % 2 ? 0.3 : -0.3); if (st === 0) pluck(chord[0], at, 0.09, 0); }
    }
  }
  // a short echo on the chords gives them some room; drums and bass stay dry and tight
  const d = Math.round(step * 3 * SR);
  for (let i = 0; i < N; i++) { const j = (i + d) % N, l = mid[0][i] * 0.22, r = mid[1][i] * 0.22; mid[0][j] += r; mid[1][j] += l; }
  // chords dip under each kick, which is what makes the beat feel like it is pushing the track
  if (t.pump) for (const at of kicks) { const i0 = Math.round(at * SR), n = Math.round(beat * 0.9 * SR); for (let i = 0; i < n; i++) { const k = (i0 + i) % N, g = 1 - t.pump * (1 - i / n) ** 2; mid[0][k] *= g; mid[1][k] *= g; } }
  const L = new Float32Array(N), R = new Float32Array(N); let peak = 0;
  for (let i = 0; i < N; i++) {
    L[i] = Math.tanh((drums[0][i] + low[0][i] + mid[0][i]) * 1.1); R[i] = Math.tanh((drums[1][i] + low[1][i] + mid[1][i]) * 1.1);
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const k = peak ? 0.85 / peak : 1;
  for (let i = 0; i < N; i++) { L[i] *= k; R[i] *= k; }
  const out = { L, R };
  if (cache.size >= 2) cache.delete(cache.keys().next().value);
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
export const DEFAULT_MUSIC = { on: false, track: 'fairway', vol: 0.5, lift: true };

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
