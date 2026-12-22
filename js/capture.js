// The in-app camera. It records clean footage; the scoreboard is added when the video is exported.

let stream = null, recorder = null, chunks = [], startedAt = 0, mic = false;

// voice only: no picture is recorded, for talking over the opening card or the final scorecard
const VOICE_TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

// The microphone chosen in Settings. Empty means whatever the phone picks, which on an iPhone is
// usually a plugged in or paired microphone when there is one.
let micId = '';
export const setMic = (id) => { micId = id || ''; };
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

export async function openCamera(video, shape) {
  if (stream && mic) closeCamera();
  if (stream) { video.srcObject = stream; return info(); }
  const wide = shape !== 'tall';
  stream = await ask((snd) => ({
    audio: snd({}),
    video: { facingMode: { ideal: 'environment' }, width: { ideal: wide ? 1920 : 1080 }, height: { ideal: wide ? 1080 : 1920 }, frameRate: { ideal: 30 } },
  }));
  mic = false;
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
  stream = null; mic = false;
}

export const recording = () => !!recorder && recorder.state === 'recording';
export const elapsed = () => (recording() ? (performance.now() - startedAt) / 1000 : 0);

export function startRecording() {
  if (!stream) throw new Error('The camera is not on');
  const mimeType = (mic ? VOICE_TYPES : TYPES).find((t) => MediaRecorder.isTypeSupported(t));
  recorder = new MediaRecorder(stream, mic ? { mimeType, audioBitsPerSecond: 160_000 } : { mimeType, videoBitsPerSecond: 12_000_000, audioBitsPerSecond: 160_000 });
  chunks = [];
  recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  recorder.start(1000);
  startedAt = performance.now();
}

export function stopRecording() {
  return new Promise((resolve) => {
    if (!recorder || recorder.state === 'inactive') return resolve(null);
    const rec = recorder, seconds = (performance.now() - startedAt) / 1000;
    rec.onstop = () => { const blob = new Blob(chunks, { type: (rec.mimeType || (mic ? 'audio/mp4' : 'video/mp4')).split(';')[0] }); chunks = []; recorder = null; resolve(blob.size ? { blob, seconds } : null); };
    rec.stop();
  });
}

/** The camera's own zoom range, when the phone lets a web page drive it. Null means the app must zoom by cropping. */
export function zoomRange() {
  const track = stream && stream.getVideoTracks()[0];
  const caps = track && track.getCapabilities ? track.getCapabilities() : null;
  return caps && caps.zoom && caps.zoom.max > caps.zoom.min ? { min: caps.zoom.min, max: caps.zoom.max } : null;
}
export async function setZoom(z) {
  const track = stream && stream.getVideoTracks()[0], range = zoomRange();
  if (!track || !range) return false;
  try { await track.applyConstraints({ advanced: [{ zoom: Math.min(range.max, Math.max(range.min, range.min * z)) }] }); return true; } catch (e) { return false; }
}
