// The screens. State lives in one object, every change saves it and redraws the current screen.

import {
  FORMATS, COLORS, DEFAULT_LOOK, RECAP_GROW_SECONDS, newRound, formatName, parOf, units, got, teamEntry, played, stats, awards,
  boardModel, fullModel, introModel, finalModel, finalCardModel, timeline, commitHole, setScore, scoreWord, fmtPar,
  nextShot, SCORINGS, COUNTS, POINT_ROWS, newCustom, rules, SOLO_COLORS, sides, sideHole, sidePar, sharedStrokes, shotKey, holeNo, hcpAllowed, hcpStartOk, hcpMode, strokesGiven, strokesOnHole, strokeIndex, net,
} from './engine.js';
import { FONTS, ICON_NAMES, iconPaths, drawBoard, drawFull, drawCard, drawScene, drawPlain, drawCover, boardRect, loadFonts, sceneReady, fitArc, traceMap, traceProgress, drawTracer, TRACE_COLORS, TRACE_DEFAULT, drawCaption } from './graphics.js';
import { captionAt, retime } from './captions.js';
import { loadState, saveState, putClip, getClip, deleteClip, keepStorage } from './store.js';
import * as cam from './capture.js';
import { cloudOn, signUp, signIn, signOut, explain } from './account.js';
import { searchCourses, getCourse, applyCourse, courseEdits } from './courses.js';
import { CLUBS, CHANGES, HELP } from './settings.js';
import { TRACKS, LEVELS, DEFAULT_MUSIC, LIFT, renderTrack, decodeFile, bedGain, preview } from './music.js';


const VERSION = 42; // shown on the home page so it is easy to tell which release a phone has
const S = Object.assign({ rounds: [], templates: [], draft: null, current: null }, loadState() || {});
const ui = { preview: 'play', sel: 0, msg: '', busy: '', confirm: '', exp: null, size: 1080 };
const app = document.getElementById('app');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = () => (location.hash || '#home').slice(1);
const go = (v) => { if (view() === v) render(); else location.hash = v; };
const save = () => { if (!saveState(S)) ui.msg = 'This device is out of room for saved data. Delete an old round to free some.'; };
const round = () => S.rounds.find((r) => r.id === S.current) || null;
const subject = () => (view() === 'players' || view() === 'look' ? S.draft : view() === 'layout' ? S.tdraft : round());
const lookOf = (r) => (r && r.look) || DEFAULT_LOOK;
const size = (look) => (look.shape === 'tall' ? [720, 1280] : [1280, 720]);
const time = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const pName = (p, i) => p.name.trim() || 'Player ' + (i + 1);
const tName = (t) => t.name.trim() || 'Team ' + t.color;
/** Empty name fields fall back to their hints. */
function named(r) { r.players.forEach((p, i) => { p.name = pName(p, i); }); r.teamDefs.forEach((t) => { t.name = tName(t); }); return r; }
const TEAM_FORMATS = ['bestball', 'scramble', 'shamble', 'altshot'];
const mb = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB');
const roundSize = (r) => r.clips.reduce((a, c) => a + (c.size || 0), 0);
async function measureStorage() { try { const e = await navigator.storage.estimate(); const was = ui.store && ui.store.usage; ui.store = { usage: e.usage || 0, quota: e.quota || 0 }; if (was !== ui.store.usage && view() === 'home') redraw(); } catch (e) { /* not supported */ } }

/* ---------- player photos ---------- */
const imgCache = new Map();
function photosOf(r) {
  const out = {};
  Object.entries((r && r.photos) || {}).forEach(([id, url]) => {
    let img = imgCache.get(url);
    if (!img) { img = new Image(); img.onload = () => paint(); img.src = url; imgCache.set(url, img); }
    if (img.complete && img.naturalWidth) out[id] = img;
  });
  return out;
}
/* Transition photos: full screen pictures shown behind the scorecard between holes. Stored with the clips. */
const bgCache = new Map(); // id -> { url, img }
function bgOf(id) {
  let e = bgCache.get(id);
  if (!e) {
    e = { url: '', img: null }; bgCache.set(id, e);
    getClip(id).then((blob) => { if (!blob) return; e.url = URL.createObjectURL(blob); const im = new Image(); im.onload = () => { e.img = im; redraw(); }; im.src = e.url; }).catch(() => {});
  }
  return e;
}
/** The photo that goes behind hole `h`'s card, when the look uses photos and it has loaded. */
function bgFor(r, k, h) { const ids = (k.between === 'photo' && r.bgs) || []; return ids.length ? bgOf(ids[h % ids.length]).img : null; }
async function addBgs(r, files) {
  for (const f of files) {
    const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(f));
    const s = Math.min(1, 1920 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.88));
    const id = 'bg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await putClip(id, blob); (r.bgs = r.bgs || []).push(id);
  }
}

/* Cropping: the chosen photo opens in a square you can drag and zoom, and the square is what gets saved. */
const CROP = 300;
async function openCrop(id, file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), src = document.createElement('canvas');
  src.width = Math.round(bmp.width * k); src.height = Math.round(bmp.height * k);
  src.getContext('2d').drawImage(bmp, 0, 0, src.width, src.height);
  ui.crop = { id, src, zoom: 1, x: 0, y: 0 }; // x and y are how far the photo's middle sits from the square's middle
}
/** Draw the cropped square at any size. Returns the scale used. */
function drawCrop(ctx, size) {
  const c = ui.crop, s = (size / Math.min(c.src.width, c.src.height)) * c.zoom, w = c.src.width * s, h = c.src.height * s, f = size / CROP;
  const mx = (w - size) / 2, my = (h - size) / 2;
  c.x = Math.max(-mx / f, Math.min(mx / f, c.x)); c.y = Math.max(-my / f, Math.min(my / f, c.y));
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, size, size);
  ctx.drawImage(c.src, (size - w) / 2 + c.x * f, (size - h) / 2 + c.y * f, w, h);
}
function paintCrop() {
  const cv = document.getElementById('cropcv'); if (!cv || !ui.crop) return;
  const ctx = cv.getContext('2d'), n = cv.width;
  drawCrop(ctx, n);
  // dim everything outside the circle the scoreboard will show
  ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.rect(0, 0, n, n); ctx.arc(n / 2, n / 2, n / 2 - 2, 0, Math.PI * 2, true); ctx.fill('evenodd');
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(n / 2, n / 2, n / 2 - 2, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
}
function saveCrop() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  drawCrop(c.getContext('2d'), 256);
  return c.toDataURL('image/jpeg', 0.85);
}
/* ---------- music ---------- */
const musicOf = (k) => ({ ...DEFAULT_MUSIC, ...(k.music || {}) });
let ownTrack = null, ownFor = ''; // the user's own file, decoded once
async function trackFor(r, m) {
  if (m.track !== 'own') return renderTrack(m.track);
  if (!r.musicFile) return renderTrack(DEFAULT_MUSIC.track);
  if (ownFor !== r.musicFile.id) { const blob = await getClip(r.musicFile.id); ownTrack = await decodeFile(blob); ownFor = r.musicFile.id; }
  return ownTrack;
}
/** Everything the export needs to lay the music under the video. */
async function musicForExport(r, k) {
  const m = musicOf(k);
  if (!m.on) return null;
  const t = await trackFor(r, m);
  return { L: t.L, R: t.R, gain: bedGain(m.vol), lift: m.lift, liftBy: LIFT, levels: r.mlev || {} };
}
async function playSample(r, id) {
  if (ui.playing === id) { preview(null); ui.playing = ''; return redraw(); }
  ui.playing = id; ui.busyTrack = id; redraw();
  await new Promise((res) => setTimeout(res, 30)); // let the button show before the track is built
  try {
    const t = await trackFor(r, { track: id });
    if (ui.playing !== id) return;
    preview.onend = () => { if (ui.playing === id) { ui.playing = ''; redraw(); } };
    preview(t, 0.7, 12, id === 'own' ? 0 : t.L.length / 48000 / 2);
  } catch (e) { ui.playing = ''; ui.msg = 'That music could not be played.'; }
  ui.busyTrack = ''; redraw();
}
/** The music controls. The same panel is used when designing the video and in the studio. */
function musicPanel(r, k, noFile) {
  const m = musicOf(k), row = (id, name, mood) => `<div class="prow${ui.playing === id ? ' playing' : ''}"><button class="btn icon${ui.playing === id ? ' on' : ''}" data-act="sample" data-id="${id}" aria-label="${ui.playing === id ? 'Stop' : 'Play a sample of'} ${esc(name)}">${ui.playing === id ? '<span class="eq"><i></i><i></i><i></i><i></i></span>' : svg(['M8 5v14l11-7z'])}</button>
    <div class="grow"><b>${esc(name)}</b><br><span class="muted">${ui.playing === id ? (ui.busyTrack === id ? '<b class="now">Loading…</b>' : '<b class="now">Playing now · tap to stop</b>') : esc(mood)}</span></div>
    <button class="chip" style="width:auto;min-width:92px" data-track="${id}" aria-pressed="${m.track === id}">${m.track === id ? 'Chosen' : 'Choose'}</button></div>`;
  return `<div class="card"><button class="toggle" data-act="music-on" aria-pressed="${m.on}"><span>Background music<br><span class="muted">Soft instrumental under the whole video. It is added when the video is built, never while filming.</span></span><span class="track"><i></i></span></button></div>
  ${m.on ? `<div class="card">${TRACKS.map((t) => row(t.id, t.name, t.mood)).join('')}${r.musicFile ? row('own', r.musicFile.name, 'Your own file') : ''}</div>
    ${noFile ? '' : `<label class="btn">${r.musicFile ? 'Change My Own Music File' : 'Use My Own Music File'}<input type="file" accept="audio/*,.mp3,.m4a,.wav,.aac" data-musfile></label>`}
    <label class="col" style="gap:0">Volume<input type="range" min="0.1" max="1" step="0.05" value="${m.vol}" data-musvol aria-label="Music volume"></label>
    <div class="card"><button class="toggle" data-act="music-lift" aria-pressed="${m.lift}"><span>Lift on the cards<br><span class="muted">A little louder on the opening, scorecards and final card, then back down for the golf</span></span><span class="track"><i></i></span></button></div>
    <p class="muted">Tap play to hear a sample. Music from Spotify or Apple Music cannot be used, because those apps do not allow their songs to be copied into a video. A file you own works.</p>` : ''}`;
}
/** A small confirm screen before anything is deleted for good. */
/** While the video is being built the page is covered, so a stray touch cannot stop it, and the screen is kept on. */
const building = () => (ui.exp && ui.exp.running ? `<div class="modal dark" role="alertdialog" aria-label="Building your video"><div class="col" style="align-items:stretch;gap:14px;max-width:340px;width:100%;color:#fff">
  <h2 style="color:#fff;font-size:26px">Building Your Video</h2>
  <div class="prog" style="margin:0"><i id="progbar" style="width:${Math.round((ui.exp.p || 0) * 100)}%"></i></div><span id="proglabel">${esc(ui.exp.label || 'Starting')}</span>
  <p style="color:#B9C4BE">The screen is locked to touches and will stay on by itself until the video is done. Set the phone down and leave this page open. Do not switch apps or press the side button, because the phone pauses the build when the screen is off.</p></div></div>` : '');
const asker = () => (ui.ask ? `<div class="modal" role="alertdialog" aria-label="${esc(ui.ask.title)}"><div class="sheet col" style="align-items:stretch">
  <h2 style="color:var(--ink);font-size:24px">${esc(ui.ask.title)}</h2><p>${esc(ui.ask.text)}</p>
  <div class="row"><button class="btn grow" data-act="ask-no">Cancel</button><button class="btn grow solid-danger" data-act="ask-yes">Delete</button></div></div></div>` : '');
/** A small notice with one button, for something the user should know before going on. */
const noter = () => (ui.note ? `<div class="modal" role="alertdialog" aria-label="${esc(ui.note.title)}"><div class="sheet col" style="align-items:stretch">
  <h2 style="color:var(--ink);font-size:24px">${esc(ui.note.title)}</h2><p>${esc(ui.note.text)}</p>${ui.note.more ? `<p class="muted">${esc(ui.note.more)}</p>` : ''}
  <button class="btn primary" data-act="note-ok">Got It</button></div></div>` : '');
const ask = (title, text, run) => { ui.ask = { title, text, run }; redraw(); };

const cropper = () => (ui.crop ? `<div class="modal" role="dialog" aria-label="Crop the photo"><div class="sheet col">
  <h2>Move And Zoom</h2><canvas id="cropcv" width="${CROP * 2}" height="${CROP * 2}" style="width:${CROP}px;height:${CROP}px"></canvas>
  <label class="col" style="gap:0;width:100%">Zoom<input type="range" min="1" max="4" step="0.01" value="${ui.crop.zoom}" data-zoom></label>
  <p class="muted">Drag the photo so the face sits inside the circle.</p>
  <div class="row" style="width:100%"><button class="btn grow" data-act="crop-cancel">Cancel</button><button class="btn primary grow" data-act="crop-save">Use Photo</button></div></div></div>` : '');

/* ---------- small pieces of markup ---------- */
const svg = (paths, extra = '') => `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" ${extra}>${paths.map((d) => `<path d="${d}"/>`).join('')}</svg>`;
const CAMERA = ['M4 6h10a2 2 0 0 1 2 2v1.5l4-2.5v10l-4-2.5V16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z'];
const BACK = ['M15 4l-8 8 8 8 1.6-1.6L10.2 12l6.4-6.4z'];
const head = (title, back, step) => `<div class="bar"><button class="btn icon" data-go="${back}" aria-label="Back">${svg(BACK)}</button><span class="step">${step || ''}</span><span style="width:48px"></span></div><h1>${title}</h1>`;
const toggle = (key, label, on, note) => `<button class="toggle" data-look-toggle="${key}" aria-pressed="${!!on}"><span>${label}${note ? `<br><span class="muted">${note}</span>` : ''}</span><span class="track"><i></i></span></button>`;
const chips = (attr, list, cur) => list.map((x) => `<button class="chip" data-${attr}="${esc(x.id ?? x)}" aria-pressed="${(x.id ?? x) === cur}">${esc(x.name ?? x)}</button>`).join('');
/** The colour a player is shown in: the team's colour in a team game, otherwise the player's own. */
const sideColor = (r, p, i) => (r.teams ? COLORS[(r.teamDefs[p.team] || r.teamDefs[0]).color] : COLORS[p.color] || COLORS[SOLO_COLORS[i % SOLO_COLORS.length]]);
const swatches = (attr, cur) => `<div class="sws">${Object.entries(COLORS).map(([n, c]) => `<button class="sw" style="background:${c}" data-${attr}="${n}" aria-pressed="${n === cur}" aria-label="${n}" title="${n}"></button>`).join('')}</div>`;
const frame = (look, inner = '') => `<div class="frame ${look.shape === 'tall' ? 'tall' : ''}" id="frame">${inner}<canvas id="cv" class="over" width="${size(look)[0]}" height="${size(look)[1]}"></canvas></div>`;
const message = () => (ui.msg ? `<p class="warn" role="status">${esc(ui.msg)}</p>` : '');

/* ---------- screens ---------- */
function home() {
  const rounds = [...S.rounds].sort((a, b) => b.created - a.created);
  return `<div class="bar"><span class="mark">ROUND<b>REEL</b></span>${gear()}</div>
  <div class="col"><h1>Film the round.<br>The video builds itself.</h1>
  <p class="muted">Record each shot, tap in the scores, and export one video with a scoreboard on it.</p></div>
  <button class="btn primary big" data-act="create">${svg(CAMERA)} Create A Video</button>
  ${message()}
  <div class="col"><h2>Your rounds</h2>
  ${rounds.length ? `<div class="card">${rounds.map((r) => `<div class="prow"><div class="grow"><b>${esc(formatName(r))}</b>, ${r.players.length} ${r.players.length === 1 ? 'player' : 'players'}<br>
    <span class="muted">${new Date(r.created).toLocaleDateString()} · ${r.done ? 'Finished' : 'On hole ' + holeNo(r, r.hole)} · ${r.clips.length} ${r.clips.length === 1 ? 'clip' : 'clips'}${roundSize(r) ? ' · ' + mb(roundSize(r)) : ''}</span></div>
    <button class="btn" data-act="open" data-id="${r.id}">${r.done ? 'Open' : 'Resume'}</button>
    <button class="btn ghost danger" data-act="del-round" data-id="${r.id}">Delete</button></div>`).join('')}</div>`
    : '<p class="note">No rounds yet. Your first one will show up here.</p>'}</div>
  <div class="note col" style="gap:6px"><b>Where your clips are</b><span>Clips are kept on this phone, in this browser's storage for Round Reel. Nothing is uploaded, and they are not in your Photos.</span>
    ${ui.store ? `<span>Round Reel is using <b>${mb(ui.store.usage)}</b>${ui.store.quota ? ' of about ' + mb(ui.store.quota) + ' this browser allows' : ''}.</span>` : ''}
    <span>Build and save your video within a few days of filming, then delete the round to get the space back. Adding this page to your Home Screen keeps the browser from clearing clips you have not opened in a while.</span></div>
  <p class="muted" style="text-align:center">Version ${VERSION}</p>${tabs('home')}`;
}

