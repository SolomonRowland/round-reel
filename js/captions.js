// Captions: the words spoken in a clip, shown on the video. The speech is turned into text on the
// phone itself by a small speech model (Whisper tiny, English), so no sound is ever sent anywhere.
// The model's files are part of the app (vendor/speech, about 41 MB). They are fetched the first
// time captions are written, and the browser keeps them after that.
const MODEL = 'onnx-community/whisper-tiny.en';
const RATE = 16000;
// The library that runs the model, at a fixed version. It comes from the jsDelivr network, the same place it fetches its own engine files from.
const ENGINE = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

/** A clip's sound as one channel at the rate the speech model wants. Null when the clip has no sound. */
/**
 * The sound of a clip between `a` and `b` seconds, as one channel at the speech model's rate.
 * It is read from the file a little at a time, so a long clip is never loaded into memory whole: only the sound between
 * `a` and `b` is decoded, and it is mixed down and thinned out as it arrives.
 */
export async function speechOf(blob, a, b) {
  try {
    const { Input, BlobSource, ALL_FORMATS, AudioSampleSink } = await import('../vendor/mediabunny.min.mjs');
    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    try {
      const at = await input.getPrimaryAudioTrack();
      if (!at || !(await at.canDecode())) throw new Error('no sound that can be read');
      const first = await at.getFirstTimestamp(), want = Math.max(0, Math.ceil((b - a) * RATE)), out = new Float32Array(want);
      let filled = 0;
      for await (const smp of new AudioSampleSink(at).samples(first + a, first + b)) {
        const n = smp.numberOfFrames, ch = smp.numberOfChannels, sr = smp.sampleRate, t0 = smp.timestamp - first - a;
        if (!n) { smp.close(); continue; }
        const mono = new Float32Array(n), tmp = ch > 1 ? new Float32Array(n) : null;
        smp.copyTo(mono, { planeIndex: 0, format: 'f32-planar' });
        for (let c = 1; c < ch; c++) { smp.copyTo(tmp, { planeIndex: c, format: 'f32-planar' }); for (let i = 0; i < n; i++) mono[i] += tmp[i]; }
        smp.close();
        // each output sample is the average of the input samples that fall in it, which is plenty for speech
        const step = sr / RATE, o0 = Math.max(0, Math.round(t0 * RATE)), m = Math.floor(n / step);
        for (let i = 0; i < m && o0 + i < want; i++) { const s0 = Math.floor(i * step), e0 = Math.max(s0 + 1, Math.floor((i + 1) * step)); let v = 0; for (let k = s0; k < e0; k++) v += mono[k]; out[o0 + i] = v / ((e0 - s0) * ch); }
        filled = Math.max(filled, Math.min(want, o0 + m));
      }
      if (filled < RATE * 0.3) return null;
      return filled < want ? out.subarray(0, filled) : out;
    } finally { input.dispose(); }
  } catch (e) {
    // A file this reader cannot open is decoded the old way, whole, but only when it is small enough for that to be safe.
    if (!blob || blob.size > 40 * 1024 * 1024) return null;
    return speechWhole(blob, a, b);
  }
}
async function speechWhole(blob, a, b) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  let buf;
  try { buf = await new Ctx(1, RATE, RATE).decodeAudioData(await blob.arrayBuffer()); } catch (e) { return null; }
  const from = Math.max(0, Math.floor(a * buf.sampleRate)), to = Math.min(buf.length, Math.ceil(b * buf.sampleRate));
  if (to - from < buf.sampleRate * 0.3) return null;
  // mix to one channel, then resample by simple averaging, which is plenty for speech
  const mono = new Float32Array(to - from);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = from; i < to; i++) mono[i - from] += d[i] / buf.numberOfChannels; }
  const step = buf.sampleRate / RATE, out = new Float32Array(Math.floor(mono.length / step));
  for (let i = 0; i < out.length; i++) { const s = Math.floor(i * step), e = Math.max(s + 1, Math.floor((i + 1) * step)); let v = 0; for (let j = s; j < e; j++) v += mono[j]; out[i] = v / (e - s); }
  return out;
}
/** True when there is almost nothing to hear, so the speech model is not asked to invent words for silence. */
export function quiet(pcm) {
  let sum = 0; for (let i = 0; i < pcm.length; i += 4) sum += pcm[i] * pcm[i];
  return Math.sqrt(sum / (pcm.length / 4)) < 0.004;
}

