// Builds the finished video on the device: opening card, every clip with the scoreboard drawn on,
// the end of hole card after each hole, then the final card. Nothing is uploaded.

import {
  Input, BlobSource, ALL_FORMATS, VideoSampleSink, AudioSampleSink, Output, Mp4OutputFormat, WebMOutputFormat,
  BufferTarget, StreamTarget, CanvasSource, AudioSampleSource, AudioSample, QUALITY_HIGH, QUALITY_MEDIUM, getFirstEncodableVideoCodec, canEncodeAudio,
} from '../vendor/mediabunny.min.mjs';
import { alone, holeNo, timeline, partKey, boardModel, fullModel, introModel, finalModel, finalCardModel, meetModel, holeCardModel, statsModel, infoModel, LOWER_SECONDS, COUNT_SECONDS, formatName, zoomAt, RECAP_GROW_SECONDS, INTRO_SECONDS, WINNER_SECONDS, MEET_SECONDS, POP_SECONDS, SET_SECONDS, STATUS_SECONDS, FADE_SECONDS } from './engine.js';
import { drawSetTag, drawBoard, drawFull, drawCard, setCardLogo, drawMeet, drawMeetBack, drawHoleCard, drawPop, drawStatus, drawStats, drawInfo, drawLower, drawCount, drawMark, drawReplayTag, drawPlain, drawCover, boardRect, loadFonts, drawTrace, traceMap, drawCaption } from './graphics.js';
import { shapeOf } from './tracer.js';
import { watchCamera, steadyPlan, steadyAt, STEADY_ZOOM } from './steady.js';
import { ducker, cleaner } from './music.js';
import { captionAt } from './captions.js';

const CARD_CAPTION = 0.7; // on the opening and winner cards the players sit along the bottom, so captions ride above them

/** Read a clip's real size, length and frame rate. */
export async function measure(blob) {
  const out = { ok: false, dur: 0, w: 0, h: 0, fps: 0 };
  try {
    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    const vt = await input.getPrimaryVideoTrack();
    if (!vt) { // a voice recording: sound and no picture
      const at = await input.getPrimaryAudioTrack();
      if (!at) throw new Error('No video in this file');
      out.audio = true; out.dur = (await input.computeDuration()) - (await at.getFirstTimestamp());
      out.ok = await at.canDecode(); if (!out.ok) out.error = 'This browser cannot play back this recording\'s format';
      input.dispose(); return out;
    }
    out.w = vt.displayWidth; out.h = vt.displayHeight;
    out.dur = (await input.computeDuration()) - (await vt.getFirstTimestamp());
    // the frame rate is taken from the first few seconds: reading every frame of a long clip to work it out is slow and is not needed
    try { out.fps = Math.round((await vt.computePacketStats(150)).averagePacketRate); } catch (e) { /* unknown */ }
    out.ok = await vt.canDecode();
    if (!out.ok) out.error = 'This browser cannot play back this clip\'s format';
    input.dispose();
  } catch (e) { out.error = String(e.message || e); }
  return out;
}

/** Sound from every clip is turned into 48 kHz stereo so clips with different audio can be joined. */
function to48k(s) {
  const n = s.numberOfFrames, ch = s.numberOfChannels;
  if (!n) return null;
  const L = new Float32Array(n), R = new Float32Array(n);
  s.copyTo(L, { planeIndex: 0, format: 'f32-planar' });
  if (ch > 1) s.copyTo(R, { planeIndex: 1, format: 'f32-planar' }); else R.set(L);
  const m = Math.max(1, Math.round((n * 48000) / s.sampleRate)), out = new Float32Array(m * 2), k = n / m;
  for (let i = 0; i < m; i++) {
    const x = i * k, a = Math.floor(x), b = Math.min(n - 1, a + 1), f = x - a;
    out[2 * i] = L[a] + (L[b] - L[a]) * f; out[2 * i + 1] = R[a] + (R[b] - R[a]) * f;
  }
  return out;
}