/* ---------- settings ---------- */
const GEAR = ['M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4z'];
const MIC = ['M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z'];
const gear = () => `<button class="gear" data-go="settings" aria-label="Settings">${svg(GEAR, 'width="26" height="26"')}</button>`;
/** The owner of this phone: who they are, their golf, and how they like the app. */
function profile() {
  const p = (S.profile = S.profile || {});
  if (p.name == null) p.name = '';
  if (!p.name && !p.named && S.account && S.account.name) p.name = S.account.name.slice(0, 16); // until you type your own, it is the name on your account
  if (p.hcp == null) p.hcp = ''; p.clubs = p.clubs || {}; if (!p.theme) p.theme = 'auto';
  return p;
}
const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  const t = profile().theme, dark = t === 'dark' || (t === 'auto' && darkQuery && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#0E1512' : '#FFFFFF';
}
if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', applyTheme);
/** Asks the site which version is newest, without the saved copy getting in the way. */
async function checkVersion() {
  try { const t = await (await fetch('sw.js?check=' + Date.now(), { cache: 'no-store' })).text(), m = t.match(/shell-v(\d+)/); ui.latest = m ? +m[1] : 0; } catch (e) { ui.latest = -1; }
  if (view() === 'settings') redraw();
}
function settings() {
  const p = profile(), a = S.account;
  if (ui.latest == null) { ui.latest = 0; checkVersion(); }
  const fold = (q, body, open) => `<details class="fold" ${open ? 'open' : ''}><summary>${esc(q)}</summary>${body}</details>`;
  const newer = ui.latest > VERSION;
  return `${head('Settings', 'home')}
  ${message()}
  <div class="col"><h2>Profile</h2><div class="card pad col">
    <label class="col" style="gap:4px">Your name, as it shows on the scoreboard<input type="text" data-prof="name" maxlength="16" autocapitalize="words" value="${esc(p.name)}" placeholder="Your name"></label>
    ${a ? `<div><span class="muted">Signed in as</span><br><b>${esc(a.email || a.name)}</b></div>` : ''}
    <div class="card"><button class="toggle" data-act="prof-fill" aria-pressed="${p.fill !== false}"><span>Put me in as Player 1<br><span class="muted">Every new round starts with your name and handicap</span></span><span class="track"><i></i></span></button></div></div></div>
  <div class="col"><h2>My Golf</h2><div class="card pad col">
    <label class="row"><span class="grow">Handicap<br><span class="muted">Whole number, 0 to 54. Leave empty if you do not have one.</span></span><input type="number" inputmode="numeric" min="0" max="54" data-prof="hcp" value="${esc(p.hcp)}" placeholder="None" style="width:96px;text-align:center"></label>
    <label class="col" style="gap:4px">Home course<input type="text" data-prof="course" maxlength="40" autocapitalize="words" value="${esc(p.course || '')}" placeholder="Where you play most"></label>
    <div class="col" style="gap:6px"><span>My clubs and how far I hit each, in yards</span>
      <div class="clubs">${CLUBS.map(([id, n, d]) => `<label><span>${n}</span><input type="number" inputmode="numeric" min="1" max="400" data-club="${id}" value="${esc(p.clubs[id] || '')}" placeholder="${d}" aria-label="${n} yards"></label>`).join('')}</div>
      <p class="muted">Leave a club empty if it is not in your bag. The grey numbers are only examples. Your handicap is used in games that play with handicaps. Club distances are saved for you now and are not shown in videos yet.</p></div></div></div>
  <div class="col"><h2>Microphone</h2><div class="card pad col">
    <div><b>${p.micId ? esc(p.micName || 'Chosen microphone') : 'Phone\u2019s Choice'}</b><br><span class="muted">${p.micId ? 'Used for every clip and voice recording. If it is not connected, the phone\u2019s own microphone is used.' : 'The phone picks. With an external microphone plugged in or paired, most phones switch to it by themselves.'}</span></div>
    ${ui.mics ? `<div class="opts"><button class="chip" data-mic="" aria-pressed="${!p.micId}">Phone\u2019s Choice</button>${ui.mics.map((m) => `<button class="chip" data-mic="${esc(m.id)}" aria-pressed="${p.micId === m.id}">${esc(m.name)}</button>`).join('')}</div>${ui.mics.length ? '' : '<p class="muted">No microphones were found.</p>'}` : ''}
    <button class="btn" data-act="mic-find">${ui.mics ? 'Look Again' : 'Find Microphones'}</button>
    <p class="muted">To use an external microphone, plug it in or pair it over Bluetooth first, then tap ${ui.mics ? 'Look Again' : 'Find Microphones'} and choose it. The phone will ask to use the microphone the first time.</p></div></div>
  <div class="col"><h2>Appearance</h2><div class="seg">${[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match Phone']].map(([id, n]) => `<button data-theme-pick="${id}" aria-pressed="${p.theme === id}">${n}</button>`).join('')}</div>
    <p class="muted">This changes the app only. The look of your videos is set in each layout.</p></div>
  <div class="col"><h2>New Rounds Start With</h2><div class="seg">${[9, 18].map((n) => `<button data-prof-holes="${n}" aria-pressed="${(p.holes === 9 ? 9 : 18) === n}">${n} Holes</button>`).join('')}</div></div>
  <div class="col"><h2>Version</h2><div class="card pad col">
    <div><b>Version ${VERSION}</b><br><span class="muted">${ui.updating ? esc(ui.updating) : ui.latest === -1 ? 'Could not check for a newer version. You may have no signal.' : newer ? 'Version ' + ui.latest + ' is ready.' : ui.latest ? 'You have the newest version.' : 'Checking for a newer version…'}</span></div>
    <button class="btn ${newer ? 'primary' : ''}" data-act="update-app" ${ui.updating ? 'disabled' : ''}>Update App</button>
    <p class="muted">Updating reloads the app with the newest version. Your rounds, clips and settings are not touched.</p></div>
    <div class="card">${CHANGES.map(([v, when, lines], i) => fold('Version ' + v + (v === VERSION ? ' (this one)' : ''), `<p class="muted">${esc(when)}</p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`, i === 0)).join('')}</div></div>
  <div class="col"><h2>Help Center</h2><div class="card">${HELP.map(([q, ps]) => fold(q, ps.map((t) => `<p>${esc(t)}</p>`).join(''))).join('')}</div></div>
  <div class="col"><h2>Storage</h2><div class="note col" style="gap:6px">${ui.store ? `<span>Round Reel is using <b>${mb(ui.store.usage)}</b>${ui.store.quota ? ' of about ' + mb(ui.store.quota) + ' this browser allows' : ''}.</span>` : ''}
    <span>${S.rounds.length} ${S.rounds.length === 1 ? 'round' : 'rounds'} and ${S.templates.length} ${S.templates.length === 1 ? 'layout' : 'layouts'} are saved on this phone. Delete a round on the Rounds tab to free space.</span></div></div>
  ${a ? '<div class="col"><h2>Account</h2><button class="btn" data-act="sign-out">Sign Out</button></div>' : ''}
  <p class="muted" style="text-align:center">Round Reel · Version ${VERSION}</p>`;
}

/* ---------- sign in ----------
 * Shown first when accounts are switched on and nobody has signed in on this phone. Once someone has,
 * the phone remembers them, so the app still opens on the course with no signal.
 */
const needLogin = () => cloudOn() && !S.account;
function login() {
  const A = (ui.auth = ui.auth || { mode: 'up', name: '', email: '', pw: '', msg: '' }), up = A.mode === 'up';
  const field = (label, input) => `<label class="field"><span>${label}</span>${input}</label>`;
  return `<div class="login">
  <div class="login-logo"><img src="icons/icon-512.png" width="112" height="112" alt="Round Reel">
    <span class="mark big">ROUND<b>REEL</b></span><span class="muted">Film the round. The video builds itself.</span></div>
  <p class="lead">${up ? 'Create your account to start filming.' : 'Welcome back. Sign in to keep going.'}</p>
  ${cloudOn() ? '' : '<p class="note">This is a preview of the sign in page. Accounts are not switched on yet, so nothing is sent.</p>'}
  <p class="warn" role="alert" ${A.msg ? '' : 'hidden'}>${esc(A.msg)}</p>
  <form class="login-form" data-auth novalidate>
    ${up ? field('Full Name', `<input type="text" name="name" autocomplete="name" autocapitalize="words" maxlength="60" value="${esc(A.name)}" placeholder="First and last name" required>`) : ''}
    ${field('Email', `<input type="email" name="email" inputmode="email" autocapitalize="off" autocomplete="username" value="${esc(A.email)}" placeholder="name@example.com" required>`)}
    ${field('Password', `<span class="passbox"><input type="${A.show ? 'text' : 'password'}" name="password" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="8" value="${esc(A.pw)}" ${up ? 'placeholder="At least 8 characters"' : ''} required><button type="button" class="btn ghost" data-act="auth-peek" aria-pressed="${!!A.show}">${A.show ? 'Hide' : 'Show'}</button></span>`)}
    <div class="seg" role="group" aria-label="What would you like to do?"><button type="button" data-authmode="up" aria-pressed="${up}">Create Account</button><button type="button" data-authmode="in" aria-pressed="${!up}">Sign In</button></div>
    <button class="btn primary big" type="submit" ${A.busy ? 'disabled' : ''}>${A.busy ? 'One moment…' : up ? 'Create Account' : 'Sign In'}</button>
  </form>
  ${cloudOn() ? '' : '<button class="btn ghost" data-go="home">Back To Round Reel</button>'}</div>`;
}
async function submitAuth() {
  const A = ui.auth, up = A.mode === 'up', name = A.name.trim(), email = A.email.trim();
  A.msg = up && name.split(/\s+/).filter(Boolean).length < 2 ? 'Enter your full name, first and last.'
    : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Enter your email address.'
    : A.pw.length < 8 ? 'Your password needs at least 8 characters.' : '';
  if (A.msg) return redraw();
  if (!cloudOn()) { A.msg = 'Accounts are not switched on yet. This page is a preview.'; return redraw(); }
  A.busy = true; redraw();
  try { S.account = up ? await signUp(name, email, A.pw) : await signIn(email, A.pw); if (!S.account.name) S.account.name = name; ui.auth = null; save(); return go('home'); }
  catch (e) { A.msg = explain(e); }
  A.busy = false; redraw();
}

/* The three home tabs: rounds you film, layouts you design, and the studio where videos are built. */
const TABS = [['home', 'Rounds', ['M4 20V4h2v1l10 3.5L6 12v8z']], ['layouts', 'Layouts', ['M3 5h18v14H3zm2 2v10h14V7zm8 1h5v4h-5z']], ['studios', 'Studio', ['M4 5h16v14H4zm2 2v10h12V7zm4 2 5 3-5 3z']]];
const tabs = (cur) => `<nav class="tabs" aria-label="Sections">${TABS.map(([id, n, ic]) => `<button data-go="${id}" aria-current="${cur === id ? 'page' : 'false'}">${svg(ic)}<span>${n}</span></button>`).join('')}</nav>`;
const clone = (x) => JSON.parse(JSON.stringify(x));
const fullLook = (k) => ({ ...DEFAULT_LOOK, ...clone(k || {}), tracer: false });
const sameLook = (x, y) => { x = fullLook(x); y = fullLook(y); return Object.keys({ ...x, ...y }).every((key) => JSON.stringify(x[key]) === JSON.stringify(y[key])); };
/** Saves a layout under a name. The same name, or the layout being edited, is replaced. */
function keepTpl(name, look, id) {
  const k = fullLook(look); if (k.music && k.music.track === 'own') k.music = { ...k.music, track: DEFAULT_MUSIC.track }; // a music file belongs to one round
  name = String(name || '').trim().slice(0, 24) || 'Layout ' + (S.templates.length + 1);
  let t = S.templates.find((x) => (id ? x.id === id : x.name.toLowerCase() === name.toLowerCase()));
  if (t) { t.name = name; t.look = k; } else { t = { id: 't' + Date.now().toString(36), name, look: k }; S.templates.push(t); }
  return t;
}
function newDraft() {
  const me = profile(), d = newRound({ holes: me.holes === 9 ? 9 : 18 }); d.players.forEach((p) => { p.name = ''; }); d.teamDefs.forEach((t) => { t.name = ''; });
  if (me.fill !== false) { // Player 1 is whoever owns the phone, with their handicap ready for any game that uses one
    if (me.name.trim()) d.players[0].name = me.name.trim().slice(0, 16);
    if (me.hcp !== '' && me.hcp != null) d.players[0].hcp = Math.max(0, Math.min(54, Math.round(+me.hcp) || 0));
  }
  d.look = lastLook(); d.photos = {}; return d;
}
const lookLine = (k) => [k.style, k.shape === 'tall' ? 'Portrait' : 'Landscape', k.theme + ' board', musicOf(k).on ? 'Music on' : 'No music'].join(' · ');

function layouts() {
  return `<div class="bar"><span class="mark">ROUND<b>REEL</b></span>${gear()}</div>
  <div class="col"><h1>Layouts</h1>
  <p class="muted">A layout is a saved look for your video: the scoreboard, colors, cards and music. Design it once, name it, and use it for any round.</p></div>
  <button class="btn primary big" data-act="tpl-new">New Layout</button>
  ${message()}
  <div class="col"><h2>Your Layouts</h2>
  ${S.templates.length ? S.templates.map((t) => { const k = fullLook(t.look), tall = k.shape === 'tall'; return `<div class="card pad col">
    <div class="row" style="align-items:flex-start"><canvas class="mini ${tall ? 'tall' : ''}" data-mini="${t.id}" width="${tall ? 270 : 480}" height="${tall ? 480 : 270}"></canvas>
      <div class="grow"><b>${esc(t.name)}</b><br><span class="muted">${esc(lookLine(k))}</span></div></div>
    <div class="row wrap"><button class="btn primary grow" data-act="tpl-use" data-id="${t.id}">Use For A New Video</button><button class="btn" data-act="tpl-edit" data-id="${t.id}">Edit</button><button class="btn ghost danger" data-act="tpl-del" data-id="${t.id}">Delete</button></div></div>`; }).join('')
    : '<p class="note">No layouts saved yet. Tap New Layout to design one, or save the layout of a video while you set it up.</p>'}</div>${tabs('layouts')}`;
}

function studios() {
  const rounds = [...S.rounds].filter((r) => r.clips.length).sort((a, b) => b.created - a.created);
  return `<div class="bar"><span class="mark">ROUND<b>REEL</b></span>${gear()}</div>
  <div class="col"><h1>Studio</h1>
  <p class="muted">Open any round to trim clips, fix scores, set the music and build the finished video to save to your phone.</p></div>
  ${message()}
  <div class="col"><h2>Rounds With Clips</h2>
  ${rounds.length ? `<div class="card">${rounds.map((r) => { const len = timeline(r, lookOf(r)).reduce((s, x) => s + x.len, 0); return `<div class="prow"><div class="grow"><b>${esc(formatName(r))}</b>, ${esc(r.players.map((p) => p.name).join(', '))}<br>
    <span class="muted">${new Date(r.created).toLocaleDateString()} · ${r.done ? 'Finished' : 'Still playing, hole ' + holeNo(r, r.hole)} · ${r.clips.length} ${r.clips.length === 1 ? 'clip' : 'clips'} · about ${time(len)}</span></div>
    <button class="btn" data-act="studio-open" data-id="${r.id}">Open</button></div>`; }).join('')}</div>`
    : '<p class="note">Nothing to edit yet. Once a round has a clip, it shows up here.</p>'}</div>${tabs('studios')}`;
}

