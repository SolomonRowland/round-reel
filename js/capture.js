// The in-app camera. It records clean footage; the scoreboard is added when the video is exported.

let stream = null, recorder = null, chunks = [], startedAt = 0, mic = false, sink = null;

// voice only: no picture is recorded, for talking over the opening card or the final scorecard
const VOICE_TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

// The microphone chosen in Settings. Empty means whatever the phone picks, which on an iPhone is
// usually a plugged in or paired microphone when there is one.
let micId = '';
export const setMic = (id) => { micId = id || ''; };
// Filming in 4K, chosen in Settings. Four times the detail of Full HD, for about three times the storage.
const big = false; // every clip is filmed in Full HD: 4K clips were more than a phone's browser could hold and build
const sound = (extra) => (micId ? { deviceId: { exact: micId }, ...extra } : extra && Object.keys(extra).length ? extra : true);
/** Asks for sound and picture. If the chosen microphone has gone away, it falls back to the phone's own choice. */
async function ask(make) {
  try { return await navigator.mediaDevices.getUserMedia(make(sound)); }
  catch (e) { if (!micId || (e.name !== 'OverconstrainedError' && e.name !== 'NotFoundError')) throw e; return navigator.mediaDevices.getUserMedia(make((x) => (x && Object.keys(x).length ? x : true))); }
}
/** Every microphone the phone can see right now, by name. Asks for the microphone first, since names are hidden until then. */
export async function listMics() {
  const had = !!stream, tmp = had ? null : await navigator.mediaDevices.getUserMedia({ audio: true });
  const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
  if (tmp) tmp.getTracks().forEach((t) => t.stop());
  return all.map((d, i) => ({ id: d.deviceId, name: d.label || 'Microphone ' + (i + 1) }));
}
/** The name of the microphone in use while the camera or microphone is on. */
export const micName = () => { const t = stream && stream.getAudioTracks()[0]; return t ? t.label : ''; };

export const cameraSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
export const cameraOpen = () => !!stream;
export const micOnly = () => !!stream && mic;

/* Zoom. In the app, 1 is always the phone's standard lens. A phone that also has a wider 0.5 lens
 * reports a range that starts at 0.5, and the app never asks for less than 1, so that lens cannot be
 * filmed with. A few cameras count from 100 instead of 1; there the smallest number is the standard picture. */
export function zoomScale(range) {
  if (!range || !(range.max > 0)) return null;
  const unit = range.min > 1 ? range.min : 1;
  return range.max >= unit ? { unit, max: range.max / unit } : null;
}
let scale = null, wantZoom = null, zoomBusy = false; // scale stays null when the phone's own zoom cannot be driven, and the app crops instead

export async function openCamera(video, wideVideo = true) {
  if (stream && mic) closeCamera();
  if (stream) { video.srcObject = stream; return info(); }
  // A phone measures its picture along the long side and turns it by itself when held upright, so
  // the wide shape is asked for whichever way the video will be. Asking for a tall shape makes it crop.
  //
  // The squarer 4 by 3 picture is asked for first. It is the camera's whole sensor: the usual 16 by 9 video is that
  // picture with a quarter of its short side cut away. Held sideways the extra is trimmed off again and nothing is lost.
  // Held upright for a sideways video, the short side is the width of the video, so the whole sensor gives a third more
  // to see and a sharper picture. A phone that cannot do it, or answers with a small picture, gets the usual one.
  // Sound for video is asked for as it is: no echo cancelling, noise gating or automatic level. Those are made for phone
  // calls. They narrow the sound, pump the level up and down, and on an iPhone switch the microphone into its call mode.
  // Plain capture is fuller and steadier, and in stereo where the phone has it.
  const natural = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 }, sampleRate: { ideal: 48000 } };
  const want = (w, h) => (snd) => ({ audio: snd(natural), video: { facingMode: { ideal: 'environment' }, width: { ideal: w, max: 1920 }, height: { ideal: h, max: 1920 }, frameRate: { ideal: 30 } } }); // never larger than Full HD, whichever way the phone is held
  const long = (st) => { const s = st.getVideoTracks()[0].getSettings(); return [Math.max(s.width || 0, s.height || 0), Math.min(s.width || 0, s.height || 0)]; };
  // 4K first, where it was asked for. The finished video is Full HD, so 4K footage is shrunk into it, which is sharper than
  // Full HD footage and stays sharp when zoomed or when the phone is upright. A phone that cannot do it gets the usual picture.
  if (big) {
    try { stream = await ask(want(3840, 2160)); } catch (e) { if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw e; stream = null; }
    if (stream) { const [a, b] = long(stream); if (a < 3000 || b < 1600) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }
  }
  if (!stream) try { stream = await ask(want(1920, 1440)); } catch (e) { if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw e; stream = null; }
  // Some phones answer with a smaller 4 by 3 picture. That is still the better one when the phone is upright and the video is
  // sideways, where it is the width that counts. Any other way round, it has to be as large as the usual picture.
  const upright = typeof matchMedia === 'function' && matchMedia('(orientation: portrait)').matches, need = wideVideo && upright ? [1440, 1080] : [1920, 1440];
  if (stream) { const [a, b] = long(stream); if (a < need[0] || b < need[1]) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }
  if (!stream) stream = await ask(want(1920, 1080));
  try { stream.getVideoTracks()[0].contentHint = 'detail'; } catch (e) { /* a hint only: keep the picture sharp before keeping it smooth */ }
  mic = false; scale = null; wantZoom = null;
  // Start on the standard lens every time, whatever the phone would have picked by itself.
  const track = stream.getVideoTracks()[0], caps = track && track.getCapabilities ? track.getCapabilities() : null, sc = zoomScale(caps && caps.zoom);
  if (sc) { try { await track.applyConstraints({ advanced: [{ zoom: sc.unit }] }); scale = sc; } catch (e) { scale = null; } }
  video.srcObject = stream;
  try { await video.play(); } catch (e) { /* autoplay is started by the muted attribute */ }
  return info();
}