/** A voiceover, whole, as one channel at 48 kHz, cleaned up the way the clips are. Null when it cannot be read. */
async function voicePcm(blob) {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const at = await input.getPrimaryAudioTrack();
    if (!at || !(await at.canDecode())) return null;
    const parts = [], clean = cleaner(); let n = 0;
    for await (const s of new AudioSampleSink(at).samples()) { const o = to48k(s); s.close(); if (!o) continue; clean(o); const m = new Float32Array(o.length / 2); for (let i = 0; i < m.length; i++) m[i] = (o[2 * i] + o[2 * i + 1]) / 2; parts.push(m); n += m.length; }
    const out = new Float32Array(n); let p = 0; for (const m of parts) { out.set(m, p); p += m.length; }
    return n > 4800 ? out : null;
  } catch (e) { return null; } finally { input.dispose(); }
}

export const SIZES = { 2160: '4K, largest and slowest', 1080: 'Full HD 1080p', 720: 'HD 720p, faster and smaller' };

/**
 * @param r the round
 * @param look the video look
 * @param opts { size: 1080 | 720, getClip(id) -> Promise<Blob>, photos, onProgress(fraction, label) }
 */
export async function exportRound(r, look, opts) {
  setCardLogo(opts.logo || null);
  const short = opts.size === 720 ? 720 : opts.size === 2160 ? 2160 : 1080, long = Math.round((short * 16) / 9);
  const W = look.shape === 'tall' ? short : long, H = look.shape === 'tall' ? long : short;
  const say = opts.onProgress || (() => {});
  const items = opts.items || timeline(r, look), total = items.reduce((a, x) => a + x.len, 0) || 1;
  if (!items.some((x) => x.k === 'clip')) throw new Error('There are no clips to export yet.');
  await loadFonts([look.font]);

  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false }); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; // clips are scaled to the video's size with the better filter
  const back = document.createElement('canvas'); back.width = W; back.height = H;
  const bctx = back.getContext('2d'); bctx.imageSmoothingEnabled = true; bctx.imageSmoothingQuality = 'high'; bctx.fillStyle = '#0E1512'; bctx.fillRect(0, 0, W, H);

  let vcodec = await getFirstEncodableVideoCodec(['avc', 'hevc'], { width: W, height: H }), mp4 = true;
  if (!vcodec) { vcodec = await getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], { width: W, height: H }); mp4 = false; }
  if (!vcodec) throw new Error('This browser cannot make a video at ' + W + ' \u00d7 ' + H + '. Try the smaller size.');
  let acodec = mp4 ? 'aac' : 'opus', note = '';
  if (!(await canEncodeAudio(acodec))) {
    if (mp4) {
      try { const m = await import('../vendor/mediabunny-aac-encoder.min.mjs'); m.registerAacEncoder(); if (!(await canEncodeAudio('aac'))) acodec = null; } catch (e) { acodec = null; }
    } else acodec = null;
  }
  if (!acodec) note = 'This browser could not add sound.';

  // The finished file is written straight to the browser's private disk space when it can be, so a
  // long round does not have to fit in memory. Older browsers build it in memory instead.
  let target = null, onDisk = null;
  try {
    const dir = await navigator.storage.getDirectory();
    onDisk = await dir.getFileHandle('round-reel-export.' + (mp4 ? 'mp4' : 'webm'), { create: true });
    target = new StreamTarget(await onDisk.createWritable(), { chunked: true });
  } catch (e) { onDisk = null; target = new BufferTarget(); }
  const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
  // Well above the library's own presets, and above what video sites ask for, so their own squeeze starts from a clean picture:
  // 40 Mbps at 4K, 16 Mbps at Full HD and 6 Mbps at 720p.
  const vs = new CanvasSource(canvas, { codec: vcodec, bitrate: short === 2160 ? 40_000_000 : short === 720 ? 6_000_000 : 16_000_000 });
  output.addVideoTrack(vs);
  let as = null;
  if (acodec) { as = new AudioSampleSource({ codec: acodec, bitrate: 256_000 }); output.addAudioTrack(as); }
  await output.start();

  // A clip filmed the other way round (upright into a wide video, or the reverse) either fills the
  // frame and loses its edges, or is shown whole over a soft blurred copy of itself.
  const layer = document.createElement('canvas'); layer.width = W; layer.height = H; const lctx = layer.getContext('2d');
  const layer2 = document.createElement('canvas'); layer2.width = W; layer2.height = H; const l2ctx = layer2.getContext('2d'); // the scoreboard after a Set Score moment
  const tiny = document.createElement('canvas'); tiny.width = Math.max(8, Math.round(W / 48)); tiny.height = Math.max(8, Math.round(H / 48));
  const tctx = tiny.getContext('2d'), whole = document.createElement('canvas'), wctx = whole.getContext('2d');
  // Where a clip's frame is painted: the spare canvas, or straight onto the frame while a clip plays, which saves a full copy of every frame.
  let pctx = bctx;
  const painter = (vt) => {
    const cw = vt.displayWidth, ch = vt.displayHeight;
    if (look.fit !== 'fit' || (cw >= ch) === (W >= H)) return (s) => s.drawWithFit(pctx, { fit: 'cover' });
    const k = Math.min(W / cw, H / ch); whole.width = Math.round(cw * k); whole.height = Math.round(ch * k);
    return (s) => {
      s.drawWithFit(tctx, { fit: 'cover' }); s.drawWithFit(wctx, { fit: 'fill' });
      pctx.imageSmoothingQuality = 'high'; pctx.drawImage(tiny, 0, 0, W, H);
      pctx.fillStyle = 'rgba(0,0,0,.35)'; pctx.fillRect(0, 0, W, H);
      pctx.drawImage(whole, Math.round((W - whole.width) / 2), Math.round((H - whole.height) / 2));
    };
  };

  /** Where a clip's own picture sits in the frame at zoom `z`, for placing its tracer. */
  const tracePlace = (vt) => (z) => traceMap(vt.displayWidth, vt.displayHeight, W, H, look.fit === 'fit' && (vt.displayWidth >= vt.displayHeight) !== (W >= H), z);
  /** A clip filmed with the app's zoom is cropped to the middle by that amount. */
  const zoomed = (put, c, sp, hpx) => steadied(zoomed0(put, c), sp, hpx);
  /** A clip being steadied is enlarged a little and each picture nudged against the shake. `also` draws a tracer under the same nudge. */
  const nudge = (cx, sp, hpx, at, draw) => {
    const n = sp && steadyAt(sp, at, hpx, W, H); if (!n) return draw();
    cx.save(); cx.translate(W / 2, H / 2); cx.scale(STEADY_ZOOM, STEADY_ZOOM); cx.transform(n.cos, n.sin, -n.sin, n.cos, n.x, n.y); cx.translate(-W / 2, -H / 2); draw(); cx.restore();
  };
  const steadied = (put, sp, hpx) => (sp ? (s, at) => nudge(pctx, sp, hpx, at, () => put(s, at)) : put);
  /** How high a clip's picture is in the frame, in dots, when it fills the frame. */
  const shownHigh = (vt) => vt.displayHeight * Math.max(W / vt.displayWidth, H / vt.displayHeight);
  /** The steadying plan for a clip that asks for one: kept beside the clip once worked out, since watching the clip takes a while. */
  const plans = new Map();
  const steadyFor = async (c, blob, label) => {
    if (!c || !c.steady || !blob) return null;
    if (plans.has(c.id)) return plans.get(c.id);
    let plan = null;
    try { const kept = await opts.getClip('steady-' + c.id); if (kept) { const j = JSON.parse(await kept.text()); if (j && j.size === blob.size) plan = j.plan; else if (j) plan = undefined; } else plan = undefined; } catch (e) { plan = undefined; }
    if (plan === undefined) {
      plan = null; say(t / total, label || 'Steadying the clip');
      const url = URL.createObjectURL(blob);
      try { const seen = await watchCamera(url, 0, 36000, {}); plan = steadyPlan(seen.readings); } catch (e) { plan = null; }
      URL.revokeObjectURL(url);
      if (opts.putClip) await opts.putClip('steady-' + c.id, new Blob([JSON.stringify({ size: blob.size, plan })], { type: 'application/json' })).catch(() => {});
    }
    plans.set(c.id, plan); return plan;
  };
  const zoomed0 = (put, c) => (c && (c.zk || (c.z || 1) > 1.01) ? (s, at) => {
    // The zoom is taken from the clip's own picture, not from the frame after it has been shrunk to the video's size, so a
    // zoomed 4K clip keeps the detail it was filmed with.
    const z = zoomAt(c, at);
    if (z > 1.01) { pctx.save(); pctx.translate(W / 2, H / 2); pctx.scale(z, z); pctx.translate(-W / 2, -H / 2); put(s); pctx.restore(); } else put(s);
  } : put);
  let t = 0, aEnd = 0, frames = 0;
  const lastClip = {};
  const started = performance.now();
  // Music runs under everything as one continuous bed. Its level glides to a new target at each
  // part of the video (a little louder on the cards if asked) and fades out under the final card.
  const mus = as && opts.music ? opts.music : null;
  // When asked, the bed also dips under voices: the clip's own sound is followed, and while it is as loud as
  // talking the music drops to a third, quickly, then comes back slowly once it has been quiet for a moment.
  let mpos = 0, mg = 0, mtarget = 0, fadeAt = Infinity, duck = 1;
  const follow = mus && mus.duck ? ducker() : null;
  // Voiceovers recorded in the Studio. Each starts with its part of the video and plays through, over whatever follows if
  // it runs long. While one is playing, the clip's own sound drops to under a third, so the voice is what is heard.
  const voices = []; let vduck = 1;
  const speak = (data, n, at) => {
    const s0 = Math.round(at * 48000), live = voices.filter((v) => v.start < s0 + n && v.start + v.data.length > s0);
    if (!live.length && vduck > 0.999) return;
    const step = 1 / (0.08 * 48000);
    for (let i = 0; i < n; i++) {
      let add = 0, on = false;
      for (const v of live) { const j = s0 + i - v.start; if (j >= 0 && j < v.data.length) { add += v.data[j]; on = true; } }
      vduck += ((on ? 0.3 : 1) - vduck) * step;
      data[2 * i] = data[2 * i] * vduck + add; data[2 * i + 1] = data[2 * i + 1] * vduck + add;
    }
    for (let k = voices.length - 1; k >= 0; k--) if (voices[k].start + voices[k].data.length <= s0 + n) voices.splice(k, 1); // finished: its sound is let go
  };
  const mix = (data, n, at) => {
    if (voices.length || vduck < 0.999) speak(data, n, at);
    if (!mus) { if (voices.length) for (let i = 0; i < 2 * n; i++) data[i] = data[i] > 1 ? 1 : data[i] < -1 ? -1 : data[i]; return; }
    const len = mus.L.length, a = 1 / (0.3 * 48000);
    for (let i = 0; i < n; i++) {
      if (at + i / 48000 >= fadeAt) mtarget = 0;
      mg += (mtarget - mg) * a;
      if (follow) duck = follow(data[2 * i], data[2 * i + 1]);
      const l = data[2 * i] + mus.L[mpos] * mg * duck, r = data[2 * i + 1] + mus.R[mpos] * mg * duck;
      data[2 * i] = l > 1 ? 1 : l < -1 ? -1 : l; data[2 * i + 1] = r > 1 ? 1 : r < -1 ? -1 : r;
      if (++mpos >= len) mpos = 0;
    }
  };
  const level = (key, card) => { mtarget = mus ? mus.gain * (card && mus.lift ? mus.liftBy : 1) * (mus.levels[key] ?? 1) : 0; };
  const silence = async (from, secs) => {
    if (!as) return;
    let s = Math.max(from, aEnd);
    const end = from + secs;
    while (s < end - 0.001) {
      const d = Math.min(1, end - s), n = Math.round(d * 48000);
      const data = new Float32Array(n * 2); mix(data, n, s);
      const smp = new AudioSample({ data, format: 'f32', numberOfChannels: 2, sampleRate: 48000, timestamp: s });
      await as.add(smp); smp.close(); s += d;
    }
    aEnd = Math.max(aEnd, end);
  };
  /** The dip to black between holes: the last moments of one hole darken and the first of the next lighten. */
  let cur = null;
  const veil = (ts, len) => {
    if (!cur) return;
    const a = Math.max(cur.fadeIn ? 1 - ts / FADE_SECONDS : 0, cur.fadeOut ? 1 - (len - ts) / FADE_SECONDS : 0);
    if (a > 0) { ctx.save(); ctx.globalAlpha = Math.min(1, a); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  };
  /** Add `secs` of drawn frames. `draw(time)` is called for each one. */
  /**
   * `still` is a stretch of the card, [from, to] in seconds, where nothing on it moves. Those moments are drawn once and
   * written five times a second, in place of thirty, which makes cards several times quicker to build and looks the same.
   */
  const drawn = async (secs, fps, draw, still = null) => {
    const from = t, n = Math.round(secs * fps), hold = still && !cur.fadeIn && !cur.fadeOut && still[1] - still[0] > 0.6 ? still : null, slow = 1 / 5;
    await Promise.all([(async () => {
      for (let i = 0; i < n;) {
        const at = i / fps;
        if (hold && at >= hold[0] && at + slow <= hold[1]) { // a frame that stands for a fifth of a second
          if (!hold.done) { await draw(at); hold.done = true; }
          await vs.add(from + at, slow); frames++; i += Math.round(slow * fps); continue;
        }
        await draw(at); veil(at, secs); await vs.add(from + at, 1 / fps); frames++; i++;
      }
    })(), silence(from, secs)]);
    t = from + secs; say(t / total, '');
  };

  for (const it of items) {
    cur = it;
    level(partKey(it), it.k !== 'clip' || !!it.card);
    const vo = as && !it.replay ? (r.vo || {})[partKey(it)] : null; // a replay shares its shot's name, and the voiceover belongs to the shot
    if (vo) { const b = await opts.getClip(vo.id).catch(() => null), pcm = b && (await voicePcm(b)); if (pcm) voices.push({ start: Math.round(t * 48000), data: pcm }); }
    // the music fades out under the last card: the winner card, or an extra card that follows it
    const tail = items[items.length - 1];
    // a round played alone has no winner card, so there the music fades under whatever card comes last
    if (tail.k === 'info' ? it === tail : it.k === 'winner' || it.card === 'final' || (it === tail && !items.some((x) => x.k === 'winner' || x.card === 'final'))) fadeAt = t + it.len - 1.8;
    if (it.k === 'intro') {
      say(t / total, 'Opening card');
      await drawn(it.len, 10, () => drawCard(ctx, W, H, introModel(r, look), look, opts.photos));
    } else if (it.k === 'meet') {
      say(t / total, 'Player introductions');
      const mm = meetModel(r, it.pid); drawMeetBack(bctx, W, H, look, formatName(r).toUpperCase());
      await drawn(it.len, 30, (time) => { ctx.drawImage(back, 0, 0); drawMeet(ctx, W, H, mm, look, opts.photos, time, it.len); }, [0.6, it.len - 0.45]);
    } else if (it.k === 'hole') {
      say(t / total, 'Hole ' + holeNo(r, it.h) + ' card');
      const hm = holeCardModel(r, it.h);
      // a flyover card sits over one of the round's course photos, when it has any
      const fly = it.fly && r.bgs && r.bgs.length ? await opts.getClip(r.bgs[it.h % r.bgs.length]).then((b) => (b ? createImageBitmap(b) : null)).catch(() => null) : null;
      await drawn(it.len, 30, (time) => drawHoleCard(ctx, W, H, hm, look, time, it.len, fly), [1.0, it.len - 0.4]);
      if (fly && fly.close) fly.close();
    } else if (it.k === 'info') {
      say(t / total, it.label + ' card');
      const xm = infoModel(r, look, it.kind);
      await drawn(it.len, 30, (time) => drawInfo(ctx, W, H, xm, look, opts.photos, time, it.len, opts.logo), [1.8, it.len - 0.4]);
    } else if (it.k === 'stats') {
      say(t / total, 'Stats card');
      const sm = statsModel(r);
      await drawn(it.len, 30, (time) => drawStats(ctx, W, H, sm, look, time, it.len), [1.5, it.len - 0.4]);
    } else if (it.k === 'winner') {
      say(t / total, 'Winner card');
      await drawn(it.len, 10, () => drawCard(ctx, W, H, finalModel(r), look, opts.photos));
    } else if (it.k === 'final') {
      say(t / total, 'Final card');
      // the closing scorecard grows in over a plain background in the board colour
      const fm = finalCardModel(r); drawPlain(bctx, W, H, look);
      await drawn(it.len, 30, (time) => { ctx.drawImage(back, 0, 0); drawFull(ctx, W, H, fm, look, opts.photos, time / RECAP_GROW_SECONDS, null); }, [RECAP_GROW_SECONDS + 0.2, it.len - 0.4]);
    } else if (it.k === 'recap') {
      say(t / total, 'Hole ' + holeNo(r, it.h) + ' scoreboard');
      const fm = fullModel(r, it.h), from = boardRect(W, H, boardModel(r, it.h, look, 0), look);
      // what plays behind the card: one of the user's photos, or a replay of the hole's last shot
      let advance = null, done = () => {};
      const bgs = (look.between === 'photo' && r.bgs) || [], prev = lastClip[it.h];
      if (bgs.length) {
        const pic = await opts.getClip(bgs[it.h % bgs.length]).then((b) => (b ? createImageBitmap(b) : null)).catch(() => null);
        if (pic) { drawCover(bctx, pic, W, H); pic.close(); }
      } else if (prev) {
        const blob = await opts.getClip(prev.id);
        const input = blob && new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
        const vt = input && (await input.getPrimaryVideoTrack());
        if (vt && (await vt.canDecode())) {
          const pc = r.clips[prev.i], first = await vt.getFirstTimestamp(), start = Math.max(prev.a, prev.b - it.len), psp = await steadyFor(pc, blob), phigh = shownHigh(vt), put = zoomed(painter(vt), pc, psp, phigh);
          const ptr = look.tracer && pc ? pc.tr : null, psh = ptr && shapeOf(ptr, vt.displayHeight > vt.displayWidth), pmap = ptr && tracePlace(vt);
          const frames2 = new VideoSampleSink(vt).samples(first + start, first + prev.b)[Symbol.asyncIterator]();
          let next = await frames2.next();
          advance = async (time) => {
            let at = -1;
            while (!next.done && next.value.timestamp <= first + start + time + 0.001) { at = next.value.timestamp - first; put(next.value, at); next.value.close(); next = await frames2.next(); }
            if (ptr && at >= 0) nudge(bctx, psp, phigh, at, () => drawTrace(bctx, W, H, ptr, at, pmap(zoomAt(pc, at)), look, psh)); // the replay keeps the shot's tracer
          };
          done = async () => { if (!next.done) { next.value.close(); if (frames2.return) await frames2.return(); } input.dispose(); };
        } else if (input) input.dispose();
      }
      await drawn(it.len, 30, async (time) => { if (advance) await advance(time); ctx.drawImage(back, 0, 0); drawFull(ctx, W, H, fm, look, opts.photos, time / RECAP_GROW_SECONDS, from); });
      await done();
    } else if (it.len > 0.05) {
      say(t / total, it.x ? it.label : 'Hole ' + holeNo(r, it.h) + ', shot ' + it.shot);
      const blob = await opts.getClip(it.id);
      if (!blob) continue;
      const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
      const vt = await input.getPrimaryVideoTrack(), at = await input.getPrimaryAudioTrack();
      if (!it.au && (!vt || !(await vt.canDecode()))) { input.dispose(); continue; }
      if (it.au && !at) { input.dispose(); continue; }
      if (!it.x) lastClip[it.h] = it; // the replay behind the scorecard uses the last golf shot
      const base = t, bm = it.x ? null : boardModel(r, it.h, look, it.shot, it.who, it, it.settled);
      // The scoreboard does not change during a shot. It is drawn once, with its shadows and words, and laid over each frame.
      if (bm) { lctx.clearRect(0, 0, W, H); drawBoard(lctx, W, H, bm, look, opts.photos); }
      // Set Score: a second board for after the moment the score was made, and the result tag that goes with it
      const set = bm && it.set ? it.set : null, bm2 = set ? boardModel(r, it.h, look, it.shot, it.who, it, set.ids) : null, setRect = bm2 && set.tag ? boardRect(W, H, bm2, look) : null;
      if (bm2) { l2ctx.clearRect(0, 0, W, H); drawBoard(l2ctx, W, H, bm2, look, opts.photos); }
      // a card that plays over this clip: the opening card over the start of the intro, or the closing scorecard over the closing video
      const meets = it.meet ? it.meet.map((x) => ({ at: x.at, dur: x.dur || MEET_SECONDS, m: meetModel(r, x.pid) })) : null;
      const im = it.card === 'intro' ? introModel(r, look) : null, fm2 = it.card === 'final' ? finalCardModel(r) : null, wm = fm2 && !alone(r) ? finalModel(r) : null, winAt = it.len - WINNER_SECONDS;
      // the spoken words, when the layout has captions on and this clip has some
      const capClip = look.captions ? r.clips[it.i] : null, capBox = capClip && bm ? boardRect(W, H, bm, look) : null;
      const caption = (ts) => { if (it.replay) return; if (fm2 || (im && (it.au || ts < INTRO_SECONDS))) return; /* no captions while the opening card or the final scorecard is up: those are full of words already */ if (capClip && capClip.cap && capClip.cap.length) drawCaption(ctx, W, H, captionAt(capClip, it.a + ts), look, capBox, im && (it.au || ts < INTRO_SECONDS) ? CARD_CAPTION : wm && ts >= winAt ? CARD_CAPTION : 0, !!(it.status && ts >= 0.3 && ts < 0.3 + Math.min(STATUS_SECONDS, it.len - 0.3))); };
      const overlay = (ts) => {
        if (!it.au) drawMark(ctx, W, H, look, opts.logo); // under the cards, so a card covers it
        if (it.replay) drawReplayTag(ctx, W, H, look);
        if (im && it.au) drawCard(ctx, W, H, im, look, opts.photos); // a voice intro: the opening card stays up for as long as the talking lasts
        else if (im && ts < INTRO_SECONDS) drawCard(ctx, W, H, im, look, opts.photos, Math.min(1, (INTRO_SECONDS - ts) / 0.6));
        // the full scorecard first, then the winner card fades in for the last few seconds
        if (fm2 && (!wm || ts < winAt + 0.5)) drawFull(ctx, W, H, fm2, look, opts.photos, ts / RECAP_GROW_SECONDS, null);
        if (wm && ts >= winAt) drawCard(ctx, W, H, wm, look, opts.photos, Math.min(1, (ts - winAt) / 0.5));
        if (it.status && ts >= 0.3 && ts < 0.3 + Math.min(STATUS_SECONDS, it.len - 0.3)) drawStatus(ctx, W, H, it.status, look, ts - 0.3, Math.min(STATUS_SECONDS, it.len - 0.3));
        if (it.lower) { const at = it.status ? 0.3 + Math.min(STATUS_SECONDS, it.len - 0.3) : 0.4, n = Math.min(LOWER_SECONDS, it.len - at); if (n >= 1.2 && ts >= at && ts < at + n) drawLower(ctx, W, H, it.lower, look, ts - at, n); } // the name tag waits for the standings bar, which uses the same spot
        if (it.count && !it.replay && ts >= 0.4 && ts < 0.4 + Math.min(COUNT_SECONDS, it.len - 0.4)) drawCount(ctx, W, H, it.count, look, ts - 0.4, Math.min(COUNT_SECONDS, it.len - 0.4));
        if (it.pop && !it.pop.off && ts >= it.len - POP_SECONDS) drawPop(ctx, W, H, it.pop, look, ts - (it.len - POP_SECONDS), POP_SECONDS); // BIRDIE and the like, over the end of the shot that made it
        if (meets) { const e = meets.find((x) => ts >= x.at && ts < x.at + x.dur); if (e) drawMeet(ctx, W, H, e.m, look, opts.photos, ts - e.at, e.dur); } // players introduced over the filmed intro
      };
      const vjob = (async () => {
        if (it.au) { // no picture was recorded, so the card is drawn over the board colour while the voice plays
          drawPlain(bctx, W, H, look);
          const fps = im ? 10 : 30, n = Math.max(1, Math.round((it.b - it.a) * fps));
          for (let i = 0; i < n; i++) { ctx.drawImage(back, 0, 0); overlay(i / fps); caption(i / fps); veil(i / fps, n / fps); await vs.add(base + i / fps, 1 / fps); frames++; if (i % 10 === 0) say((base + i / fps) / total, ''); }
          return n / fps;
        }
        const sink = new VideoSampleSink(vt), first = await vt.getFirstTimestamp(), clip = r.clips[it.i], sp = await steadyFor(clip, blob), high = shownHigh(vt), put = zoomed(painter(vt), clip, sp, high);
        // a tracer drawn in the studio, moved from the clip's own picture to where the clip sits in this frame
        const tr = !it.x && look.tracer ? (clip || {}).tr : null, tsh = tr && shapeOf(tr, vt.displayHeight > vt.displayWidth), tmap = tr && tracePlace(vt), moving = !!(clip && clip.zk);
        // The line belongs to the course, not to the screen: when the picture is zoomed, the line is zoomed with it, so a
        // part of the flight that the zoom has cut off is out of sight until the ball comes back into the picture.
        let tm = tr && tmap(zoomAt(clip, it.a));
        let end = 0, prev = -1; const rate = it.rate || 1; let held = null, heldAt = 0; pctx = ctx;
        try {
        for await (const s of sink.samples(first + it.a, first + it.b)) {
          let ts = s.timestamp - first - it.a;
          if (ts < -0.0005) { s.close(); continue; }
          ts = Math.max(0, ts); if (ts <= prev) ts = prev + 0.001; prev = ts;
          const d = (s.duration || 1 / 30) / rate, out = ts / rate; // a replay plays the same frames, each held longer
          if (held) held.close(); held = s; put(s, it.a + ts);
          if (tr && moving) tm = tmap(zoomAt(clip, it.a + ts));
          if (tr) nudge(ctx, sp, high, it.a + ts, () => drawTrace(ctx, W, H, tr, it.a + ts, tm, look, tsh)); if (bm) ctx.drawImage(set && out >= set.at ? layer2 : layer, 0, 0); if (setRect && out >= set.at && out < set.at + SET_SECONDS) drawSetTag(ctx, W, H, setRect, set.tag, look, out - set.at, SET_SECONDS); overlay(out); caption(out); veil(out, it.len);
          await vs.add(base + out, d); frames++; end = out + d;
          heldAt = it.a + ts;
          if (frames % 6 === 0) say((base + out) / total, '');
        }
        } finally {
          // the cards that follow are drawn over this clip's last frame, so it is kept on the spare canvas
          pctx = bctx; if (held) { try { put(held, heldAt); } catch (e) { /* the frame is gone */ } held.close(); }
        }
        return end;
      })();
      const ajob = (async () => {
        if (!as || !at || it.rate || !(await at.canDecode())) return; // a replay is silent: slowed sound is a growl, and the music carries it
        const sink = new AudioSampleSink(at), first = await at.getFirstTimestamp(), clean = look.clean !== false ? cleaner() : null;
        await silence(aEnd, Math.max(0, base - aEnd));
        for await (const s of sink.samples(first + it.a, first + it.b)) {
          if (s.timestamp < first + it.a - 0.03) { s.close(); continue; }
          const o = to48k(s); s.close();
          if (!o) continue;
          if (clean) clean(o);
          mix(o, o.length / 2, aEnd);
          const smp = new AudioSample({ data: o, format: 'f32', numberOfChannels: 2, sampleRate: 48000, timestamp: aEnd });
          aEnd += o.length / 2 / 48000; await as.add(smp); smp.close();
        }
      })();
      const [len] = await Promise.all([vjob, ajob]);
      t = base + len; await silence(aEnd, Math.max(0, t - aEnd)); input.dispose();
      // a short closing video holds on its last picture so the scorecard stays up long enough to read
      if (fm2 && len < it.len - 0.05) await drawn(it.len - len, 30, (time) => { ctx.drawImage(back, 0, 0); overlay(len + time); });
    }
  }
  say(1, 'Finishing the file');
  await output.finalize();
  const type = mp4 ? 'video/mp4' : 'video/webm';
  const blob = onDisk ? new Blob([await onDisk.getFile()], { type }) : new Blob([target.buffer], { type });
  return { blob, ext: mp4 ? 'mp4' : 'webm', mp4, w: W, h: H, seconds: t, took: (performance.now() - started) / 1000, size: blob.size, note, onDisk: !!onDisk };
}