function players() {
  const r = S.draft; if (!r) return go('home'), '';
  const f = rules(r), c = r.custom;
  return `${head('Format And Players', 'home', 'Step 1 of 2')}
  <div class="col"><h2>Format</h2><div class="opts">${chips('format', FORMATS, r.format)}</div><p class="muted">${esc(f.note)}</p></div>
  ${r.format === 'custom' && c ? `<div class="card pad col"><h2>Design Your Game</h2>
    <label class="col" style="gap:4px">Name<input type="text" data-custom-name maxlength="22" value="${esc(c.name)}"></label>
    <div class="col" style="gap:6px"><span>How it is scored</span><div class="opts">${chips('cscore', SCORINGS, c.score)}</div><p class="muted">${SCORINGS.find((x) => x.id === c.score).note}</p></div>
    ${c.score === 'points' ? `<div class="col" style="gap:6px"><span>Points for each result</span><div class="card">${POINT_ROWS.map(([k, n]) => `<div class="prow"><span class="grow">${n}</span>
      <button class="stepper" data-cpoint="${k}" data-d="-1" aria-label="One less point for ${n}">−</button><span class="num">${String(c.points[k]).replace('-', '−')}</span>
      <button class="stepper" data-cpoint="${k}" data-d="1" aria-label="One more point for ${n}">+</button></div>`).join('')}</div></div>` : ''}
    ${c.score === 'skins' ? `<div class="card"><button class="toggle" data-act="ccarry" aria-pressed="${c.carry !== false}"><span>Tied holes carry over<br><span class="muted">Off means a tied hole is worth nothing</span></span><span class="track"><i></i></span></button></div>` : ''}
    <div class="col" style="gap:6px"><span>How a team scores a hole</span><div class="opts">${chips('ccount', COUNTS, c.count)}</div><p class="muted">${COUNTS.find((x) => x.id === c.count).note}${r.teams ? '' : ' This only matters when you play in teams.'}</p></div></div>` : ''}
  <div class="col"><h2>Holes</h2><div class="seg">${[9, 18].map((n) => `<button data-holes="${n}" aria-pressed="${r.holes === n}">${n} Holes</button>`).join('')}</div></div>
  ${coursePanel(r)}
  <div class="col"><h2>Sides</h2><div class="seg"><button data-teams="0" aria-pressed="${!r.teams}">Solo</button><button data-teams="1" aria-pressed="${r.teams}">Teams</button></div>${TEAM_FORMATS.includes(r.format) ? `<p class="muted">${r.teams ? esc(FORMATS.find((x) => x.id === r.format).name) + ' is a team game, so this is set to Teams.' : esc(FORMATS.find((x) => x.id === r.format).name) + ' is normally played in teams.'}</p>` : ''}</div>
  ${r.teams ? `<div class="col"><h2>Teams</h2>${r.teamDefs.map((t, i) => `<div class="card pad col"><div class="row"><span class="dot" style="background:${COLORS[t.color]}"></span>
    <input type="text" aria-label="Team ${i + 1} name" value="${esc(t.name)}" placeholder="${esc(tName(t))}" data-team-name="${i}" maxlength="18">
    ${r.teamDefs.length > 2 ? `<button class="btn ghost danger" data-act="del-team" data-i="${i}">Remove</button>` : ''}</div>
    ${swatches('team-color-' + i, t.color)}</div>`).join('')}
    ${r.teamDefs.length < 6 ? '<button class="btn" data-act="add-team">Add A Team</button>' : ''}</div>` : ''}
  <div class="col"><h2>Players, ${r.players.length} of 12</h2><div class="card">${r.players.map((p, i) => `<div class="prow">
    <label class="av photo ${r.photos && r.photos[p.id] ? 'has' : ''}" style="box-shadow:0 0 0 3px ${sideColor(r, p, i)};${r.photos && r.photos[p.id] ? `background-image:url(${r.photos[p.id]})` : ''}" title="Add a photo">
      ${r.photos && r.photos[p.id] ? '' : svg(['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0z'])}<input type="file" accept="image/*" data-photo="${p.id}" aria-label="Photo for ${esc(pName(p, i))}"></label>
    <input type="text" class="grow" aria-label="Player ${i + 1} name" value="${esc(p.name)}" placeholder="Player ${i + 1}" autocapitalize="words" data-player-name="${i}" maxlength="16">
    ${r.teams ? `<select aria-label="Team for ${esc(pName(p, i))}" data-player-team="${i}" style="width:auto;max-width:120px">${r.teamDefs.map((t, j) => `<option value="${j}" ${p.team === j ? 'selected' : ''}>${esc(tName(t))}</option>`).join('')}</select>` : ''}
    ${r.teams ? '' : `<button class="sw" style="background:${sideColor(r, p, i)}" data-act="pcolor" data-i="${i}" aria-expanded="${ui.pcolor === i}" aria-label="Color for ${esc(pName(p, i))}" title="Change color"></button>`}
    ${r.players.length > 1 ? `<button class="btn ghost danger" data-act="del-player" data-i="${i}" aria-label="Remove ${esc(pName(p, i))}">✕</button>` : ''}</div>
    ${!r.teams && ui.pcolor === i ? `<div class="pad col" style="gap:8px;border-top:1px solid var(--line)"><span class="muted">Color for ${esc(pName(p, i))}</span>${swatches('player-color-' + i, p.color || SOLO_COLORS[i % SOLO_COLORS.length])}</div>` : ''}`).join('')}</div>
    ${r.players.length < 12 ? '<button class="btn" data-act="add-player">Add A Player</button>' : ''}
    <p class="muted">Tap a circle to pick from your photo library or take a new photo, then move and zoom it to fit. Photos can show on the scoreboard and on the opening and final cards. ${r.teams ? 'The ring round each photo is the color of that player\u2019s team.' : 'Tap a color dot to choose that player\u2019s color.'}</p>
    ${Object.keys(r.photos || {}).length ? `<div class="row wrap">${r.players.map((p, i) => (r.photos[p.id] ? `<button class="btn ghost danger" data-act="del-photo" data-id="${p.id}">Remove ${esc(pName(p, i))}'s photo</button>` : '')).join('')}</div>` : ''}</div>
  ${hcpPanel(r)}
  <button class="btn primary big" data-go="look">Next: Video Layout</button>`;
}