/** Turns on the microphone alone. */
export async function openMic() {
  if (stream && !mic) closeCamera();
  if (!stream) stream = await ask((snd) => ({ audio: snd({ echoCancellation: true, noiseSuppression: true }) }));
  mic = true;
}

export function info() {
  const track = stream && stream.getVideoTracks()[0];
  const s = track ? track.getSettings() : {};
  return { w: s.width || 0, h: s.height || 0, fps: Math.round(s.frameRate || 0) };
}

export function closeCamera() {
  if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch (e) { /* already stopped */ } }
  recorder = null;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null; mic = false; scale = null; wantZoom = null;
}

export const recording = () => !!recorder && recorder.state === 'recording';
export const elapsed = () => (recording() ? (performance.now() - startedAt) / 1000 : 0);

/**
 * Starts a recording. With a `sink`, each second of it is handed over as it arrives (`sink.add(blob)`) and nothing is kept
 * here, so a long take does not fill the phone's memory. Without one the recording is held until it stops, as a voice clip is.
 */
export function startRecording(to = null) {
  if (!stream) throw new Error('The camera is not on');
  sink = to;
  const mimeType = (mic ? VOICE_TYPES : TYPES).find((t) => MediaRecorder.isTypeSupported(t));
  const px = mic ? 0 : info().w * info().h; // a 4K picture has four times as much in it, and gets three times the room
  recorder = new MediaRecorder(stream, mic ? { mimeType, audioBitsPerSecond: 160_000 } : { mimeType, videoBitsPerSecond: px > 4_000_000 ? 25_000_000 : 16_000_000, audioBitsPerSecond: 256_000 }); // a recording goes straight to storage now, so it can be kept at full quality without filling memory
  chunks = [];
  const out = sink;
  recorder.ondataavailable = (e) => { if (!e.data || !e.data.size) return; if (out) out.add(e.data); else chunks.push(e.data); };
  recorder.start(1000);
  startedAt = performance.now();
}

export function stopRecording() {
  return new Promise((resolve) => {
    if (!recorder || recorder.state === 'inactive') return resolve(null);
    const rec = recorder, seconds = (performance.now() - startedAt) / 1000;
    const out = sink, type = (rec.mimeType || (mic ? 'audio/mp4' : 'video/mp4')).split(';')[0];
    rec.onstop = async () => {
      recorder = null; sink = null;
      if (out) { try { const got = await out.finish(type); resolve(got && got.blob && got.blob.size ? { ...got, seconds } : null); } catch (e) { resolve(null); } return; }
      const blob = new Blob(chunks, { type }); chunks = []; resolve(blob.size ? { blob, seconds } : null);
    };
    rec.stop();
  });
}

/** How far the phone's own zoom goes, where 1 is the standard lens. 0 means the app must zoom by cropping. */
export const zoomMax = () => (stream && scale && scale.max >= 1.1 ? scale.max : 0);
/**
 * Sets the phone's own zoom, before or during a recording. 1 is the standard lens and nothing lower is ever sent.
 * Only the newest value waits while the phone is still moving to the last one, so a pinch stays smooth.
 */
export function setZoom(z) {
  const track = stream && stream.getVideoTracks()[0];
  if (!track || !zoomMax()) return false;
  wantZoom = Math.round(Math.min(scale.max, Math.max(1, z)) * scale.unit * 100) / 100;
  if (!zoomBusy) pumpZoom();
  return true;
}
async function pumpZoom() {
  zoomBusy = true;
  try {
    while (wantZoom != null) {
      const track = stream && stream.getVideoTracks()[0], v = wantZoom; wantZoom = null;
      if (!track || track.readyState !== 'live') break;
      try { await track.applyConstraints({ advanced: [{ zoom: v }] }); } catch (e) { /* the phone refused this step, and the next one is tried */ }
    }
  } finally { zoomBusy = false; }
}
