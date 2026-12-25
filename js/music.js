// Background music. The built-in tracks are recordings kept in the audio folder. Each is read and
// decoded the first time it is played or used in a video, then kept in memory. A user can also
// bring a music file of their own.

export const SR = 48000;

/** The built-in tracks: { id, name, mood, file }. The first one is the default. */
export const TRACKS = [
  { id: 'sunny', name: 'Sunny Afternoon Groove', mood: '1:45', file: 'audio/sunny-afternoon-groove.m4a' },
  { id: 'topdown', name: 'Top Down Cruising', mood: '1:00', file: 'audio/top-down-cruising.m4a' },
  { id: 'money', name: 'Money on the Line', mood: '1:26', file: 'audio/money-on-the-line.m4a' },
  { id: 'patio', name: 'Patio After the Round', mood: '2:01', file: 'audio/patio-after-the-round.m4a' },
  { id: 'sunlit', name: 'Sunlit Cruise', mood: '2:54', file: 'audio/sunlit-cruise.m4a' },
  { id: 'dew', name: 'Dew on the Grass', mood: '2:32', file: 'audio/dew-on-the-grass.m4a' },
];

/**
 * Makes a recording fit to go round under a long video: the quiet before the first note and after the last is cut
 * off, and the last second and a half fades away, so the song ends softly and starts again cleanly, with no gap and no click.
 */
export function loopable(t) {
  const n = t.L.length, loud = (i) => Math.abs(t.L[i]) > 0.004 || Math.abs(t.R[i]) > 0.004;
  let a = 0, b = n - 1;
  while (a < n && !loud(a)) a++;
  while (b > a && !loud(b)) b--;
  if (b - a < SR * 5) return t; // next to nothing in it: leave it as it is
  a = Math.max(0, a - Math.round(0.02 * SR)); b = Math.min(n - 1, b + Math.round(0.15 * SR));
  const L = t.L.subarray(a, b + 1), R = t.R.subarray(a, b + 1), m = L.length, // the same sound, not a copy: a song is tens of megabytes
    up = Math.round(0.02 * SR), down = Math.round(1.5 * SR);
  for (let i = 0; i < up; i++) { const k = i / up; L[i] *= k; R[i] *= k; }
  for (let i = 0; i < down; i++) { const k = i / down, j = m - 1 - i; L[j] *= k; R[j] *= k; }
  return { L, R };
}

const cache = new Map(); // id -> a promise of the decoded track. A decoded track is large, so only the last one is kept.
/** A built-in track, decoded: { L, R } at 48 kHz. An id that is no longer in the list gives the default track. */
export function loadTrack(id) {
  const t = TRACKS.find((x) => x.id === id) || TRACKS[0];
  if (!cache.has(t.id)) {
    const job = fetch(t.file).then((res) => { if (!res.ok) throw new Error('The music file could not be read.'); return res.blob(); }).then(decodeFile).then(loopable);
    job.catch(() => cache.delete(t.id)); // a failed read is tried again next time
    cache.clear(); // one at a time: a decoded song is large, and a phone building a 4K video needs the room
    cache.set(t.id, job);
  }
  return cache.get(t.id);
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

/** How loud the music sits under the video for a 0 to 1 volume setting. Half way is a bed you can talk over. */
export const bedGain = (vol) => 0.36 * vol * vol + 0.02 * vol;
export const LIFT = 1.9; // how much louder on the cards, when "lift on the cards" is on
export const LEVELS = [[0, 'Off'], [0.5, 'Soft'], [1, 'Normal'], [2, 'Loud']];
export const DEFAULT_MUSIC = { on: false, track: 'sunny', vol: 0.5, lift: true, duck: true };

/**
 * Ducking the music under voices. Feed it the clip's own sound, one stereo sample at a time, and it gives back
 * how loud the music should be: 1 normally, about a third while someone is talking. The follower rises in a few
 * milliseconds and falls over a third of a second, so the gaps between words do not let the music back in; the
 * music drops quickly and comes back slowly.
 */
export function ducker(rate = 48000) {
  const AT = 0.06, TO = 0.32, up = 1 / (0.005 * rate), hold = 1 / (0.35 * rate), down = 1 / (0.12 * rate), back = 1 / (0.7 * rate);
  let env = 0, duck = 1;
  return (l, r) => {
    const v = Math.abs(l) + Math.abs(r);
    env += (v - env) * (v > env ? up : hold);
    duck += ((env > AT ? TO : 1) - duck) * (env > AT ? down : back);
    return duck;
  };
}

let player = null;
/**
 * Gets the speaker ready. A phone only lets a page make sound from inside a tap, so this is called straight from the tap,
 * before the track is built. It also asks the phone to treat the sample as playback, so the silent switch does not mute it.
 */
export function unlock() {
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
  const ctx = (preview.ctx = preview.ctx || new Ctx());
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not on this browser */ }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(); } catch (e) { /* a silent blip that opens the speaker */ }
}
const settle = () => { try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) { /* not on this browser */ } }; // back to normal, so the camera gets its microphone
/** Play a short sample through the speaker. Calling it again, or with nothing, stops it. */
export function preview(track, vol = 0.6, seconds = 12, from = 0) {
  if (player) { try { player.src.stop(); } catch (e) { /* already ended */ } player = null; }
  if (!track) { settle(); return null; }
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
  src.onended = () => { if (player && player.src === src) { player = null; settle(); } if (preview.onend) preview.onend(); };
  return player;
}