/** A course name short enough for the scoreboard label: "Pebble Beach Golf Links" becomes "Pebble Beach". */
function shortCourse(name) {
  let s = name.trim().replace(/\s+(golf\s+(course|club|links|resort)|country\s+club|golf|g\.?c\.?)$/i, '');
  while (s.length > 22 && s.includes(' ')) s = s.slice(0, s.lastIndexOf(' '));
  return s.slice(0, 22);
}
const teeChips = (tees, holes, n, on, attr) => `<div class="opts">${tees.map((t) => `<button class="chip" ${attr}="${esc(t.key)}" aria-pressed="${on === t.key}">${esc(t.name)}<br><span class="tally">${holes.slice(0, n).reduce((a, h) => a + (h.yards[t.key] || 0), 0).toLocaleString()} yards</span></button>`).join('')}</div>`;
/** This round's holes, each one open to correction: par, distance and hole handicap. */
function holeEditor(r) {
  const n = r.holes, edits = courseEdits(r), card = r.course && r.course.card;
  const off = (h, k) => { const c = card && card.holes[holeNo(r, h) - 1]; if (!c) return false; return k === 'par' ? r.pars[h] !== c.par : k === 'yards' ? (r.yards[h] || 0) !== (c.yards[r.course.teeKey] || 0) : ((r.si || {})[h] || 0) !== (c.si || 0); };
  return `<div class="col" style="gap:8px"><table class="scard edit"><thead><tr><th>Hole</th><th>Par</th><th>Yards</th><th>Hcp</th></tr></thead><tbody>
    ${Array.from({ length: n }, (_, h) => `<tr><td>${holeNo(r, h)}</td>
      <td><select data-ch="par" data-h="${h}" aria-label="Par for hole ${holeNo(r, h)}" class="${off(h, 'par') ? 'changed' : ''}">${[3, 4, 5, 6].map((p) => `<option ${r.pars[h] === p ? 'selected' : ''}>${p}</option>`).join('')}</select></td>
      <td><input type="number" inputmode="numeric" min="1" max="999" data-ch="yards" data-h="${h}" aria-label="Yards for hole ${holeNo(r, h)}" value="${r.yards[h] || ''}" class="${off(h, 'yards') ? 'changed' : ''}"></td>
      <td><input type="number" inputmode="numeric" min="1" max="18" data-ch="si" data-h="${h}" aria-label="Handicap for hole ${holeNo(r, h)}" value="${(r.si || {})[h] || ''}" class="${off(h, 'si') ? 'changed' : ''}"></td></tr>`).join('')}
    <tr class="sub"><td>Total</td><td id="edpar">${r.pars.slice(0, n).reduce((a, b) => a + b, 0)}</td><td id="edyds">${Object.entries(r.yards).filter(([h]) => +h < n).reduce((a, [, y]) => a + y, 0).toLocaleString()}</td><td></td></tr></tbody></table>
    ${card ? `<p class="muted">${edits ? edits + (edits === 1 ? ' hole is' : ' holes are') + ' different from the course\u2019s own scorecard. Changed boxes have a gold edge.' : 'Everything matches the course\u2019s own scorecard. Change any box that is wrong.'}</p>` : '<p class="muted">Hcp is the hole handicap printed on the scorecard, where 1 is the hardest hole. Leave anything blank that you do not know.</p>'}
    <div class="row">${card && edits ? '<button class="btn grow" data-act="course-reset">Put The Course\u2019s Numbers Back</button>' : ''}<button class="btn primary grow" data-act="card-edit">Done</button></div></div>`;
}
/** Pick the course and tees, and the pars, yardages and hole handicaps fill themselves in. Anything filled in can be corrected. */
function coursePanel(r) {
  const c = ui.course || {}, sum = (a, n) => a.slice(0, n).reduce((x, y) => x + y, 0), credit = '<p class="muted">Course data from OpenGolfAPI, © OpenStreetMap contributors.</p>';
  const where = (x) => [x.city, x.state].filter(Boolean).join(', ');
  const startPick = `<label class="row"><span class="grow">Starting hole<br><span class="muted">The hole you tee off on first</span></span><select data-start aria-label="Starting hole" style="width:96px">${Array.from({ length: r.course && r.course.count <= 9 && !c.view ? 9 : c.view && c.view.holes.length <= 9 ? 9 : 18 }, (_, i) => `<option value="${i}" ${(r.start || 0) === i ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>`;
  if (c.view && c.open) { // one course, before using it: only what has to be chosen
    const v = c.view, tk = c.viewTee || (v.tees[0] && v.tees[0].key) || '';
    return `<div class="col"><h2>Course</h2><div class="card pad col">
      <div><b style="font-size:18px">${esc(v.name)}</b><br><span class="muted">${esc(v.address || where(v))}</span></div>
      ${v.tees.length ? `<div class="col" style="gap:6px"><span>Which tees are you playing?</span>${teeChips(v.tees, v.holes, v.holes.length, tk, 'data-vtee')}</div>` : '<p class="note">This course has no tee distances in the database. Par will still fill in.</p>'}
      ${startPick}
      <button class="btn primary big" data-act="course-use">Use This Course</button>
      <button class="btn ghost" data-act="course-back">Back To Results</button></div>${credit}</div>`;
  }
  if (r.course && !c.open) {
    const card = r.course.card, edits = courseEdits(r), first = holeNo(r, 0), yd = r.yards[0];
    return `<div class="col"><h2>Course</h2><div class="card pad col"><div><b>${esc(r.course.name)}</b><br><span class="muted">${esc(r.course.address || where(r.course))}</span></div>
      ${card && card.tees.length > 1 ? `<div class="col" style="gap:6px"><span>Tees</span>${teeChips(card.tees, card.holes, card.holes.length, r.course.teeKey, 'data-tee')}</div>` : ''}
      ${startPick}
      <p class="note">Your video starts on <b>hole ${first}</b>, par ${r.pars[0]}${yd ? ', ' + yd + ' yards' : ''}${r.course.tee ? ' from the ' + esc(r.course.tee) + ' tees' : ''}. The par and distance of each hole go on the video scoreboard by themselves.</p>
      ${c.edit ? holeEditor(r) : `<button class="btn ghost" data-act="card-edit">Something wrong? Fix a hole${edits ? ' (' + edits + ' changed)' : ''}</button>`}
      <div class="row"><button class="btn grow" data-act="course-open">Change Course</button><button class="btn ghost danger" data-act="course-clear">Remove</button></div></div>${credit}</div>`;
  }
  return `<div class="col"><h2>Course</h2><div class="card pad col">
    <div class="row"><input type="text" data-course-q value="${esc(c.q || '')}" placeholder="Course name" aria-label="Course name" enterkeyhint="search" autocapitalize="words"><button class="btn" data-act="course-search" ${c.busy ? 'disabled' : ''}>Search</button></div>
    <button class="btn" data-act="course-near" ${c.busy ? 'disabled' : ''}>Find Courses Near Me</button>
    ${c.busy ? `<p class="muted">${esc(c.busy)}</p>` : ''}${c.err ? `<p class="warn">${esc(c.err)}</p>` : ''}
    ${c.results ? (c.results.length ? `<div class="card">${c.results.map((x) => `<button class="prow pick" data-act="course-view" data-id="${esc(x.id)}" ${c.busy ? 'disabled' : ''}><span class="grow"><b>${esc(x.name)}</b><br><span class="muted">${esc([where(x), x.kind, x.holes ? x.holes + ' holes' : '', x.par ? 'Par ' + x.par : '', x.miles != null ? x.miles.toFixed(1) + ' mi away' : ''].filter(Boolean).join(' · '))}</span></span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div><p class="muted">Tap your course, then pick your tees.</p>` : '<p class="note">No courses found. Try part of the name, or skip this and enter each hole by hand.</p>') : ''}
    ${r.course ? '<button class="btn ghost" data-act="course-close">Keep ' + esc(r.course.name) + '</button>' : ''}
    ${!r.course && c.edit ? holeEditor(r) : ''}
    ${!r.course && !c.edit ? '<button class="btn ghost" data-act="card-edit">Enter The Holes By Hand</button>' : ''}
    ${r.course ? '' : startPick}
    <p class="muted">Optional. Pick your course and the par and distance of every hole go on the video scoreboard by themselves. It covers most courses in the United States and needs a signal.</p></div></div>`;
}

/** Handicaps: a switch, a number for each player, and the choice of how the strokes are used. */
function hcpPanel(r) {
  const on = !!(r.hcp && r.hcp.on), mode = hcpMode(r), fn = FORMATS.find((x) => x.id === r.format).name;
  if (!hcpAllowed(r)) return `<div class="col"><h2>Handicaps</h2><p class="note">${esc(fn)} is played with one ball per team, so handicaps are not used in it.</p></div>`;
  const given = r.players.map((p, i) => [pName(p, i), strokesGiven(r, p.id)]).filter((x) => x[1] > 0);
  return `<div class="col"><h2>Handicaps</h2><div class="card"><button class="toggle" data-act="hcp-on" aria-pressed="${on}"><span>Use handicaps<br><span class="muted">Players with a higher handicap get strokes back</span></span><span class="track"><i></i></span></button></div>
  ${on ? `<div class="card">${r.players.map((p, i) => `<div class="prow"><span class="dot" style="background:${sideColor(r, p, i)}"></span><span class="grow"><b>${esc(pName(p, i))}</b></span>
      <input type="number" inputmode="numeric" min="0" max="54" step="1" data-hcp="${i}" value="${p.hcp || ''}" placeholder="0" aria-label="Handicap for ${esc(pName(p, i))}" style="width:84px"></div>`).join('')}</div>
    <div class="seg"><button data-hcpmode="start" aria-pressed="${mode === 'start'}" ${hcpStartOk(r) ? '' : 'disabled'}>Head Start</button><button data-hcpmode="holes" aria-pressed="${mode === 'holes'}">Stroke Holes</button></div>
    <p class="muted">${mode === 'start' ? 'Head Start takes the strokes off before the first tee. A 10 handicap playing a 5 starts the round 5 under.' : 'Stroke Holes takes one stroke off on the hardest holes, using the hole handicap printed on the scorecard. You enter that number for each hole while you film.'}${hcpStartOk(r) ? '' : ' Head Start is only for games where every score counts, so ' + esc(fn) + (r.teams ? ' in teams' : '') + ' uses Stroke Holes.'}</p>
    <p class="muted">Strokes are worked out against the best player in the group${r.holes === 9 ? ', and halved for 9 holes' : ''}. ${given.length ? given.map(([n, s]) => `<b>${esc(n)} gets ${s}</b>`).join(', ') + '.' : 'Enter the handicaps to see who gets strokes.'}</p>` : ''}</div>`;
}

function lookScreen() {
  const tpl = view() === 'layout', r = tpl ? S.tdraft : S.draft; if (!r) return go(tpl ? 'layouts' : 'home'), '';
  const k = r.look;
  return `${tpl ? head(r.tplId ? 'Edit Layout' : 'New Layout', 'layouts', 'Layouts') : head('Video Layout', 'players', 'Step 2 of 2')}
  <div class="sticky col">${frame(k)}
  <div class="seg">${[['intro', 'Opening'], ['play', 'Play'], ['recap', 'Hole End'], ['final', 'Final'], ['winner', 'Winner']].map(([id, n]) => `<button style="font-size:14px;padding:0 2px" data-preview="${id}" aria-pressed="${ui.preview === id}">${n}</button>`).join('')}</div></div>
  ${tpl ? `<div class="col"><h2>Layout Name</h2><input type="text" data-tpl-name maxlength="24" value="${esc(r.tplName || '')}" placeholder="For example, Saturday Skins" aria-label="Layout name"></div>`
    : S.templates.length ? `<div class="col"><h2>Saved Layouts</h2><div class="opts">${S.templates.map((t) => `<button class="chip" data-use-tpl="${t.id}" aria-pressed="${sameLook(t.look, k)}">${esc(t.name)}</button>`).join('')}</div><p class="muted">Tap one to use it. You can still change anything below for this video.</p></div>` : ''}
  <div class="col"><h2>Video Orientation</h2><div class="seg"><button data-look-shape="wide" aria-pressed="${k.shape !== 'tall'}">Landscape 16:9</button><button data-look-shape="tall" aria-pressed="${k.shape === 'tall'}">Portrait 9:16</button></div><p class="muted">${k.shape === 'tall' ? 'Portrait is the vertical shape used by Reels, TikTok and Shorts.' : 'Landscape is the horizontal shape used by YouTube and TVs.'}</p></div>
  <div class="col"><h2>Scoreboard style</h2><div class="opts">${chips('look-style', ['Broadcast', 'Ticker', 'Classic', 'Minimal'], k.style)}</div></div>
  <div class="col"><h2>Position</h2><div class="card corners">${[['tl', 'top:8px;left:8px', 'Top left'], ['tr', 'top:8px;right:8px', 'Top right'], ['bl', 'bottom:8px;left:8px', 'Bottom left'], ['br', 'bottom:8px;right:8px', 'Bottom right']].map(([c, pos, n]) => `<button data-look-corner="${c}" aria-pressed="${k.corner === c}" aria-label="${n}"><i style="${pos}"></i></button>`).join('')}</div></div>
  <div class="col"><h2>Scoreboard Background</h2><div class="seg"><button data-glass="0" aria-pressed="${!k.glass}">Solid</button><button data-glass="1" aria-pressed="${!!k.glass}">See-through</button></div>
    <p class="muted">See-through lets the course show behind the scoreboard and the end of hole card.</p></div>
  <div class="col"><h2>Opening Card</h2><div class="seg"><button data-intro-bg="card" aria-pressed="${k.introBg !== 'clip'}">Plain Card</button><button data-intro-bg="clip" aria-pressed="${k.introBg === 'clip'}">Over Your Intro Video</button></div>
    <p class="muted">${k.introBg === 'clip' ? 'The opening card plays over the start of the intro you film before hole 1, then fades away. If you do not film an intro, the plain card is used.' : 'The opening card plays on a plain background in the board color.'}</p></div>
  <div class="col"><h2>Final Scorecard</h2><div class="seg"><button data-final-bg="color" aria-pressed="${k.finalBg !== 'clip'}">Plain Color</button><button data-final-bg="clip" aria-pressed="${k.finalBg === 'clip'}">Over A Closing Video</button></div>
    <p class="muted">${k.finalBg === 'clip' ? 'When the round is finished you can film a closing video, such as a view of the course, and the final scorecard and winner card play over it. If you do not film one, the plain color is used.' : 'The full scorecard plays first, then the winner card ends the video. Both are on a plain background in the board color.'}</p></div>
  <div class="col"><h2>Board color</h2>${swatches('look-theme', k.theme)}</div>
  <div class="col"><h2>Accent color</h2>${swatches('look-accent', k.accent)}</div>
  <div class="col"><h2>Lettering</h2><div class="opts">${Object.keys(FONTS).map((n) => `<button class="chip" style="font-family:${FONTS[n].replace(/"/g, "'")}" data-look-font="${n}" aria-pressed="${k.font === n}">${n}</button>`).join('')}</div></div>
  <div class="col"><h2>Icon</h2><div class="row wrap icons">${ICON_NAMES.map((n) => `<button data-look-icon="${n}" aria-pressed="${k.icon === n}" aria-label="${n}">${n === 'None' ? 'None' : svg(iconPaths(n))}</button>`).join('')}</div></div>
  <div class="col"><h2>Label</h2><input type="text" data-look-label maxlength="22" value="${esc(k.label)}" placeholder="Course or event name, optional" aria-label="Label"></div>
  <div class="col"><h2>Show on the video</h2><div class="card">
    ${toggle('full', 'Full size scoreboard', k.full, 'Off makes the board smaller')}
    ${toggle('par', 'Par for the hole', k.par)}${toggle('dist', 'Yardage', k.dist)}${toggle('shots', 'Shot counter', k.shots)}
    ${toggle('recap', 'Full scorecard after each hole', k.recap, 'The board grows to the middle of the screen')}
    ${k.recap ? `<div class="pad col" style="border-top:1px solid var(--line)"><span>Behind the scorecard, between holes</span>
      <div class="seg"><button data-between="replay" aria-pressed="${k.between !== 'photo'}">Replay Last Shot</button><button data-between="photo" aria-pressed="${k.between === 'photo'}">Your Photos</button></div>
      ${k.between === 'photo' && tpl ? '<p class="muted">Photos are added when you set up a round, since they belong to that day.</p>' : k.between === 'photo' ? `<div class="thumbs">${(r.bgs || []).map((id, i) => `<button class="thumb" data-act="del-bg" data-id="${id}" aria-label="Remove photo ${i + 1}" style="background-image:url(${bgOf(id).url})"><span>✕</span></button>`).join('')}
        <label class="btn">Add Photos<input type="file" accept="image/*" multiple data-bgs></label></div>
        <p class="muted">${(r.bgs || []).length ? 'Photos take turns, one per hole, in this order. Tap a photo to remove it.' : 'Add course or group photos. Until you add one, the replay is used.'}</p>`
    : '<p class="muted">The last shot of the hole plays again behind the scorecard.</p>'}</div>` : ''}
    ${toggle('photoBoard', 'Player photos on the scoreboard', k.photoBoard)}
    ${toggle('photoCards', 'Player photos on the cards', k.photoCards)}
    ${toggle('tracer', 'Ball tracer', k.tracer, 'You draw each shot\u2019s path in the studio')}
    ${toggle('captions', 'Captions', k.captions, 'What is said shows as words on the video. They are written in the studio')}</div></div>
  <div class="col"><h2>Clips Filmed The Other Way</h2><div class="seg"><button data-fit="fill" aria-pressed="${k.fit !== 'fit'}">Fill The Screen</button><button data-fit="fit" aria-pressed="${k.fit === 'fit'}">Show Whole Clip</button></div>
    <p class="muted">${k.fit === 'fit' ? 'A clip filmed ' + (k.shape === 'tall' ? 'sideways' : 'upright') + ' is shown whole, with soft blurred edges filling the rest.' : 'A clip filmed ' + (k.shape === 'tall' ? 'sideways' : 'upright') + ' is zoomed in to fill the screen, so its edges are cut off.'} Clips filmed the right way round are not affected.</p></div>
  <div class="col"><h2>Music</h2>${musicPanel(r, k, tpl)}</div>
  ${tpl ? `${message()}<button class="btn primary big" data-act="tpl-save">Save Layout</button>`
    : `<div class="card pad col"><h2>Save This Layout</h2><div class="row"><input type="text" data-save-name maxlength="24" value="${esc(ui.saveName || '')}" placeholder="Name, for example Saturday Skins" aria-label="Name for this layout"><button class="btn" data-act="tpl-keep">Save</button></div>
    <p class="muted">Optional. A saved layout goes on the Layouts tab and can be reused for any round.</p></div>
  ${message()}
  <button class="btn primary big" data-act="start">${svg(CAMERA)} Start Filming</button>`}`;
}

function scoreEntry(r, h) {
  // In a team game with a score per player, show which ball counts and what the team makes on the hole.
  const R = rules(r), teamGame = r.teams && !teamEntry(r), S = teamGame ? sides(r) : [];
  const counts = (id, v) => { const s = S.find((x) => x.members.some((p) => p.id === id)); return s && s.members.length > 1 && R.count !== 'total' && net(r, h, id) === sideHole(r, s, h); };
  const sum = teamGame ? `<p class="muted">${R.count === 'total' ? 'Every score on the team is added together.' : 'The lowest score on each team is the one that counts.'} This hole: ${S.map((s) => `<b>${esc(s.name)} ${sideHole(r, s, h)}</b> (${fmtPar(sideHole(r, s, h) - sidePar(r, s, h))})`).join(', ')}.</p>` : '';
  return `<div class="card">${units(r).map((u) => { const v = got(r, h, u.id); return `<div class="prow"><span class="dot" style="background:${u.color}"></span>
    <div class="grow"><b>${esc(u.name)}</b><br><span class="muted">${scoreWord(v - parOf(r, h))}${strokesOnHole(r, u.id, h) ? ` · ${strokesOnHole(r, u.id, h) === 1 ? 'a stroke' : strokesOnHole(r, u.id, h) + ' strokes'} back, net ${net(r, h, u.id)}` : ''}${counts(u.id, v) ? ' · <b class="now">Counts</b>' : ''}</span></div>
    <button class="stepper" data-score="${esc(u.id)}" data-d="-1" data-h="${h}" aria-label="One less for ${esc(u.name)}">−</button><span class="num">${v}</span>
    <button class="stepper" data-score="${esc(u.id)}" data-d="1" data-h="${h}" aria-label="One more for ${esc(u.name)}">+</button></div>`; }).join('')}</div>${sum}`;
}

function film() {
  const r = round(); if (!r) return go('home'), '';
  if (r.done && !ui.outro) return go('final'), '';
  const k = lookOf(r), h = r.hole, n = r.clips.filter((c) => c.h === h).length, lastHole = h === r.holes - 1;
  const camOn = cam.cameraOpen();
  const micOn = cam.micOnly(), voiceOk = ui.outro || (r.stage === 'intro' && ui.side); // voice only is for the intro and the closing
  const top = `<div class="bar"><button class="btn icon" data-go="home" aria-label="Back to home">${svg(BACK)}</button><span class="step">${r.stage === 'intro' ? 'Opening' : 'Hole ' + holeNo(r, h) + ' of ' + r.holes}</span><button class="btn ghost" data-go="studio">Studio</button></div>`;
  const fr = `<div class="sticky">${frame(k, `<canvas id="camcv" width="${size(k)[0]}" height="${size(k)[1]}"></canvas>${micOn && voiceOk ? `<div class="msg">${svg(MIC, 'width="40" height="40"')}<br>Voice only. ${ui.outro ? 'The final scorecard' : 'The opening card'} shows while you talk.</div>` : ''}${camOn || (r.stage !== 'play' && !ui.side) ? '' : `<div class="msg">${cam.cameraSupported() ? 'The camera is off.' : 'This browser cannot use the camera here. Use Upload Video instead.'}</div>`}${counting() ? `<div class="count" id="count" aria-live="off">${countLeft()}</div>` : ''}<div class="badge ${cam.recording() ? 'on' : ''}" id="badge" ${cam.recording() ? '' : 'hidden'}><i></i><span>${cam.recording() ? 'REC ' + time(cam.elapsed()) : ''}</span></div>`)}</div>`;
  // The camera controls, shared by golf shots, the filmed intro and extras.
  const turn = '';
  const recorder = (label) => `${message()}${turn}
  <div class="row between"><div class="col" style="gap:2px"><b>${label}</b><span class="muted" id="caminfo">${ui.busy || (micOn ? 'Microphone is on. No picture is recorded.' : camOn ? camLine() : '')}${camOn && profile().micId && cam.micName() ? '<br>Sound from ' + esc(cam.micName()) : ''}</span></div>
    ${camOn ? `<button class="recbtn" id="rec" data-act="rec" aria-pressed="${cam.recording() || counting()}" aria-label="${cam.recording() ? 'Stop recording' : counting() ? 'Cancel the start timer' : 'Record'}"><i></i></button>` : cam.cameraSupported() ? '<button class="btn primary" data-act="camera">Turn On Camera</button>' : ''}</div>
  ${voiceOk && cam.cameraSupported() && !cam.recording() && !counting() ? (micOn ? '<button class="btn" data-act="camera">Switch To Camera</button>' : `<button class="btn" data-act="mic">${svg(MIC)} ${camOn ? 'Switch To Voice Only' : 'Record Voice Only'}</button>`) : ''}
  ${ui.lastClip && ui.lastClip.at === spot(r) && !cam.recording() && !counting() && r.clips.some((c) => c.id === ui.lastClip.id) ? `<div class="note row between"><span><b>Saved.</b> Not happy with it?</span><button class="btn" data-act="redo">Redo</button></div>` : ''}
  ${camOn && !micOn ? `<label class="col" style="gap:0"><span class="row between"><b>Zoom</b><span class="muted" id="zoomval">${(ui.zoom || 1).toFixed(1)}×</span></span>
    <input type="range" min="1" max="4" step="0.1" value="${ui.zoom || 1}" data-camzoom aria-label="Zoom" ${cam.recording() ? 'disabled' : ''}></label>` : ''}
  ${camOn ? `<div class="col"><h2>Start Timer</h2><div class="seg">${DELAYS.map(([n, t]) => `<button data-delay="${n}" aria-pressed="${(r.delay || 0) === n}">${t}</button>`).join('')}</div>
    <p class="muted">${counting() ? 'Get ready. Tap the red button again to cancel.' : r.delay ? 'Tap record, then you have ' + (r.delay === 60 ? '1 minute' : r.delay + ' seconds') + ' to get set. You hear beep, beep, ding, and recording starts right after the ding.' : 'Recording starts as soon as you tap record.'}</p></div>` : ''}`;
  const closing = r.clips.find((c) => c.end);
  const addFiles = `<label class="btn">${svg(['M11 16V7.8l-3.6 3.6L6 10l6-6 6 6-1.4 1.4L13 7.8V16zm-6 4a2 2 0 0 1-2-2v-3h2v3h14v-3h2v3a2 2 0 0 1-2 2z'])} Upload Video<input type="file" accept="video/*" multiple data-import></label><p class="muted">Use a video you already filmed with your phone's camera. You can pick several at once.</p>`;
  const count = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  if (ui.outro) return `<div class="bar"><button class="btn icon" data-act="outro-done" aria-label="Back">${svg(BACK)}</button><span class="step">Closing Video</span><span style="width:48px"></span></div>${fr}${recorder(closing ? (closing.au ? 'Closing voice recorded, ' : 'Closing video filmed, ') + time(closing.b - closing.a) : 'No closing video yet')}
    <p class="muted">The final scorecard plays over this video. A slow view of the course, the clubhouse or the group works well. Or record your voice only, and the scorecard plays on a plain color while you talk. Recording again replaces the one you have.</p>
    ${addFiles}
    <button class="btn primary big" data-act="outro-done">Done</button>`;
  if (r.stage === 'intro') {
    const ni = r.clips.filter((c) => c.h < 0).length;
    if (!ui.side) return `${top}${fr}<p class="muted">This opening card starts your video. You can film an intro to play right after it, as one clip or several, or go straight to the first tee.</p>
    <button class="btn primary big" data-act="side">${svg(CAMERA)} ${ni ? 'Film More Intro' : 'Film An Intro'}</button>
    <button class="btn big" data-act="tee">${ni ? 'Start Hole 1' : 'Skip To Hole 1'}</button>
    ${ni ? `<p class="muted">${count(ni, 'intro clip', 'intro clips')} filmed.</p>` : ''}`;
    return `${top}${fr}${recorder(count(ni, 'intro clip', 'intro clips'))}
    <p class="muted">Intro clips play after the opening card, with no scoreboard on them. Film as many as you like. A voice only recording plays with the opening card on screen.</p>
    ${addFiles}
    <button class="btn primary big" data-act="tee">Start Hole 1</button>`;
  }
  if (r.stage === 'recap') {
    const endHere = lastHole ? '' : `<button class="btn" data-act="finish">End The Round After Hole ${holeNo(r, h)}</button><p class="muted">Ends the round now and makes the final scorecard from the holes played. You can pick the round back up later.</p>`;
    const na = r.clips.filter((c) => c.h === h && c.after).length;
    if (!ui.side) return `${top}${fr}<p class="muted">This card plays for a few seconds after the hole. Scores can still be fixed in the studio.</p>
    <button class="btn" data-act="replay">Replay The Card</button>
    <button class="btn" data-act="side">${svg(CAMERA)} Film An Extra${na ? ' (' + na + ' filmed)' : ''}</button>
    <button class="btn primary big" data-act="${lastHole ? 'finish' : 'next'}">${lastHole ? 'Finish The Round' : 'Go To Hole ' + (h + 2)}</button>${endHere}`;
    return `${top}${fr}${recorder(count(na, 'extra', 'extras') + ' after this hole')}
    <p class="muted">Extras are for anything that is not a golf shot. They play after this hole's scorecard, with no scoreboard on them.</p>
    ${addFiles}
    <button class="btn" data-act="side">Back To The Scorecard</button>
    <button class="btn primary big" data-act="${lastHole ? 'finish' : 'next'}">${lastHole ? 'Finish The Round' : 'Go To Hole ' + (h + 2)}</button>${endHere}`;
  }
  const shared = sharedStrokes(r), hitSide = sides(r).find((s) => s.members.some((p) => p.id === who(r))) || sides(r)[0];
  const one = r.players.length === 1, nx = r.clips.filter((c) => c.h === h && c.x).length;
  return `${top}${fr}${recorder(count(n, 'clip', 'clips') + ' on this hole')}
  <div class="col"><h2>${one ? 'What You Are Filming' : 'Who Is Hitting'}</h2>${whoPicker(r, r.extra ? 'extra' : who(r), 'who', h, true)}
    <p class="muted">${r.extra ? 'Extra is on. The next clip is plain video with no scoreboard, and it does not count as a shot. Pick ' + (one ? 'Golf Shot' : 'a player') + ' to go back to counting.'
    : shared ? '' : 'The next clip is <b>shot ' + nextShot(r, h, who(r)) + ' for ' + esc(whoName(r, who(r))) + '</b> on this hole.' + (one ? '' : ' Each player\'s shots are counted separately, in any order.')}</p>
    ${shared && !r.extra ? `<div class="card"><div class="prow"><span class="dot" style="background:${hitSide.color}"></span><div class="grow"><b>${esc(hitSide.name)}</b><br><span class="muted">Next clip is</span></div>
      <button class="stepper" data-act="stroke" data-d="-1" aria-label="One stroke back" ${nextShot(r, h, who(r)) < 2 ? 'disabled' : ''}>−</button><span class="num" style="width:auto;font-size:22px;white-space:nowrap">Stroke ${nextShot(r, h, who(r))}</span>
      <button class="stepper" data-act="stroke" data-d="1" aria-label="One stroke on">+</button></div></div>
    <p class="muted">When teammates hit the same shot, it stays on one stroke. It moves to the next stroke by itself when a player hits again. If the number is wrong for the next clip, fix it with − and +.</p>` : ''}</div>
  <div class="col"><h2>This hole</h2><div class="row"><div class="seg grow">${[3, 4, 5].map((p) => `<button data-par="${p}" aria-pressed="${parOf(r, h) === p}">Par ${p}</button>`).join('')}</div>
    <input type="number" inputmode="numeric" min="1" max="999" data-yards placeholder="Yards" aria-label="Yards" value="${r.yards[h] || ''}" style="width:96px"></div>
    ${hcpMode(r) === 'holes' ? `<label class="row"><span class="grow">Hole handicap on the scorecard<br><span class="muted">1 is the hardest hole</span></span><input type="number" inputmode="numeric" min="1" max="18" data-si placeholder="${h + 1}" aria-label="Hole handicap" value="${(r.si || {})[h] || ''}" style="width:96px"></label>
      <p class="muted">${(() => { const g = r.players.filter((p) => strokesOnHole(r, p.id, h)).map((p) => esc(p.name)); return g.length ? 'Getting a stroke on this hole: <b>' + g.join(', ') + '</b>.' : 'Nobody gets a stroke on this hole.'; })()}</p>` : ''}</div>
  <div class="col"><h2>Scores for hole ${holeNo(r, h)}</h2>${scoreEntry(r, h)}</div>
  <button class="btn primary big" data-act="hole-done">Finish Hole ${holeNo(r, h)}</button>
  <button class="btn ghost" data-act="finish">End The Round Here</button>
  ${addFiles}`;
}
/** The player picked as hitting. It stays picked until you change it. */
const who = (r) => (r.players.some((p) => p.id === r.who) ? r.who : r.players[0].id);
const whoName = (r, id) => { const p = r.players.find((x) => x.id === id); return p ? p.name : ''; };
/** `hole` adds each player's shot count on that hole under their name. */
const whoPicker = (r, cur, attr, hole) => {
  const film = hole != null, nx = film ? r.clips.filter((c) => c.h === hole && c.x && !c.after).length : 0;
  const tries = film && sharedStrokes(r), btn = (p) => { const n = !film ? 0 : tries ? r.clips.filter((c) => c.h === hole && !c.x && c.who === p.id).length : nextShot(r, hole, p.id) - 1; return `<button class="chip" data-${attr}="${esc(p.id)}" aria-pressed="${p.id === cur}">${esc(r.players.length === 1 && film ? 'Golf Shot' : p.name)}${film ? `<br><span class="tally">${n} ${tries ? (n === 1 ? 'hit' : 'hits') : n === 1 ? 'shot' : 'shots'} filmed</span>` : ''}</button>`; };
  // in a team game each team gets its own column, under its name and color
  const list = r.teams ? `<div class="opts teamcols">${r.teamDefs.map((t, i) => { const ms = r.players.filter((p) => p.team === i); return ms.length ? `<div class="col" style="gap:6px"><span class="tname"><i style="background:${COLORS[t.color]}"></i>${esc(tName(t))}</span>${ms.map(btn).join('')}</div>` : ''; }).join('')}</div>`
    : `<div class="opts">${r.players.map(btn).join('')}</div>`;
  return `<div class="col" style="gap:8px">${list}<button class="chip" data-${attr}="extra" aria-pressed="${cur === 'extra'}">${film ? 'Film An Extra' : 'Extra'}${film ? `<br><span class="tally">${nx ? nx + ' filmed, ' : ''}no scoreboard</span>` : ''}</button></div>`;
};
const camLine = () => { const i = cam.info(); return i.w ? `Camera is on at ${i.w} × ${i.h}` : 'Camera is on'; };

function finalScreen() {
  const r = round(); if (!r) return go('home'), '';
  const k = lookOf(r), st = stats(r), aw = awards(r);
  const canResume = !(r.hole === r.holes - 1 && r.stage === 'recap');
  return `<div class="bar"><button class="btn icon" data-go="home" aria-label="Back to home">${svg(BACK)}</button><span class="step">Round Complete</span><span style="width:48px"></span></div>
  ${frame(k)}
  ${aw.length ? `<div class="row wrap">${aw.map((a) => `<div class="award"><span class="muted">${a.t}</span><b>${esc(a.n)}</b><span class="muted">${a.d}</span></div>`).join('')}</div>` : ''}
  ${played(r) ? `<div class="card scroll"><table><tr><th>${teamEntry(r) ? 'Team' : 'Player'}</th><th>Strokes</th><th>To par</th><th>Birdies</th><th>Pars</th><th>Bogeys+</th></tr>
    ${st.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.st}</td><td>${fmtPar(x.toPar)}</td><td>${x.b}</td><td>${x.p}</td><td>${x.bo}</td></tr>`).join('')}</table></div>` : '<p class="note">No holes were scored.</p>'}
  <button class="btn" data-act="outro">${svg(CAMERA)} ${r.clips.some((c) => c.end) ? 'Change The Closing Video' : 'Film A Closing Video Or Voice'}</button>
  <p class="muted">Optional. The final scorecard plays over it. You can film a video or record your voice only. Without one, the scorecard plays on a plain color.</p>
  <button class="btn primary big" data-go="studio">Review And Export The Video</button>
  ${canResume ? '<button class="btn" data-act="resume">Keep Playing This Round</button>' : ''}`;
}

function studio() {
  const r = round(); if (!r) return go('home'), '';
  const k = lookOf(r), T = timeline(r, k), total = T.reduce((a, x) => a + x.len, 0);
  ui.sel = Math.min(ui.sel, Math.max(0, T.length - 1));
  const it = T[ui.sel], clip = it && it.k === 'clip' ? r.clips[it.i] : null;
  const groups = []; T.forEach((x, i) => { let g = groups[groups.length - 1]; if (!g || g.name !== x.group) groups.push(g = { name: x.group, items: [] }); g.items.push([x, i]); });
  const e = ui.exp, nclips = T.filter((x) => x.k === 'clip').length;
  return `<div class="bar"><button class="btn icon" data-go="${ui.back === 'studios' ? 'studios' : r.done ? 'final' : 'film'}" aria-label="Back">${svg(BACK)}</button><span class="step">Studio · ${time(total)}</span><span style="width:48px"></span></div>
  <h1>Review And Export</h1>${message()}
  <div class="studio"><div class="pv col">${frame(k, clip ? '<video id="clipv" playsinline controls preload="metadata"></video>' : '')}${it && it.k === 'clip' && it.z > 1.01 ? `<p class="muted">Filmed at ${it.z.toFixed(1)}× zoom. The zoom shows in the finished video, not in this preview.</p>` : ''}
    <div class="card"><div class="tl" role="list">${groups.map((g) => `<div class="grp"><span>${g.name}</span><div class="its">${g.items.map(([x, i]) => `<button class="${x.k === 'clip' ? '' : 'cd'}" style="min-width:${Math.max(44, Math.round(x.len * 9))}px" data-sel="${i}" aria-pressed="${i === ui.sel}">${x.k === 'clip' ? (x.x ? x.label : x.who && r.players.length > 1 ? esc(whoName(r, x.who).split(' ')[0].slice(0, 8)) + ' ' + x.shot : 'Shot ' + x.shot) : x.label}</button>`).join('')}</div></div>`).join('') || '<p class="muted">Nothing filmed yet.</p>'}</div></div></div>
  <div class="insp col">
    ${clip ? `<div class="card pad col"><h2>${clip.au ? 'Trim this voice recording' : 'Trim this clip'}</h2><p class="muted">Keeping ${time(clip.b - clip.a)} of ${time(clip.dur)}${clip.w ? ` · ${clip.w} × ${clip.vh}` : ''}</p>
      <label class="col" style="gap:0">Start <input type="range" min="0" max="${clip.dur}" step="0.1" value="${clip.a}" data-trim="a"></label>
      <label class="col" style="gap:0">End <input type="range" min="0" max="${clip.dur}" step="0.1" value="${clip.b}" data-trim="b"></label>
      ${clip && !clip.x && sharedStrokes(r) ? `<div class="row between"><span>Counts as</span><span class="row"><button class="stepper" data-act="cstroke" data-d="-1" aria-label="One stroke back" ${it.shot < 2 ? 'disabled' : ''}>−</button><b style="white-space:nowrap">Stroke ${it.shot}</b><button class="stepper" data-act="cstroke" data-d="1" aria-label="One stroke on">+</button></span></div>` : ''}
      ${clip && !clip.au ? `<span>Who hit this shot</span>${whoPicker(r, clip.x ? 'extra' : clip.who, 'clipwho')}` : ''}
      <button class="btn ghost danger" data-act="del-clip" data-id="${clip.id}">Delete This Clip</button></div>` : ''}
    ${clip && !clip.x ? `<div class="card pad col"><h2>Ball Tracer</h2>
      ${ui.draw ? `<p><b>Draw the ball's path on the picture.</b> Start on the ball and drag to where it lands, in one go. It does not have to be neat. The app turns it into a smooth arc.</p><button class="btn" data-act="trace-cancel">Cancel</button>`
    : clip.tr ? `<p class="muted">The tracer starts ${time(clip.tr.t0)} into the clip. Play the clip to watch it fly.</p>
        <label class="col" style="gap:0"><span class="row between"><span>Time in the air</span><span class="muted" id="trdur">${clip.tr.dur.toFixed(1)} seconds</span></span><input type="range" min="1" max="8" step="0.1" value="${clip.tr.dur}" data-trdur aria-label="Time in the air"></label>
        <div class="col" style="gap:6px"><span>Tracer color</span><div class="opts trc">${Object.entries(TRACE_COLORS).map(([n, c]) => `<button class="chip" data-trcolor="${n}" aria-pressed="${(k.traceColor || TRACE_DEFAULT) === n}"><i style="background:${c}"></i>${n}</button>`).join('')}</div><p class="muted">The color is used for every tracer in this video.</p></div>
        ${k.tracer ? '' : '<p class="warn">Tracers are turned off for this video.</p><button class="btn" data-act="trace-on">Turn Tracers On</button>'}
        <div class="row"><button class="btn grow" data-act="trace-draw">Draw It Again</button><button class="btn ghost danger" data-act="trace-del">Remove</button></div>`
    : `<p class="muted">Pause the clip on the moment the ball is hit. Then tap Draw and trace the ball's path with your finger. The app turns it into a clean, smooth arc. It works best when the phone was held still.</p><button class="btn" data-act="trace-draw">Draw The Tracer</button>`}</div>` : ''}
    ${it && it.h != null && r.scores[it.h] ? `<div class="col"><h2>Scores for hole ${holeNo(r, it.h)}</h2>${scoreEntry(r, it.h)}<p class="muted">Changing a score updates every scoreboard after it.</p></div>` : ''}
    ${musicOf(k).on && it ? `<div class="col"><h2>Music On This Part</h2><div class="seg">${LEVELS.map(([v, n]) => `<button data-mlev="${v}" aria-pressed="${((r.mlev || {})[partKey(it)] ?? 1) === v}">${n}</button>`).join('')}</div>
      <p class="muted">Sets the music for the part picked in the timeline: ${it.k === 'clip' ? (it.x ? it.label.toLowerCase() : 'this shot') : it.label.toLowerCase()}. Tap another part to set it separately.</p></div>` : ''}
    <details class="card pad" ${musicOf(k).on || ui.musOpen ? 'open' : ''}><summary><b>Music</b></summary><div class="col" style="margin-top:10px">${musicPanel(r, k)}</div></details>
    <div class="card pad col"><h2>Captions</h2>
      <div class="card"><button class="toggle" data-act="cap-on" aria-pressed="${!!k.captions}"><span>Show captions on the video<br><span class="muted">What is said shows as words on screen</span></span><span class="track"><i></i></span></button></div>
      ${k.captions ? (ui.cap ? `<p class="note" id="capmsg">${esc(ui.cap.label)}</p>` : `${(() => { const done = r.clips.filter((c) => c.cap).length, all = r.clips.length; return `<button class="btn ${done < all ? 'primary' : ''}" data-act="cap-write" ${all ? '' : 'disabled'}>${done && done >= all ? 'Write Them Again' : done ? 'Write Captions For The Other ' + (all - done) : 'Write Captions From The Sound'}</button>
        <p class="muted">${done ? done + ' of ' + all + (all === 1 ? ' clip has' : ' clips have') + ' been listened to. ' : ''}The app listens to each clip and writes down what is said. This happens on your phone and nothing is uploaded. The first time, it downloads a speech model of about 45 MB, so use Wi-Fi.</p>`; })()}`) : ''}
      ${k.captions && clip && !ui.cap ? `<label class="col" style="gap:4px">Captions for this clip<textarea data-cap rows="${Math.max(2, Math.min(6, (clip.cap || []).length + 1))}" placeholder="${clip.cap ? 'No words were heard in this clip. Type some here if you like.' : 'Not written yet. Tap the button above, or type here.'}">${esc((clip.cap || []).map((x) => x.t).join('\n'))}</textarea></label>
        <p class="muted">One caption per line. Fix any word the app got wrong. Play the clip to see them on the picture.</p>` : ''}</div>
    <div class="card pad col"><h2>Export</h2>
      <div class="seg">${[[1080, 'Full HD'], [720, 'Smaller, Faster']].map(([s, n]) => `<button data-size="${s}" aria-pressed="${ui.size === s}">${n}</button>`).join('')}</div>
      ${e && e.running ? `<p class="muted">Building your video.</p>`
    : `<button class="btn primary" data-act="export" ${nclips ? '' : 'disabled'}>Build The Video</button>${nclips ? '' : '<p class="muted">Film or add a clip first.</p>'}`}
      ${e && e.error ? `<p class="warn">${esc(e.error)}</p>` : ''}
      ${e && e.url ? `<video class="result" id="result" controls playsinline src="${e.url}"></video>
        <p class="muted">${e.w} × ${e.h} · ${time(e.seconds)} · ${mb(e.size)} · built in ${Math.round(e.took)} seconds. ${esc(e.note)}</p>
        ${e.file && navigator.canShare && navigator.canShare({ files: [e.file] }) ? '<button class="btn primary" data-act="share">Save To This Phone</button>' : ''}
        <a class="btn" href="${e.url}" download="${e.name}">Download The File</a>
        ${e.mp4 ? '' : '<p class="muted">This browser made a WebM file. Safari on iPhone makes MP4.</p>'}` : ''}</div>
    <p class="note">${r.clips.length} ${r.clips.length === 1 ? 'clip is' : 'clips are'} stored on this device. Delete the round from the home screen once your video is saved.</p>
  </div></div>`;
}

