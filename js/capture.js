// The in-app camera. It records clean footage; the scoreboard is added when the video is exported.

let stream = null, recorder = null, chunks = [], startedAt = 0;

const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

export const cameraSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
export const cameraOpen = () => !!stream;

export async function openCamera(video, shape) {
  if (stream) { video.srcObject = stream; return info(); }
  const wide = shape !== 'tall';
  stream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: wide ? 1920 : 1080 }, height: { ideal: wide ? 1080 : 1920 }, frameRate: { ideal: 30 } },
  });
  video.srcObject = stream;
  try { await video.play(); } catch (e) { /* autoplay is started by the muted attribute */ }
  return info();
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
  stream = null;
}

export const recording = () => !!recorder && recorder.state === 'recording';
export const elapsed = () => (recording() ? (performance.now() - startedAt) / 1000 : 0);

export function startRecording() {
  if (!stream) throw new Error('The camera is not on');
  const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 12_000_000, audioBitsPerSecond: 160_000 });
  chunks = [];
  recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  recorder.start(1000);
  startedAt = performance.now();
}

export function stopRecording() {
  return new Promise((resolve) => {
    if (!recorder || recorder.state === 'inactive') return resolve(null);
    const rec = recorder, seconds = (performance.now() - startedAt) / 1000;
    rec.onstop = () => { const blob = new Blob(chunks, { type: (rec.mimeType || 'video/mp4').split(';')[0] }); chunks = []; recorder = null; resolve(blob.size ? { blob, seconds } : null); };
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