let pipe = null, loading = null, inPage = false; // inPage: the model runs in the page itself, so the screen waits while it listens
const WAY = 'round-reel-speech';
/** How the model is run on this phone: '' in a helper thread, 'main' in the page itself. */
export const speechWay = () => { try { return localStorage.getItem(WAY) || ''; } catch (e) { return ''; } };
/** The model did not start. The other way of running it is noted, and is used the next time the app is opened. */
export function speechStalled() { try { localStorage.setItem(WAY, speechWay() === 'main' ? '' : 'main'); } catch (e) { /* no storage: nothing to note */ } }
/** Loads the speech model. `say(fraction)` reports the download, from 0 to 1. */
export function loadSpeech(say) {
  if (pipe) return Promise.resolve(pipe);
  if (!loading) loading = (async () => {
    const T = await import(ENGINE);
    // The model runs in a helper thread where the phone allows it, so the app stays responsive while it listens.
    // RR_SPEECH_MAIN is a switch for testing the old way.
    // Some phones never start the helper thread. When that has happened once (see speechStalled), the model runs the plain way
    // from then on: in the page itself, on one thread, which is slower but asks the least of the phone.
    const plain = window.RR_SPEECH_MAIN || speechWay() === 'main'; inPage = !!plain;
    try { const w = T.env.backends && T.env.backends.onnx && T.env.backends.onnx.wasm; if (w) { if (plain) { w.proxy = false; w.numThreads = 1; } else w.proxy = true; } } catch (e) { /* not offered by this engine: it runs where it always did */ }
    // the model's files ship with the app, in vendor/speech, so nothing is fetched from a model site
    T.env.allowRemoteModels = false; T.env.allowLocalModels = true; T.env.localModelPath = new URL('../vendor/speech/', import.meta.url).pathname; // a path, not a full address: the library only looks for local files along a path
    const sizes = {};
    // The parts are loaded one by one, since the library's one-line loader asks a model site which files exist.
    const opts = { progress_callback: (p) => { if (p && p.file && p.total) { sizes[p.file] = [p.loaded || 0, p.total]; const v = Object.values(sizes); if (say) say(v.reduce((x, y) => x + y[0], 0) / v.reduce((x, y) => x + y[1], 0)); } } };
    const [tokenizer, processor, model] = await Promise.all([
      T.AutoTokenizer.from_pretrained(MODEL, opts), T.AutoProcessor.from_pretrained(MODEL, opts),
      T.AutoModelForSpeechSeq2Seq.from_pretrained(MODEL, { ...opts, dtype: 'q8' }),
    ]);
    pipe = new T.AutomaticSpeechRecognitionPipeline({ task: 'automatic-speech-recognition', model, tokenizer, processor });
    return pipe;
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

// a label the speech model sometimes puts in front of what was said, such as "Dictated:" or "Speaker 1:". Only the words are kept.
const LABEL = /^\s*(dictated|dictation|transcribed|transcript|transcription|caption|captions|subtitles?|speaker(\s*\d+)?|narrator|voice ?over)\s*(by\b[^:]*)?:\s*/i;
export const unlabel = (t) => String(t || '').replace(LABEL, '');
const LABEL_WORD = /^(dictated|dictation|transcribed|transcript|transcription|captions?|subtitles?|speaker|narrator|voice ?over|voiceover)$/i;
/**
 * Which of `tokens` are words that were said. The speech model sometimes writes a label such as "Transcribed:" or
 * "Transcribed by someone:" in front of a stretch of speech, and with long clips heard in pieces that can land in the
 * middle of a caption line. Returns a true or false for each token: false for the label.
 */
export function saidWords(tokens) {
  const keep = tokens.map(() => true);
  for (let i = 0; i < tokens.length; i++) {
    const t = String(tokens[i] || '').replace(/^[\s\[("']+/, '');
    if (!LABEL_WORD.test(t.replace(/:$/, ''))) continue;
    if (/:$/.test(t)) { keep[i] = false; continue; }
    for (let j = i + 1; j < Math.min(tokens.length, i + 7); j++) { // "Transcribed by Jane Doe:", "Speaker 1:"
      const n = String(tokens[j] || '');
      if (j === i + 1 && !/^(by\b|\d+:?$|:$)/i.test(n)) break;
      if (/:$/.test(n)) { for (let q = i; q <= j; q++) keep[q] = false; i = j; break; }
    }
  }
  return keep;
}
/** One caption line with any such label taken out, wherever it sits, keeping each word's time in step. */
export function scrubLine(line) {
  const words = String(line.t || '').split(/\s+/).filter(Boolean), keep = saidWords(words);
  if (keep.every(Boolean)) return line;
  const timed = Array.isArray(line.w) && line.w.length === words.length, out = { ...line, t: words.filter((_, i) => keep[i]).join(' ') };
  if (timed) out.w = line.w.filter((_, i) => keep[i]);
  return out;
}
/** A clip's caption lines with labels taken out. Lines that were nothing but a label go. */
export const scrubCaptions = (cap) => (Array.isArray(cap) ? cap.map(scrubLine).filter((l) => l.t) : cap);
// things the speech model writes when it hears no words: sounds in brackets, and stock phrases from its training
const NOISE = /^\s*([\[(].*[\])]|\*.*\*|you|thank you\.?|thanks for watching[.!]?|\.+|bye\.?)\s*$/i;
const SUNG = /[\u266A\u266B\u266C\u2669]/; // the speech model marks words it takes to be sung with music notes

/**
 * Leaves out words that were not said to the camera. A song playing nearby reaches the microphone too, and its
 * lyrics would be written down as if someone had said them. The people talking are close to the phone and loud;
 * the song is in the background and quiet. So each caption's loudness is measured, and one that is far quieter
 * than the loudest talking in the clip is dropped. `chunks` are { a, b, t } in seconds from the start of `pcm`.
 */
export function spokenOnly(chunks, pcm, rate = RATE) {
  const win = Math.max(1, Math.round(rate * 0.05));
  const level = (a, b) => { // how loud the louder moments between a and b are, so pauses between words do not count against it
    const from = Math.max(0, Math.floor(a * rate)), to = Math.min(pcm.length, Math.ceil(b * rate)), v = [];
    for (let i = from; i + win <= to; i += win) { let s = 0; for (let j = i; j < i + win; j++) s += pcm[j] * pcm[j]; v.push(Math.sqrt(s / win)); }
    if (!v.length) return 0;
    v.sort((x, y) => x - y); return v[Math.min(v.length - 1, Math.floor(v.length * 0.8))];
  };
  const kept = chunks.filter((c) => !SUNG.test(c.t || '')), lv = kept.map((c) => level(c.a, c.b)), top = Math.max(0, ...lv);
  return kept.filter((c, i) => lv[i] >= top * 0.25); // a quarter as loud is twelve decibels down
}
/** Long sentences are cut into pieces that fit on two lines, each given its share of the time. */
export function fitCaptions(chunks, max = 64) {
  const out = [];
  for (const c of chunks) {
    const text = scrubLine({ t: unlabel(String(c.t || '').replace(/\s+/g, ' ').trim()) }).t;
    if (!text || NOISE.test(text) || !(c.b > c.a)) continue;
    const words = text.split(' '), parts = []; let cur = '';
    for (const w of words) { if (cur && (cur + ' ' + w).length > max) { parts.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
    if (cur) parts.push(cur);
    const total = parts.reduce((n, p) => n + p.length, 0); let at = c.a;
    for (const p of parts) { const d = (c.b - c.a) * (p.length / total); out.push({ a: Math.round(at * 100) / 100, b: Math.round((at + d) * 100) / 100, t: p }); at += d; }
  }
  return out;
}
/**
 * Words with their own times become caption lines. A line ends at the end of a sentence, at a pause, or when it is
 * long enough, and remembers when each of its words starts (`w`), so the video can show each word as it is said.
 * `words` are { a, b, t } in seconds.
 */
export function linesFromWords(words, max = 64) {
  const out = []; let cur = null;
  const shut = () => { if (cur) { out.push({ a: cur.a, b: Math.max(cur.b, cur.a + 0.2), t: cur.t.join(' '), w: cur.w }); cur = null; } };
  const said = saidWords(words.map((x) => String(x.t || '').trim()));
  words = words.filter((_, i) => said[i]); // a label anywhere in the speech, not only in front of it
  for (const x of words) {
    const t = String(x.t || '').trim(); if (!t || !(x.b >= x.a)) continue;
    if (!cur && LABEL.test(t + ' ') && /:$/.test(t)) continue; // a label in front of the words, not something that was said
    if (cur && (x.a - cur.b > 0.7 || (cur.t.join(' ') + ' ' + t).length > max)) shut();
    if (!cur) cur = { a: x.a, b: x.b, t: [], w: [] };
    cur.t.push(t); cur.w.push(Math.round(x.a * 100) / 100); cur.b = Math.max(cur.b, x.b);
    if (/[.!?]["')\]]?$/.test(t)) shut();
  }
  shut();
  return out;
}
/** Where to cut `pcm` near `at` samples: the quietest tenth of a second within two seconds either side, so no word is cut in half. */
export function quietCut(pcm, at, rate = RATE) {
  const win = Math.round(rate * 0.1), from = Math.max(win, at - rate * 2), to = Math.min(pcm.length - win, at + rate * 2); let best = at, low = Infinity;
  for (let i = from; i + win <= to; i += win >> 1) { let s = 0; for (let j = i; j < i + win; j += 4) s += pcm[j] * pcm[j]; if (s < low) { low = s; best = i + (win >> 1); } }
  return Math.max(1, Math.min(pcm.length - 1, Math.round(best)));
}
/**
 * The words in `pcm`, as captions timed from `offset` seconds into the clip. Where the model runs in the page itself, the
 * screen cannot move while it listens, so the sound is given to it a short piece at a time with a breath between pieces.
 */
export async function hear(pcm, offset = 0) {
  await loadSpeech();
  const PIECE = 12; // seconds
  if (!inPage || pcm.length <= RATE * (PIECE + 4)) return hearPiece(pcm, offset);
  const out = [];
  for (let a = 0; a < pcm.length;) {
    const b = pcm.length - a <= RATE * (PIECE + 4) ? pcm.length : quietCut(pcm, a + RATE * PIECE), part = pcm.subarray(a, b);
    if (!quiet(part)) out.push(...(await hearPiece(part, offset + a / RATE)));
    await new Promise((ok) => setTimeout(ok, 60)); // the page draws, and a tap gets through
    a = b;
  }
  return out;
}
async function hearPiece(pcm, offset) {
  const p = await loadSpeech();
  const len = pcm.length / RATE, r2 = (n) => Math.round(n * 100) / 100;
  // First with a time for every word. If this phone or this copy of the model cannot give those, sentences with one
  // time each are used instead, and the words inside them are spaced by their length.
  try {
    const res = await p(pcm, { return_timestamps: 'word', chunk_length_s: 30, stride_length_s: 5 });
    const words = (res.chunks || []).map((c) => ({ a: c.timestamp[0] || 0, b: c.timestamp[1] == null ? len : c.timestamp[1], t: c.text }));
    if (words.length) {
      const lines = spokenOnly(linesFromWords(words).filter((c) => !NOISE.test(c.t.trim())), pcm);
      return lines.map((c) => ({ a: r2(c.a + offset), b: r2(c.b + offset), t: c.t, w: c.w.map((x) => r2(x + offset)) }));
    }
    if (!String(res.text || '').trim()) return [];
  } catch (e) { /* no word times here: fall through to sentences */ }
  const res = await p(pcm, { return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 });
  const heard = spokenOnly((res.chunks || []).map((c) => ({ a: c.timestamp[0] || 0, b: c.timestamp[1] == null ? len : c.timestamp[1], t: c.text })).filter((c) => !NOISE.test(String(c.t || '').trim())), pcm);
  const chunks = heard.map((c) => ({ a: c.a + offset, b: c.b + offset, t: c.t }));
  return fitCaptions(chunks.length || !res.text || (res.chunks || []).length ? chunks : [{ a: offset, b: offset + len, t: res.text }]);
}

/** The whole caption line that covers `time` seconds into a clip, or ''. This is what is typed and edited. */
export const captionLine = (clip, time) => { const c = clip && clip.cap && clip.cap.find((x) => time >= x.a && time < x.b + 0.25); return c ? c.t : ''; };
/**
 * The few words being said at `time`: what goes on the video. The words of a caption line are gathered into short
 * runs of at most `maxWords` words. With a time for every word (`w`), each run comes on as its first word is said.
 * Without, the words are given their share of the line's time by length. Only the run for this moment is returned, so the screen never fills with a paragraph.
 */
export function captionAt(clip, time, maxWords = 4, maxChars = 26) {
  const c0 = clip && clip.cap && clip.cap.find((x) => time >= x.a && time < x.b + 0.25), c = c0 && scrubLine(c0);
  if (!c || !c.t) return '';
  const words = c.t.split(/\s+/).filter(Boolean);
  const timed = Array.isArray(c.w) && c.w.length === words.length; // each word has its own time, unless the line was retyped with more or fewer words
  if (words.length <= maxWords && words.join(' ').length <= maxChars) return timed && time < c.w[0] - 0.15 ? '' : words.join(' ');
  const runs = []; let cur = [];
  for (const w of words) { if (cur.length && (cur.length >= maxWords || (cur.join(' ') + ' ' + w).length > maxChars)) { runs.push(cur); cur = []; } cur.push(w); }
  if (cur.length) runs.push(cur);
  if (runs.length > 1 && runs[runs.length - 1].length === 1 && runs[runs.length - 2].length < maxWords + 1 && (runs[runs.length - 2].join(' ') + ' ' + runs[runs.length - 1][0]).length <= maxChars + 6) runs[runs.length - 2].push(runs.pop()[0]); // no word left on its own at the end
  if (timed) { // the run whose first word has been reached: each run comes on as its first word is said
    let k = 0, shown = '';
    for (const r of runs) { if (time >= c.w[k] - 0.15) shown = r.join(' '); k += r.length; }
    return shown;
  }
  const weight = (r) => r.reduce((n, w) => n + w.length + 1, 0), total = runs.reduce((n, r) => n + weight(r), 0), span = c.b - c.a;
  let at = c.a;
  for (const r of runs) { const end = at + span * (weight(r) / total); if (time < end) return r.join(' '); at = end; }
  return runs[runs.length - 1].join(' ');
}
/** One caption per line of typed text. Timings are kept when the number of lines is unchanged, otherwise the lines share the clip evenly. */
export function retime(clip, text) {
  const lines = text.split('\n').map((s) => s.trim()).filter(Boolean), old = clip.cap || [];
  if (!lines.length) return [];
  if (lines.length === old.length) return lines.map((t, i) => ({ ...old[i], t }));
  const a = clip.a, d = (clip.b - clip.a) / lines.length;
  return lines.map((t, i) => ({ a: Math.round((a + i * d) * 100) / 100, b: Math.round((a + (i + 1) * d) * 100) / 100, t }));
}