/* ---------- drawing the canvases ---------- */
let raf = 0;
function sampleFor(r) { // look previews use a few made-up holes so the board has something to show
  const s = named(JSON.parse(JSON.stringify(r))); s.scores = {}; s.yards = { 0: 385, 1: 164, 2: 512, 3: 402 };
  const us = units(s); [[4, 5, 4, 6], [3, 3, 2, 4], [5, 4, 6, 5]].forEach((row, h) => { s.scores[h] = {}; us.forEach((u, i) => { s.scores[h][u.id] = row[(i + h) % 4] - (s.pars[h] === 4 ? 0 : 4 - s.pars[h]); }); });
  s.started = true; s.hole = 3; return s;
}
function animateFull(ctx, W, H, r, k, h, under) {
  const fm = fullModel(r, h), from = boardRect(W, H, boardModel(r, h, k, 0), k), ph = photosOf(r), t0 = performance.now();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const step = (now) => {
    const p = still ? 1 : Math.min(1, (now - t0) / 1000 / RECAP_GROW_SECONDS);
    ctx.clearRect(0, 0, W, H); if (under) under();
    drawFull(ctx, W, H, fm, k, ph, p, from);
    if (p < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
function paint(animate) {
  const cv = document.getElementById('cv'), v = view(), r = subject();
  if (!cv || !r) return;
  cancelAnimationFrame(raf);
  const k = lookOf(r), W = cv.width, H = cv.height, ctx = cv.getContext('2d'), ph = photosOf(r);
  ctx.clearRect(0, 0, W, H);
  const backdrop = (rr, kk) => drawPlain(ctx, W, H, kk); // behind the closing scorecard
  if (v === 'look' || v === 'layout') {
    const s = sampleFor(r), pic = bgFor(r, k, 2), scene = () => (ui.preview === 'recap' && pic ? drawCover(ctx, pic, W, H) : drawScene(ctx, W, H));
    if (ui.preview === 'intro') { if (k.introBg === 'clip') { drawScene(ctx, W, H); drawCard(ctx, W, H, introModel(s, k), k, ph, 1); } else drawCard(ctx, W, H, introModel(s, k), k, ph); }
    else if (ui.preview === 'winner') { s.done = true; if (k.finalBg === 'clip') { drawScene(ctx, W, H); drawCard(ctx, W, H, finalModel(s), k, ph, 1); } else drawCard(ctx, W, H, finalModel(s), k, ph); }
    else if (ui.preview === 'final') { s.done = true; if (k.finalBg === 'clip') drawScene(ctx, W, H); else drawPlain(ctx, W, H, k); drawFull(ctx, W, H, finalCardModel(s), k, ph, 1, null); }
    else if (ui.preview === 'recap') { if (animate) animateFull(ctx, W, H, s, k, 2, scene); else { scene(); drawFull(ctx, W, H, fullModel(s, 2), k, ph, 1, null); } }
    else { scene(); drawBoard(ctx, W, H, boardModel(s, 3, k, 2, (s.players[1] || s.players[0]).id), k, ph); }
  } else if (v === 'film') {
    if (ui.side || ui.outro || (r.stage === 'play' && r.extra)) { /* plain camera, nothing drawn over it */ }
    else if (r.stage === 'intro') drawCard(ctx, W, H, introModel(r, k), k, ph);
    else if (r.stage === 'recap') { if (animate) animateFull(ctx, W, H, r, k, r.hole); else drawFull(ctx, W, H, fullModel(r, r.hole), k, ph, 1, null); }
    else drawBoard(ctx, W, H, boardModel(r, r.hole, k, nextShot(r, r.hole, who(r)), who(r)), k, ph);
  } else if (v === 'final') { backdrop(r, k); drawFull(ctx, W, H, finalCardModel(r), k, ph, 1, null); }
  else if (v === 'studio') {
    const it = timeline(r, k)[ui.sel];
    if (!it) drawScene(ctx, W, H);
    else if (it.k === 'intro') drawCard(ctx, W, H, introModel(r, k), k, ph);
    else if (it.k === 'winner') drawCard(ctx, W, H, finalModel(r), k, ph);
    else if (it.k === 'final') { backdrop(r, k); drawFull(ctx, W, H, finalCardModel(r), k, ph, 1, null); }
    else if (it.k === 'recap') { const pic = bgFor(r, k, it.h); if (pic) drawCover(ctx, pic, W, H); else drawScene(ctx, W, H); drawFull(ctx, W, H, fullModel(r, it.h), k, ph, 1, null); }
    else if (it.card === 'intro') { if (it.au) drawCard(ctx, W, H, introModel(r, k), k, ph); else drawCard(ctx, W, H, introModel(r, k), k, ph, 1); }
    else if (it.card === 'final') { if (it.au) backdrop(r, k); drawFull(ctx, W, H, finalCardModel(r), k, ph, 1, null); }
    else if (!it.x) {
      const c = r.clips[it.i], vid = document.getElementById('clipv');
      if (c && c.tr && k.tracer && !ui.draw) { // the whole line while paused, flying while the clip plays
        const m = traceMap(c.w, c.vh, W, H, false), q = [...m.to(c.tr.q[0], c.tr.q[1]), ...m.to(c.tr.q[2], c.tr.q[3]), ...m.to(c.tr.q[4], c.tr.q[5])];
        drawTracer(ctx, W, q, vid && !vid.paused ? traceProgress(c.tr, vid.currentTime) : 1, TRACE_COLORS[k.traceColor] || TRACE_COLORS[TRACE_DEFAULT]);
      }
      if (!ui.draw) drawBoard(ctx, W, H, boardModel(r, it.h, k, it.shot, it.who), k, ph);
    }
    if (it && it.k === 'clip' && k.captions && !ui.draw) { // the words being said at this moment of the clip
      const c = r.clips[it.i], vid = document.getElementById('clipv');
      if (c && c.cap && c.cap.length) drawCaption(ctx, W, H, captionAt(c, vid ? vid.currentTime : c.a), k, it.x ? null : boardRect(W, H, boardModel(r, it.h, k, it.shot, it.who), k), it.card === 'intro' ? 0.7 : 0);
    }
  }
}

/** The small pictures on the Layouts tab: each saved layout's scoreboard over the sample hole. */
function paintMinis() {
  document.querySelectorAll('canvas[data-mini]').forEach((cv) => {
    const t = S.templates.find((x) => x.id === cv.dataset.mini); if (!t) return;
    const k = fullLook(t.look), s = sampleFor(Object.assign(newRound({}), { look: k, photos: {} })), ctx = cv.getContext('2d');
    drawScene(ctx, cv.width, cv.height); drawBoard(ctx, cv.width, cv.height, boardModel(s, 3, k, 2, s.players[1].id), k, {});
  });
}

/* ---------- render ---------- */
// The camera's own <video> stays off screen. What you see is a canvas that the app paints itself,
// always cropped the same way the finished video will be, so the picture never jumps between
// zoomed in and letterboxed.
const liveVideo = document.createElement('video');
liveVideo.muted = true; liveVideo.playsInline = true; liveVideo.autoplay = true; liveVideo.setAttribute('playsinline', '');
liveVideo.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none';
document.body.appendChild(liveVideo);
let camLoop = 0;
function paintCamera() {
  camLoop = requestAnimationFrame(paintCamera);
  const cv = document.getElementById('camcv');
  if (!cv || !cam.cameraOpen() || !liveVideo.videoWidth) return;
  const ctx = cv.getContext('2d'), z = ui.hwZoom ? 1 : ui.zoom || 1;
  ctx.save();
  if (z > 1.01) { ctx.translate(cv.width / 2, cv.height / 2); ctx.scale(z, z); ctx.translate(-cv.width / 2, -cv.height / 2); } // zoom by cropping to the middle
  drawCover(ctx, { width: liveVideo.videoWidth, height: liveVideo.videoHeight, el: liveVideo }, cv.width, cv.height);
  ctx.restore();
}
let clipUrl = '', clipFor = '', tick = 0;

function render() {
  if (needLogin() && view() !== 'login') return go('login');
  if (S.account && view() === 'login') return go('home');
  const v = view(), screens = { login, home, layouts, studios, settings, players, look: lookScreen, layout: lookScreen, film, final: finalScreen, studio };
  if (v !== 'film') { stopCount(); if (cam.cameraOpen() && !cam.recording()) { cam.closeCamera(); stayAwake(false); } }
  const y = window.scrollY, html = (screens[v] || home)();
  if (view() !== v) return; // the screen sent us somewhere else
  const ov = document.getElementById('clipv'); if (ov && clipFor && ov.readyState) ui.vt = { id: clipFor, t: ov.currentTime }; // a redraw keeps the clip where it was
  if (v !== 'studio') ui.draw = null;
  app.className = v === 'studio' ? 'wide' : screens[v] === lookScreen || ['players', 'film', 'final', 'login', 'settings'].includes(v) ? '' : 'tabbed';
  app.innerHTML = html + cropper() + asker() + noter() + building();
  paintCrop();
  if (v === 'film') {
    if (cam.cameraOpen() && liveVideo.paused) liveVideo.play().catch(() => {});
    if (!camLoop) paintCamera();
  }
  if (v === 'studio') loadClipPreview();
  paint(); paintMinis();
  if (ui.draw) { const cv = document.getElementById('cv'); if (cv) cv.classList.add('draw'); }
  if (ui.exp && ui.exp.running) progress(ui.exp.p, ui.exp.label);
  window.scrollTo(0, ui.keepScroll ? y : 0); ui.keepScroll = false;
  flash();
}
const redraw = () => { ui.keepScroll = true; render(); };
const change = () => { save(); redraw(); };

async function loadClipPreview() {
  const r = round(), it = timeline(r, lookOf(r))[ui.sel], el = document.getElementById('clipv');
  if (!el || !it || it.k !== 'clip') return;
  if (clipFor !== it.id) {
    if (clipUrl) URL.revokeObjectURL(clipUrl);
    clipUrl = ''; clipFor = it.id;
    const blob = await getClip(it.id).catch(() => null);
    if (clipFor !== it.id) return;
    if (blob) clipUrl = URL.createObjectURL(blob);
  }
  const now = document.getElementById('clipv');
  if (!now) return;
  if (!clipUrl) { ui.msg = 'This clip is missing from this device.'; return; }
  const c0 = r.clips[it.i], keep = ui.vt && ui.vt.id === it.id && c0 && ui.vt.t >= c0.a && ui.vt.t <= c0.b ? ui.vt.t : 0;
  now.src = clipUrl + '#t=' + (keep || it.a || 0.001);
  now.onplay = () => { const loop = () => { paint(); if (!now.paused && now.isConnected) requestAnimationFrame(loop); }; loop(); };
  now.onpause = now.onseeked = () => paint();
  now.ontimeupdate = () => { const c = r.clips[it.i]; if (c && now.currentTime >= c.b) now.pause(); };
}

/* ---------- clips ---------- */
/** Where filming is right now. Redo is only offered while you are still on the shot you just filmed. */
const spot = (r) => [ui.outro ? 'outro' : r.stage, r.hole, r.stage === 'play' || !r.stage ? (r.extra ? 'x' : who(r)) : ''].join('|');
async function addClip(blob, seconds, filmed) {
  const r = round(), { measure } = await import('./export.js');
  const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await putClip(id, blob);
  const m = await measure(blob);
  const dur = Math.round((m.dur > 0 ? m.dur : seconds || 0) * 100) / 100;
  if (!dur) { await deleteClip(id); throw new Error('That recording could not be read.'); }
  const clip = { id, who: who(r), h: r.hole, a: 0, b: dur, dur, w: m.w, vh: m.h, fps: m.fps, size: blob.size };
  if (m.audio) clip.au = true; // a voice recording, with no picture
  if (ui.outro) { // the closing video: there is only one, so a new one replaces the old
    for (const old of r.clips.filter((c) => c.end)) await deleteClip(old.id).catch(() => {});
    r.clips = r.clips.filter((c) => !c.end); clip.h = r.holes; clip.x = true; clip.end = true; r.look.finalBg = 'clip';
  } else if (r.stage === 'intro') { clip.h = -1; clip.x = true; } // a filmed intro
  else if (r.stage === 'recap') { clip.x = true; clip.after = true; } // an extra after the hole's scorecard
  else if (r.extra) clip.x = true;
  if (filmed && !ui.hwZoom && (ui.zoom || 1) > 1.01) clip.z = ui.zoom; // zoomed by cropping, so the crop is applied wherever the clip is shown
  if (!clip.x && sharedStrokes(r)) { clip.s = nextShot(r, clip.h, clip.who); delete r.sOver; } // the stroke this hit counts as
  r.clips.push(clip);
  ui.lastClip = { id, at: spot(r) };
  if (!m.ok) ui.msg = 'A clip was saved, but this browser may not be able to put it in the video: ' + (m.error || 'unknown format') + '.';
  save();
}
async function importFiles(files) {
  ui.busy = 'Adding ' + files.length + (files.length === 1 ? ' clip' : ' clips') + '…'; ui.msg = ''; redraw();
  for (const f of files) { try { await addClip(f, 0); } catch (e) { ui.msg = String(e.message || e); } }
  ui.busy = ''; redraw();
}
/* The start timer: tap record, get ready, and the clip starts by itself. */
const DELAYS = [[0, 'Off'], [5, '5 sec'], [15, '15 sec'], [30, '30 sec'], [60, '1 min']];
let countEnd = 0, countTick = 0, lastBeep = 0, audio = null, awake = null;
const counting = () => countEnd > 0;
const countLeft = () => Math.max(0, Math.ceil((countEnd - performance.now()) / 1000));
function beep(high) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = high ? 1320 : 880; g.gain.value = 0.25;
    g.gain.setValueAtTime(0.25, audio.currentTime); if (high) g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.6);
    o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + (high ? 0.6 : 0.12));
  } catch (e) { /* no sound on this device */ }
}
function stopCount() { clearInterval(countTick); countEnd = 0; }
async function stayAwake(on) {
  try {
    if (on && !awake && navigator.wakeLock) { awake = await navigator.wakeLock.request('screen'); awake.addEventListener('release', () => { awake = null; }); }
    if (!on && awake) { await awake.release(); awake = null; }
  } catch (e) { /* not supported */ }
}
function beginRecording() {
  const show = () => { const b = document.getElementById('badge'); if (b) b.querySelector('span').textContent = 'REC ' + time(cam.elapsed()); };
  ui.msg = '';
  try { cam.startRecording(); } catch (e) { ui.msg = 'Recording could not start: ' + (e.message || e); return redraw(); }
  clearInterval(tick); tick = setInterval(show, 250);
  redraw();
}
async function toggleRecord() {
  const r = round();
  if (counting()) { stopCount(); return redraw(); } // a second tap during the countdown calls it off
  if (!cam.recording()) {
    const wait = r.delay || 0;
    if (!wait) return beginRecording();
    if (audio && audio.state === 'suspended') audio.resume();
    beep(false); // also unlocks sound on iPhone, which needs a tap first
    countEnd = performance.now() + wait * 1000; lastBeep = wait;
    countTick = setInterval(() => {
      const left = countLeft(), el = document.getElementById('count');
      if (el) el.textContent = left;
      // beep, beep, ding on 3, 2, 1. Recording starts a second after the ding, in silence, so no sound from the timer lands in the clip.
      if (left <= 3 && left > 0 && left < lastBeep) { lastBeep = left; beep(left === 1); }
      if (left <= 0) { stopCount(); beginRecording(); }
    }, 100);
    return redraw();
  }
  clearInterval(tick);
  const got1 = await cam.stopRecording();
  ui.busy = 'Saving the clip…'; redraw();
  try { if (got1) await addClip(got1.blob, got1.seconds, true); else ui.msg = 'Nothing was recorded.'; } catch (e) { ui.msg = String(e.message || e); }
  ui.busy = ''; redraw();
}

/* ---------- export ---------- */
function progress(p, label) {
  const bar = document.getElementById('progbar'), lab = document.getElementById('proglabel');
  if (bar) bar.style.width = Math.round((p || 0) * 100) + '%';
  if (lab && label) lab.textContent = label + ' · ' + Math.round((p || 0) * 100) + '%';
}
let exportLock = null; // the phone drops the keep-awake when the page is hidden, so it is asked for again on return
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && exportLock) exportLock(); });
async function runExport() {
  const r = round(), k = lookOf(r);
  if (ui.exp && ui.exp.url) URL.revokeObjectURL(ui.exp.url);
  ui.exp = { running: true, p: 0, label: 'Starting' }; redraw();
  let lock = null;
  const keepOn = async () => { try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* not supported */ } };
  await keepOn(); exportLock = keepOn;
  try {
    const { exportRound } = await import('./export.js');
    const out = await exportRound(r, k, {
      size: ui.size, getClip, photos: photosOf(r), music: await musicForExport(r, k),
      onProgress: (p, label) => { ui.exp.p = p; if (label) ui.exp.label = label; progress(p, ui.exp.label); },
    });
    const name = 'round-reel-' + new Date(r.created).toISOString().slice(0, 10) + '.' + out.ext;
    ui.exp = { ...out, url: URL.createObjectURL(out.blob), name, file: new File([out.blob], name, { type: out.blob.type }) };
  } catch (e) {
    console.error(e);
    ui.exp = { error: 'The video could not be built: ' + (e.message || e) };
  }
  if (lock) lock.release().catch(() => {});
  exportLock = null;
  redraw();
}

/* ---------- events ---------- */
const ACT = {
  create() {
    if (!S.draft) S.draft = newDraft(); // names start empty so the hints show; an unfinished setup is kept as it was
    save(); go('players');
  },
  'tpl-new'() { S.tdraft = Object.assign(newRound({}), { look: lastLook(), photos: {}, tplId: null, tplName: '' }); ui.preview = 'play'; save(); go('layout'); },
  'tpl-edit'(d) { const t = S.templates.find((x) => x.id === d.id); if (!t) return; S.tdraft = Object.assign(newRound({}), { look: fullLook(t.look), photos: {}, tplId: t.id, tplName: t.name }); ui.preview = 'play'; save(); go('layout'); },
  'tpl-save'() { const d = S.tdraft; if (!d) return; keepTpl(d.tplName, d.look, d.tplId); S.tdraft = null; save(); go('layouts'); },
  'tpl-keep'() { const t = keepTpl(ui.saveName, S.draft.look); ui.saveName = ''; ui.msg = 'Saved as “' + t.name + '”. It is on the Layouts tab.'; change(); },
  'tpl-del'(d) { const t = S.templates.find((x) => x.id === d.id); if (!t) return; ask('Delete this layout?', 'This deletes the saved layout “' + t.name + '”. Rounds and videos already made with it are not affected.', async () => { S.templates = S.templates.filter((x) => x.id !== d.id); save(); }); },
  'tpl-use'(d) { const t = S.templates.find((x) => x.id === d.id); if (!t) return; if (!S.draft) S.draft = newDraft(); S.draft.look = fullLook(t.look); save(); go('players'); },
  'studio-open'(d) { S.current = d.id; ui.sel = 0; ui.exp = null; ui.back = 'studios'; save(); go('studio'); },
  open(d) { S.current = d.id; ui.sel = 0; ui.exp = null; ui.back = ''; save(); go(round().done ? 'final' : 'film'); },
  'del-round'(d) {
    const r = S.rounds.find((x) => x.id === d.id), n = r.clips.length;
    ask('Delete this round?', `This permanently deletes the round, its scores and ${n === 1 ? 'its 1 clip' : 'all ' + n + ' of its clips'} from this phone. It cannot be undone. A video you already saved to your phone is not affected.`, async () => {
      for (const c of r.clips) await deleteClip(c.id).catch(() => {});
      for (const id of r.bgs || []) await deleteClip(id).catch(() => {});
      if (r.musicFile) await deleteClip(r.musicFile.id).catch(() => {});
      S.rounds = S.rounds.filter((x) => x.id !== d.id); if (S.current === d.id) S.current = null; save(); measureStorage();
    });
  },
  async redo() {
    const r = round(), id = ui.lastClip && ui.lastClip.id; ui.lastClip = null; if (!id) return;
    r.clips = r.clips.filter((c) => c.id !== id); await deleteClip(id).catch(() => {});
    ui.msg = 'That take was deleted. Tap record to film it again.'; change();
  },
  stroke(d) { const r = round(), w = who(r); r.sOver = { h: r.hole, key: shotKey(r, w), n: Math.max(1, nextShot(r, r.hole, w) + +d.d) }; change(); },
  cstroke(d) { const r = round(), it = timeline(r, lookOf(r))[ui.sel], c = it && r.clips[it.i]; if (c) c.s = Math.max(1, it.shot + +d.d); change(); },
  'hcp-on'() { const r = S.draft; r.hcp = { mode: 'start', ...(r.hcp || {}), on: !(r.hcp && r.hcp.on) }; change(); },
  'cap-on'() { const k = round().look; k.captions = !k.captions; change(); },
  async 'cap-write'() {
    const r = round(), again = r.clips.length && r.clips.every((c) => c.cap), todo = r.clips.filter((c) => again || !c.cap);
    const tell = (label) => { ui.cap = { label }; const el = document.getElementById('capmsg'); if (el) el.textContent = label; else redraw(); };
    tell('Getting the speech model ready…');
    try {
      const C = await import('./captions.js');
      await C.loadSpeech((f) => tell('Downloading the speech model, ' + Math.round(f * 100) + '%. This only happens once.'));
      let n = 0, heard = 0;
      for (const c of todo) {
        tell('Listening to clip ' + ++n + ' of ' + todo.length + '…');
        const blob = await getClip(c.id).catch(() => null), pcm = blob && (await C.speechOf(blob, 0, c.dur));
        c.cap = pcm && !C.quiet(pcm) ? await C.hear(pcm, 0) : [];
        if (c.cap.length) heard++; save();
      }
      ui.msg = heard ? 'Captions are written for ' + heard + (heard === 1 ? ' clip.' : ' clips.') + ' Tap a clip to read or fix them.' : 'No words were heard in ' + (todo.length === 1 ? 'that clip.' : 'those clips.');
    } catch (e) { ui.msg = navigator.onLine === false ? 'There is no signal. The speech model has to be downloaded once before captions can be written.' : 'Captions could not be written: ' + (e && e.message ? e.message : e); }
    ui.cap = null; change();
  },
  'trace-draw'() { const v = document.getElementById('clipv'); if (v) v.pause(); ui.draw = { t0: v ? v.currentTime : 0, pts: null }; redraw(); const f = document.getElementById('frame'); if (f) f.scrollIntoView({ block: 'center', behavior: 'smooth' }); },
  'trace-cancel'() { ui.draw = null; redraw(); },
  'trace-del'() { const r = round(), it = timeline(r, lookOf(r))[ui.sel], c = it && r.clips[it.i]; if (c) delete c.tr; change(); },
  'trace-on'() { round().look.tracer = true; change(); },
  async 'course-search'() {
    const c = (ui.course = ui.course || {}), q = (c.q || '').trim(); if (q.length < 3) { c.err = 'Type at least three letters of the course name.'; return redraw(); }
    c.busy = 'Searching…'; c.err = ''; redraw();
    try { c.results = await searchCourses(q); } catch (e) { c.err = navigator.onLine === false ? 'There is no signal. Try again when you are connected.' : e.message || 'The search did not work.'; }
    c.busy = ''; redraw();
  },
  async 'course-near'() {
    const c = (ui.course = ui.course || {}); c.busy = 'Finding where you are…'; c.err = ''; redraw();
    try {
      const pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 15000, maximumAge: 600000 }));
      c.busy = 'Searching…'; redraw();
      c.results = await searchCourses('', { lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch (e) { c.err = e && e.code ? 'Your location could not be read. Allow location for this site, or search by name.' : (e && e.message) || 'The search did not work.'; }
    c.busy = ''; redraw();
  },
  async 'course-view'(d) {
    const c = (ui.course = ui.course || {}); c.busy = 'Getting the scorecard…'; c.err = ''; redraw();
    try {
      const det = await getCourse(d.id);
      if (!det.holes.length) throw new Error('That course has no scorecard in the database yet. Pick another, or enter the holes by hand.');
      c.view = det; c.viewTee = ''; c.open = true;
    } catch (e) { c.err = navigator.onLine === false ? 'There is no signal. Try again when you are connected.' : e.message || 'The scorecard could not be loaded.'; }
    c.busy = ''; redraw();
    const h = [...app.querySelectorAll('h2')].find((x) => x.textContent === 'Course'); if (h && c.view) h.scrollIntoView({ block: 'start' });
  },
  'course-use'() {
    const c = ui.course, r = S.draft, det = c && c.view; if (!det) return;
    applyCourse(r, det, c.viewTee || ''); c.view = null; c.open = false; c.results = null; c.edit = false;
    if (!r.look.label || r.look.label === r.courseLabel) r.look.label = r.courseLabel = shortCourse(det.name); // the course name becomes the board's label unless you typed your own
    change();
  },
  'course-back'() { ui.course.view = null; redraw(); },
  'card-edit'() { const c = (ui.course = ui.course || {}); c.edit = !c.edit; redraw(); },
  'course-reset'() { const r = S.draft, k = r.course && r.course.card; if (!k) return; applyCourse(r, { ...r.course, holes: k.holes, tees: k.tees }, r.course.teeKey); change(); },
  'course-open'() { ui.course = { ...(ui.course || {}), open: true, view: null }; redraw(); },
  'course-close'() { ui.course.open = false; redraw(); },
  'course-clear'() { const r = S.draft; if (r.look.label === r.courseLabel) r.look.label = ''; delete r.courseLabel; delete r.course; r.pars = Array(18).fill(4); r.yards = {}; r.si = {}; ui.course = {}; change(); },
  async 'mic-find'() {
    try { ui.mics = await cam.listMics(); ui.msg = ''; }
    catch (e) { ui.msg = e && e.name === 'NotAllowedError' ? 'Microphone access was turned down. Allow the microphone for this site in your browser settings.' : 'Microphones could not be listed on this browser.'; }
    redraw();
  },
  'prof-fill'() { const p = profile(); p.fill = p.fill === false; change(); },
  async 'update-app'() {
    ui.updating = 'Getting the newest version…'; redraw();
    try {
      if ('serviceWorker' in navigator) { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update().catch(() => {}); }
      if (window.caches) for (const k of await caches.keys()) if (k.startsWith('round-reel-shell')) await caches.delete(k); // only the app's own files, never clips
    } catch (e) { /* reload anyway */ }
    location.reload();
  },
  'auth-peek'() { ui.auth.show = !ui.auth.show; redraw(); },
  'sign-out'() { ask('Sign out?', 'Your rounds and clips stay on this phone. You will need a signal to sign back in.', async () => { await signOut(); S.account = null; save(); go(cloudOn() ? 'login' : 'home'); }); },
  pcolor(d) { ui.pcolor = ui.pcolor === +d.i ? -1 : +d.i; redraw(); },
  outro() { ui.outro = true; go('film'); },
  async 'outro-done'() { if (cam.recording()) return; stopCount(); ui.outro = false; stayAwake(false); cam.closeCamera(); go('final'); },
  'note-ok'() { ui.note = null; redraw(); },
  'ask-no'() { ui.ask = null; redraw(); },
  async 'ask-yes'() { if (!ui.ask) return; const run = ui.ask.run; ui.ask = null; await run(); change(); },
  sample(d) { playSample(subject(), d.id); },
  'music-on'() { const k = subject().look, m = musicOf(k); k.music = { ...m, on: !m.on }; if (m.on) { preview(null); ui.playing = ''; } ui.musOpen = true; change(); },
  'music-lift'() { const k = subject().look, m = musicOf(k); k.music = { ...m, lift: !m.lift }; change(); },

  ccarry() { S.draft.custom.carry = S.draft.custom.carry === false; change(); },
  async 'del-bg'(d) { const r = S.draft; r.bgs = (r.bgs || []).filter((x) => x !== d.id); await deleteClip(d.id).catch(() => {}); change(); },
  'crop-cancel'() { ui.crop = null; redraw(); },
  'crop-save'() { S.draft.photos[ui.crop.id] = saveCrop(); ui.crop = null; change(); },
  'del-photo'(d) { delete S.draft.photos[d.id]; change(); },
  'add-player'() { const r = S.draft, n = r.players.length; r.players.push({ id: 'p' + Date.now().toString(36) + n, name: '', team: n % r.teamDefs.length }); change(); },
  'del-player'(d) { const r = S.draft, [p] = r.players.splice(+d.i, 1); delete r.photos[p.id]; change(); },
  'add-team'() { const r = S.draft, free = ['Green', 'Orange', 'Purple', 'Teal'].find((c) => !r.teamDefs.some((t) => t.color === c)) || 'Gold'; r.teamDefs.push({ name: '', color: free }); change(); },
  'del-team'(d) { const r = S.draft, i = +d.i; r.teamDefs.splice(i, 1); r.players.forEach((p) => { if (p.team === i) p.team = 0; else if (p.team > i) p.team--; }); change(); },
  start() {
    const r = S.draft;
    if (r.teams && r.teamDefs.some((t, i) => !r.players.some((p) => p.team === i))) { ui.msg = 'Every team needs at least one player. Go back a step to fix the teams.'; return redraw(); }
    named(r); r.delay = S.lastDelay || 0; r.started = true; r.created = Date.now(); r.look = { ...r.look, tracer: r.look.tracer }; S.rounds.push(r); S.current = r.id;
    S.lastLook = { ...r.look, tracer: false }; // the tracer is off for every new round
    S.draft = null; ui.msg = ''; save(); keepStorage(); go('film');
  },
  side() { ui.side = !ui.side; if (!ui.side) stopCount(); redraw(); },
  tee() { if (cam.recording()) return; stopCount(); ui.side = false; if (cam.micOnly()) cam.closeCamera(); round().stage = 'play'; change(); },
  async camera() {
    const r = round();
    try { await cam.openCamera(liveVideo, lookOf(r).shape); ui.msg = ''; stayAwake(true); }
    catch (e) { ui.msg = e && e.name === 'NotAllowedError' ? 'Camera access was turned down. Allow the camera for this site in your browser settings, or use Upload Video.' : 'The camera could not start: ' + (e.message || e); }
    redraw();
  },
  async mic() {
    try { await cam.openMic(); ui.msg = ''; stayAwake(true); }
    catch (e) { ui.msg = e && e.name === 'NotAllowedError' ? 'Microphone access was turned down. Allow the microphone for this site in your browser settings.' : 'The microphone could not start: ' + (e.message || e); }
    redraw();
  },
  rec() { toggleRecord(); },
  'hole-done'() { const r = round(); if (cam.recording()) return; stopCount(); commitHole(r, r.hole); r.stage = 'recap'; save(); render(); paint(true); },
  replay() { paint(true); },
  next() { const r = round(); if (cam.recording()) return; stopCount(); ui.side = false; r.hole++; r.stage = 'play'; save(); render(); },
  finish() { const r = round(); if (cam.recording()) return; stopCount(); ui.side = false; stayAwake(false); r.done = true; save(); cam.closeCamera(); go('final'); },
  resume() { const r = round(); r.done = false; save(); go('film'); },
  'del-clip'(d) {
    ask('Delete this clip?', 'This permanently deletes the clip from this phone and takes it out of the video. It cannot be undone.', async () => {
      const r = round(); r.clips = r.clips.filter((c) => c.id !== d.id); await deleteClip(d.id).catch(() => {}); save();
    });
  },

  export() { runExport(); },
  async share() { try { await navigator.share({ files: [ui.exp.file] }); } catch (e) { /* closed without saving */ } },
};
const partKey = (it) => (it.k === 'clip' ? it.id : it.k === 'recap' ? 'recap' + it.h : it.k);
const lastLook = () => ({ ...DEFAULT_LOOK, ...(S.lastLook || {}), tracer: false });

// A tap redraws the screen, which would wipe the pressed look before it is seen. The button that
// was tapped is found again after the redraw and lit for a moment.
let tapped = '';
const tapKey = (el) => el.tagName + JSON.stringify(el.dataset);
function flash() {
  if (!tapped) return;
  const el = [...app.querySelectorAll('button')].find((b) => tapKey(b) === tapped);
  tapped = '';
  if (el) { el.classList.add('lit'); setTimeout(() => el.classList.remove('lit'), 320); }
}
document.addEventListener('touchstart', () => {}, { passive: true }); // lets :active work on iPhone
app.addEventListener('click', (ev) => {
  const el = ev.target.closest('button,a,[data-go]'); if (!el || el.disabled) return;
  if (el.tagName === 'BUTTON') { tapped = tapKey(el); el.classList.add('lit'); setTimeout(flash, 0); }
  const d = el.dataset, r = subject(), k = r && r.look;
  if (d.go) return go(d.go);
  if (d.act) return ACT[d.act] && ACT[d.act](d);
  if (d.format) {
    r.format = d.format; if (d.format === 'custom' && !r.custom) r.custom = newCustom();
    // team games switch Sides to Teams; leaving one switches back, unless Teams was picked by hand
    if (TEAM_FORMATS.includes(d.format)) { if (!r.teams) { r.teams = true; r.autoTeams = true; r.players.forEach((p, i) => { if (p.team == null || p.team >= r.teamDefs.length) p.team = i % r.teamDefs.length; }); } }
    else if (r.autoTeams) { r.teams = false; r.autoTeams = false; }
    return change();
  }
  if (d.cscore) { r.custom.score = d.cscore; return change(); }
  if (d.ccount) { r.custom.count = d.ccount; return change(); }
  if (d.cpoint) { r.custom.points[d.cpoint] = Math.max(-10, Math.min(20, r.custom.points[d.cpoint] + +d.d)); return change(); }
  if (d.holes) { r.holes = +d.holes; return change(); }
  if (d.teams) { r.teams = d.teams === '1'; r.autoTeams = false; if (r.teams) r.players.forEach((p, i) => { if (p.team == null || p.team >= r.teamDefs.length) p.team = i % r.teamDefs.length; }); return change(); }
  if (d.preview) { ui.preview = d.preview; redraw(); if (d.preview === 'recap') paint(true); return; }
  if (d.between) { k.between = d.between; ui.preview = 'recap'; return change(); }
  if (d.fit) { k.fit = d.fit; return change(); }
  if (d.glass) { k.glass = d.glass === '1'; return change(); }
  if (d.lookToggle) { k[d.lookToggle] = !k[d.lookToggle]; if (d.lookToggle === 'recap' && k.recap) ui.preview = 'recap';
    if (d.lookToggle === 'tracer' && k.tracer) ui.note = { title: 'Ball Tracer Needs A Steady Camera', text: 'The tracer is a line drawn over the picture, so the phone has to stay completely still for the whole shot. Put it on a tripod or prop it against your bag, behind the golfer and looking down the target line. On a hand held clip the line will drift away from the ball.', more: 'You draw each tracer yourself in the studio. Pause the clip on the hit, tap Draw The Tracer, and trace the ball\u2019s path with a finger. The app turns it into a smooth arc.' };
    return change(); }
  for (const key of ['shape', 'style', 'corner', 'theme', 'accent', 'font', 'icon']) {
    const val = d['look' + key[0].toUpperCase() + key.slice(1)];
    if (val) { k[key] = val; if (key === 'font') loadFonts([val]).then(() => paint()); return change(); }
  }
  const pc = Object.keys(d).find((x) => x.startsWith('playerColor-'));
  if (pc) { r.players[+pc.split('-')[1]].color = d[pc]; ui.pcolor = -1; return change(); }
  const tc = Object.keys(d).find((x) => x.startsWith('teamColor-'));
  if (tc) { r.teamDefs[+tc.split('-')[1]].color = d[tc]; return change(); }
  if (d.track) { const m = musicOf(k); r.look.music = { ...m, track: d.track }; return change(); }
  if (d.authmode) { ui.auth.mode = d.authmode; ui.auth.msg = ''; return redraw(); }
  if (d.tee) { const k = r.course && r.course.card; if (k) applyCourse(r, { ...r.course, holes: k.holes, tees: k.tees }, d.tee, true); return change(); } // only the distances move, so corrected pars stay
  if ('mic' in d && view() === 'settings') { const p = profile(), m = (ui.mics || []).find((x) => x.id === d.mic); p.micId = m ? m.id : ''; p.micName = m ? m.name : ''; cam.setMic(p.micId); return change(); }
  if (d.themePick) { profile().theme = d.themePick; applyTheme(); return change(); }
  if (d.profHoles) { profile().holes = +d.profHoles; return change(); }
  if (d.vtee) { ui.course.viewTee = d.vtee; return redraw(); }
  if (d.trcolor) { r.look.traceColor = d.trcolor; return change(); }
  if (d.hcpmode) { r.hcp = { ...(r.hcp || {}), on: true, mode: d.hcpmode }; return change(); }
  if (d.useTpl) { const t = S.templates.find((x) => x.id === d.useTpl); if (t) { r.look = fullLook(t.look); loadFonts([r.look.font]).then(() => paint()); } return change(); }
  if (d.introBg) { k.introBg = d.introBg; ui.preview = 'intro'; return change(); }
  if (d.finalBg) { k.finalBg = d.finalBg; ui.preview = 'final'; return change(); }
  if (d.mlev) { const it = timeline(r, lookOf(r))[ui.sel]; if (it) { r.mlev = r.mlev || {}; r.mlev[partKey(it)] = +d.mlev; } return change(); }
  if (d.who) { r.extra = d.who === 'extra'; if (!r.extra) r.who = d.who; return change(); }
  if (d.delay) { r.delay = +d.delay; S.lastDelay = r.delay; return change(); }
  if (d.clipwho) { const it = timeline(r, lookOf(r))[ui.sel]; const c = it && r.clips[it.i]; if (c) { c.x = d.clipwho === 'extra'; if (!c.x) { c.who = d.clipwho; delete c.after; if (c.h < 0) c.h = 0; } } return change(); }
  if (d.par) { r.pars[r.hole] = +d.par; return change(); }
  if (d.score) { setScore(r, +d.h, d.score, +d.d); return change(); }
  if (d.sel) { ui.sel = +d.sel; return redraw(); }
  if (d.size) { ui.size = +d.size; return redraw(); }
});
app.addEventListener('input', (ev) => {
  const el = ev.target, d = el.dataset, r = subject();
  if (d.prof) { const p = profile(); if (d.prof === 'name') p.named = true; p[d.prof] = d.prof === 'hcp' ? (el.value === '' ? '' : Math.max(0, Math.min(54, Math.round(+el.value) || 0))) : el.value; save(); }
  else if (d.club) { const p = profile(), n = parseInt(el.value, 10); if (n > 0) p.clubs[d.club] = Math.min(400, n); else delete p.clubs[d.club]; save(); }
  else if (d.playerName != null) { r.players[+d.playerName].name = el.value; save(); }
  else if (d.hcp != null) { const n = Math.max(0, Math.min(54, Math.round(+el.value || 0))); r.players[+d.hcp].hcp = n; save(); }
  else if ('trdur' in d) { const it = timeline(r, lookOf(r))[ui.sel], c = it && r.clips[it.i]; if (c && c.tr) { c.tr.dur = +el.value; const o = document.getElementById('trdur'); if (o) o.textContent = c.tr.dur.toFixed(1) + ' seconds'; save(); } }
  else if (d.ch) { // a correction in the hole by hole table
    const h = +d.h, n = parseInt(el.value, 10); r.si = r.si || {};
    if (d.ch === 'par') r.pars[h] = n || 4;
    else if (d.ch === 'yards') { if (n > 0) r.yards[h] = Math.min(999, n); else delete r.yards[h]; }
    else if (n > 0) r.si[h] = Math.min(18, n); else delete r.si[h];
    const tp = document.getElementById('edpar'), ty = document.getElementById('edyds');
    if (tp) tp.textContent = r.pars.slice(0, r.holes).reduce((a, b) => a + b, 0);
    if (ty) ty.textContent = Object.entries(r.yards).filter(([k]) => +k < r.holes).reduce((a, [, y]) => a + y, 0).toLocaleString();
    save();
  }
  else if ('si' in d) { const n = parseInt(el.value, 10); r.si = r.si || {}; if (n > 0) r.si[r.hole] = Math.min(18, n); else delete r.si[r.hole]; save(); }
  else if (el.form && 'auth' in el.form.dataset) { ui.auth[el.name === 'password' ? 'pw' : el.name] = el.value; }
  else if ('courseQ' in d) { ui.course = ui.course || {}; ui.course.q = el.value; }
  else if ('tplName' in d) { r.tplName = el.value; save(); }
  else if ('saveName' in d) { ui.saveName = el.value; }
  else if ('customName' in d) { r.custom.name = el.value; save(); }
  else if (d.teamName != null) { r.teamDefs[+d.teamName].name = el.value; save(); }
  else if ('lookLabel' in d) { r.look.label = el.value; save(); paint(); }
  else if ('musvol' in d) { r.look.music = { ...musicOf(r.look), vol: +el.value }; save(); }
  else if ('camzoom' in d) { // left is normal; the phone's own zoom is used when it allows, otherwise the picture is cropped
    ui.zoom = +el.value; const zv = document.getElementById('zoomval'); if (zv) zv.textContent = ui.zoom.toFixed(1) + '×';
    cam.setZoom(ui.zoom).then((ok) => { ui.hwZoom = ok; });
  }
  else if ('zoom' in d) { ui.crop.zoom = +el.value; paintCrop(); }
  else if ('yards' in d) { const n = parseInt(el.value, 10); if (n > 0) r.yards[r.hole] = Math.min(999, n); else delete r.yards[r.hole]; save(); paint(); }
  else if ('cap' in d) { const it = timeline(r, lookOf(r))[ui.sel], c = it && r.clips[it.i]; if (c) { c.cap = retime(c, el.value); save(); paint(); } }
  else if (d.trim) {
    const it = timeline(r, lookOf(r))[ui.sel], c = it && r.clips[it.i]; if (!c) return;
    const val = +el.value;
    if (d.trim === 'a') c.a = Math.min(val, c.b - 0.2); else c.b = Math.max(val, c.a + 0.2);
    c.a = Math.max(0, c.a); c.b = Math.min(c.dur, c.b);
    const vid = document.getElementById('clipv'); if (vid) { try { vid.currentTime = d.trim === 'a' ? c.a : Math.max(c.a, c.b - 0.05); } catch (e) { /* not loaded yet */ } }
    save();
  }
});
app.addEventListener('change', async (ev) => {
  const el = ev.target, d = el.dataset, r = subject();
  if (d.playerTeam != null) { r.players[+d.playerTeam].team = +el.value; return change(); }
  if ('start' in d) { // the course's numbers follow the new first hole
    r.start = +el.value || 0; const k = r.course && r.course.card; if (k) applyCourse(r, { ...r.course, holes: k.holes, tees: k.tees }, r.course.teeKey);
    return change();
  }
  if (d.photo && el.files[0]) { try { await openCrop(d.photo, el.files[0]); } catch (e) { ui.msg = 'That photo could not be read.'; } return redraw(); }
  if ('musfile' in d && el.files[0]) {
    const f = el.files[0];
    try {
      await decodeFile(f); // make sure this browser can read it before keeping it
      if (r.musicFile) await deleteClip(r.musicFile.id).catch(() => {});
      const id = 'mu' + Date.now().toString(36); await putClip(id, f);
      r.musicFile = { id, name: f.name.replace(/\.[^.]+$/, '').slice(0, 40) }; ownFor = ''; r.look.music = { ...musicOf(r.look), on: true, track: 'own' };
    } catch (e) { ui.msg = 'That music file could not be read. Try an MP3 or M4A file.'; }
    return change();
  }
  if ('bgs' in d && el.files.length) { try { await addBgs(r, [...el.files]); } catch (e) { ui.msg = 'A photo could not be read.'; } return change(); }
  if ('import' in d && el.files.length) return importFiles([...el.files]);
  if (d.trim || 'si' in d) redraw();
  // A name is finished when its field is left. If that was a tap into another field, redrawing now would
  // throw away the keyboard, so the redraw waits for the next change.
  if (d.playerName != null || d.teamName != null || d.hcp != null || d.ch) setTimeout(() => { const f = document.activeElement; if (!(f && f.matches && f.matches('input[type=text],input[type=number]'))) redraw(); }, 0);
});
app.addEventListener('submit', (ev) => { if ('auth' in ev.target.dataset) { ev.preventDefault(); submitAuth(); } });
app.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.dataset && 'courseQ' in ev.target.dataset) { ev.preventDefault(); ev.target.blur(); ACT['course-search'](); } });
// drag to move the photo in the cropper
let dragAt = null;
app.addEventListener('pointerdown', (ev) => { if (ev.target.id === 'cropcv') { dragAt = [ev.clientX, ev.clientY]; ev.target.setPointerCapture(ev.pointerId); } });
app.addEventListener('pointermove', (ev) => { if (!dragAt || !ui.crop) return; ui.crop.x += ev.clientX - dragAt[0]; ui.crop.y += ev.clientY - dragAt[1]; dragAt = [ev.clientX, ev.clientY]; paintCrop(); });
// drawing a tracer: the finger line is shown as it is drawn, then replaced by the arc that fits it
const drawPoint = (ev) => { const cv = document.getElementById('cv'), b = cv.getBoundingClientRect(); return [(ev.clientX - b.left) / b.width * cv.width, (ev.clientY - b.top) / b.height * cv.height]; };
app.addEventListener('pointerdown', (ev) => { if (!ui.draw || ev.target.id !== 'cv') return; ev.preventDefault(); ui.draw.pts = [drawPoint(ev)]; ev.target.setPointerCapture(ev.pointerId); });
app.addEventListener('pointermove', (ev) => {
  if (!ui.draw || !ui.draw.pts) return;
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d'), a = ui.draw.pts[ui.draw.pts.length - 1], b = drawPoint(ev); ui.draw.pts.push(b);
  ctx.lineCap = 'round'; ctx.lineWidth = cv.width * 0.005; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
});
const endDraw = () => {
  if (!ui.draw || !ui.draw.pts) return;
  const r = round(), it = timeline(r, lookOf(r))[ui.sel], c = it && r.clips[it.i], cv = document.getElementById('cv');
  const m = c && cv && traceMap(c.w, c.vh, cv.width, cv.height, false), q = m && fitArc(ui.draw.pts.map((p) => m.from(p[0], p[1])));
  if (q) { c.tr = { q, t0: Math.max(0, Math.round(ui.draw.t0 * 100) / 100), dur: (c.tr && c.tr.dur) || 3 }; r.look.tracer = true; ui.draw = null; ui.msg = ''; }
  else { ui.draw.pts = null; ui.msg = 'That was too short to be a ball flight. Drag from the ball to where it lands.'; }
  change();
};
app.addEventListener('pointerup', endDraw);
app.addEventListener('pointerup', () => { dragAt = null; });
app.addEventListener('pointercancel', () => { dragAt = null; if (ui.draw) { ui.draw.pts = null; redraw(); } });
// The app does not zoom. Safari ignores the viewport setting for pinch, so the gesture is stopped here too.
['gesturestart', 'gesturechange'].forEach((n) => document.addEventListener(n, (ev) => ev.preventDefault(), { passive: false }));
window.addEventListener('hashchange', () => { ui.side = false; if (view() !== 'film') ui.outro = false; ui.msg = ''; ui.ask = null; if (ui.playing) { preview(null); ui.playing = ''; } render(); if (view() === 'home') measureStorage(); if (!['studio', 'studios'].includes(view())) ui.back = ''; });
// the screen lock is dropped when the app goes to the background, so take it again on return
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && cam.cameraOpen()) stayAwake(true); });
window.addEventListener('pagehide', () => { if (!cam.recording()) cam.closeCamera(); });

loadFonts().then(() => paint());
sceneReady.then(() => paint());
applyTheme();
cam.setMic(profile().micId);
measureStorage();
render();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
