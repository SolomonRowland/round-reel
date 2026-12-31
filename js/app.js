// The screens. State lives in one object, every change saves it and redraws the current screen.

import { tidyTitles, titleCase } from './titles.js';
import {
  FORMATS, COLORS, DEFAULT_LOOK, PRO_MATCH_LOOK, QUICK_MATCH_LOOK, PRO_EXTRAS, PRO_STANDARD, firstName as shortName, RECAP_GROW_SECONDS, newRound, formatName, parOf, units, got, teamEntry, played, stats, awards,
  boardModel, reelModel, fullModel, introModel, finalModel, finalCardModel, meetModel, holeCardModel, statsModel, highlightReel, youtubeKit, MEET_SECONDS, POP_SECONDS, SET_SECONDS, resultWord, hasMoment, STATUS_SECONDS, INTRO_SECONDS, timeline, commitHole, setScore, scoreWord, fmtPar,
  nextShot, SCORINGS, COUNTS, POINT_ROWS, newCustom, rules, SOLO_COLORS, sides, sideHole, sidePar, sharedStrokes, shotKey, strokesOn, holeNo, hcpAllowed, hcpStartOk, hcpMode, strokesGiven, strokesOnHole, strokeIndex, net,
  IDEAS, ideaOf, applyIdea, dropIdea, partKey, shortCut, shortLook, CLUBS, clubName, suggestClub, infoModel, lowerModel, LOWER_SECONDS, COUNT_SECONDS, COUNTERS, CONTESTS, contestRows, contestHole, recordOf,
  at, isMulti, stretches, stretchHoles, MAX_STRETCHES,
} from './engine.js';
import { FONTS, ICON_NAMES, iconPaths, drawSetTag, drawBoard, drawFull, drawCard, setCardLogo, drawMeet, drawMeetBack, drawHoleCard, drawPop, drawStatus, drawStats, drawInfo, drawLower, drawCount, drawMark, drawThumb, drawReplayTag, drawScene, drawPlain, drawCover, boardRect, loadFonts, sceneReady, traceMap, drawTrace, TRACE_COLORS, TRACE_DEFAULT, TRACE_STYLES, TRACE_WIDTHS, drawCaption, CARD_STYLES } from './graphics.js';
import { captionAt, retime, speechOf, scrubCaptions } from './captions.js';
import { hitMoment } from './tracer.js';
import { loadState, saveState, putClip, getClip, deleteClip, keepStorage, putPart, getParts, deleteParts, sweepParts } from './store.js';
import * as cam from './capture.js';
import { cloudOn, signUp, signIn, signOut, explain, sendReset, readRecovery, setNewPassword, deleteAccount, noteAgreement } from './account.js';
import { SUPPORT } from './config.js';
import { invite, readInvite, clipName, readName, tail, readTail, TAIL_MAX, placeHole, placeIndex, cameras } from './group.js';
import { searchCourses, getCourse, applyCourse, courseEdits } from './courses.js';
import { CHANGES, HELP, versionName, FIRST } from './settings.js';
import { TRACKS, LEVELS, DEFAULT_MUSIC, LIFT, loadTrack, decodeFile, bedGain, preview, unlock } from './music.js';


const VERSION = 153; // the release count, which only goes up. People see its name instead: 79 is Version 1.0, 80 is 1.1, and so on
const VNAME = versionName(VERSION); // shown on the home page so it is easy to tell which release a phone has
const S = Object.assign({ rounds: [], templates: [], draft: null, current: null }, loadState() || {});
for (const r of S.rounds || []) for (const c of r.clips || []) if (c.cap) c.cap = scrubCaptions(c.cap); // captions written before labels such as "Transcribed:" were taken out everywhere
// Pro Layout is on every phone: the app's best, ready to use. It can be edited and put back, but not deleted.
const proTpl = () => S.templates.find((t) => t.id === 'pro') || S.templates.find((t) => t.pro);
const BUILT = { pro: ['Pro', PRO_MATCH_LOOK], quick: ['Quick Start', QUICK_MATCH_LOOK] }; // one of each. Both carry what a match adds, and `lookOf` leaves that out of a round with one side
const proBase = (t) => (BUILT[t && t.id] || BUILT.pro)[1]; // how each built-in layout came
const tplById = (id) => S.templates.find((t) => t.id === id);
if (!proTpl()) { S.templates.unshift({ id: 'pro', name: 'Pro', pro: true, look: JSON.parse(JSON.stringify(PRO_MATCH_LOOK)) }); S.proRev = 6; }
// Version 1.8 added the best of the new cards to Pro Layout. A phone that already had it gets them once; what was changed by hand is kept.
if (!S.proRev || S.proRev < 2) { Object.assign(proTpl().look, PRO_EXTRAS); S.proRev = 2; }
// Version 2.1 made Pro Layout's scoreboard the compact one, which covers about a third less of the picture.
if (S.proRev < 3) { proTpl().look.full = false; S.proRev = 3; }
// rounds are always landscape now: a layout or a round being set up that was upright is turned
for (const t of S.templates) if (t.look) { if (t.look.shape === 'tall') t.look.shape = 'wide'; t.look.fit = 'fill'; }
if (S.draft && S.draft.look) { S.draft.look.shape = 'wide'; S.draft.look.fit = 'fill'; } // and every clip fills the frame, however the phone was held
// the hitter line is the name and the shot number: the hole line above it already gives the yardage
if (S.proRev < 4) { proTpl().look.shotInfo = false; proTpl().look.bag = false; S.proRev = 4; } // and the bag card is his to switch on
if (S.proRev < 5) { const k = proTpl().look; k.music = { ...(k.music || {}), on: true, track: 'sunny' }; if (k.music.vol == null) k.music.vol = 0.4; S.proRev = 5; } // the Pro Layout plays Sunny Afternoon Groove
// Version 12.3 trimmed Pro Layout to what every round has. The cards for one kind of round are chosen on the round instead. White was the old accent; one changed by hand is kept.
if (S.proRev < 6) { const k = proTpl().look; Object.assign(k, PRO_STANDARD); if (k.accent === 'White') k.accent = 'Blue'; S.proRev = 6; }
// Version 16.2: one Pro layout and one Quick Start layout. Each fits the round it is used on: a round with one side leaves out what needs an opponent.
if (!tplById('quick')) S.templates.splice(S.templates.indexOf(proTpl()) + 1, 0, { id: 'quick', name: 'Quick Start', pro: true, look: JSON.parse(JSON.stringify(QUICK_MATCH_LOOK)) });
if (S.proRev < 7) { const p = proTpl(), q = tplById('quick'); if (/^Pro (Solo|Layout)$/.test(p.name)) p.name = 'Pro'; if (q.name === 'Quick Start Solo') q.name = 'Quick Start';
  Object.assign(p.look, { h2h: true, potr: true }); q.look.status = true; S.templates = S.templates.filter((t) => t.id !== 'pro-match' && t.id !== 'quick-match'); S.proRev = 7; }
let keptVideo = null; // the Studio's loaded video, carried across a redraw
const ui = { preview: 'play', sel: 0, msg: '', busy: '', confirm: '', exp: null, size: 0, folds: {} };
/** The size the finished video is built at: Full HD, always. Larger sizes asked too much of a phone's browser. RR_SIZE is a switch for the tests, which build small to save time. */
const sizeFor = () => window.RR_SIZE || 1080;
const app = document.getElementById('app');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const where = () => (location.hash || '#home').slice(1);
const view = () => where().split('/')[0]; // the screen. Anything after a slash is a page inside it, as in settings/help/tracer
const sub = () => where().split('/').slice(1);
const go = (v) => { if (where() === v) render(); else location.hash = v; };
const save = () => { if (!saveState(S)) ui.msg = 'This device is out of room for saved data. Delete an old round to free some.'; };
const round = () => S.rounds.find((r) => r.id === S.current) || null;
const subject = () => (view() === 'roster' ? round() : view() === 'players' || view() === 'look' ? S.draft : view() === 'layout' ? S.tdraft : round());
/*
 * What a round shows is its layout, fitted to the round and to the plan. `r.look` is what was chosen and is never changed
 * by this, so switching back to Pro, or adding a second player, brings everything back.
 */
const VERSUS = ['h2h', 'stakes', 'status', 'contest', 'potr']; // these need an opponent: two players, or two teams
const SOLO_OFF = { h2h: false, stakes: false, status: false, contest: false, potr: false };
const FREE_OFF = { replay: false, captions: false, style: 'Broadcast', logo: '', h2h: false, bag: false, stakes: false, flyover: false, lower: false, contest: false, turn: false, counter: '', potr: false, stats: false };
/** True when the round has someone to play against. A layout being designed has no players yet, so nothing is held back. */
const versus = (r) => !r || !r.players || 'tplName' in r || !!r.reel || sides(r).length > 1;
const lookOf = (r) => { const k = (r && r.look) || DEFAULT_LOOK, solo = !versus(r), free = !pro(); return solo || free ? { ...k, ...(free ? FREE_OFF : {}), ...(solo ? SOLO_OFF : {}) } : k; };
const size = (look) => (look.shape === 'tall' ? [720, 1280] : [1280, 720]);
const time = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const pName = (p, i) => p.name.trim() || 'Player ' + (i + 1);
const tName = (t) => t.name.trim() || 'Team ' + t.color;
/** Empty name fields fall back to their hints. */
function named(r) { r.players.forEach((p, i) => { p.name = pName(p, i); }); r.teamDefs.forEach((t) => { t.name = tName(t); }); return r; }
const TEAM_FORMATS = ['bestball', 'scramble', 'shamble', 'altshot'];
const mb = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB');
const roundSize = (r) => r.clips.reduce((a, c) => a + (c.size || 0), 0);
async function measureStorage() { try { const e = await navigator.storage.estimate(); const was = ui.store && ui.store.usage, kept = navigator.storage.persisted ? await navigator.storage.persisted() : null; ui.store = { usage: e.usage || 0, quota: e.quota || 0, kept }; if (was !== ui.store.usage && view() === 'home') redraw(); } catch (e) { /* not supported */ } }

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
/*
 * Plans. Nothing is charged yet and every phone starts on Pro, with everything unlocked. Settings, Subscription can switch
 * the view to Free, so the limits can be seen and tried: what Free leaves out carries a Pro tag, and tapping it says so.
 * `proOnly` is the one place that decides what is locked.
 */
const pro = () => S.plan !== 'free';
const FREE_PLAYERS = 4, FREE_TRACERS = 3, RR_MARK = 'icons/icon-512.png';
function proOnly(el, d) {
  if (pro()) return '';
  const r = subject(), a = d.act;
  if (a === 'add-player' && r && r.players && r.players.length >= FREE_PLAYERS) return 'More than 4 players';
  if (d.ltab === 'adv') return 'Advanced layout settings';
  if (d.lookStyle && d.lookStyle !== 'Broadcast') return 'Every scoreboard style';
  if (d.lookToggle && d.lookToggle in FREE_OFF) return d.lookToggle === 'replay' ? 'Slow-motion replays' : d.lookToggle === 'captions' ? 'Captions' : 'This card';
  if (a === 'trace-next' || (a === 'trace-edit' && !(selClip() || {}).tr)) { const rr = round(); if (rr && rr.clips.filter((c) => c.tr).length >= FREE_TRACERS) return 'More than 3 shot tracers in a video'; }
  if (d.track && d.track !== DEFAULT_MUSIC.track) return 'Every song';
  if ((a === 'tpl-use' || a === 'tpl-edit') && d.id !== 'quick') return 'The Pro layout';
  if (d.useTpl && d.useTpl !== 'quick') return 'The Pro layout';
  if (a === 'tpl-new' || a === 'tpl-edit' || a === 'tpl-save' || a === 'tpl-keep' || a === 'tpl-pro-reset') return 'Saving your own layouts';
  if (a === 'pro-latest') return 'The Pro layout';
  if (a === 'cap-on' || a === 'cap-write' || a === 'vo-rec') return 'Captions and voiceover';
  if (a === 'export-hl' || a === 'export-short') return 'Highlights and Shorts';
  if (a === 'thumb' || a === 'thumb-save' || a === 'yt-copy') return 'The YouTube title, description and thumbnail';
  if (el.tagName === 'LABEL' && el.querySelector('[data-logo]')) return 'Your logo on the video';
  if (el.tagName === 'LABEL' && el.querySelector('[data-musfile]')) return 'Your own music';
  return '';
}
const proNote = (what) => { ui.note = { title: 'This Comes With Pro', text: what + ' is part of the Pro plan. You are viewing Round Reel as the Free plan.', more: 'Switch the view in Settings, Subscription.' }; redraw(); };
/** After a redraw on the Free view, everything Free leaves out gets a Pro tag. */
function tagPro() {
  if (pro()) return;
  for (const el of app.querySelectorAll('button,label')) { if (el.querySelector('.protag') || !proOnly(el, el.dataset)) continue; el.classList.add('prolock'); const t = document.createElement('i'); t.className = 'pill best protag'; t.textContent = 'Pro'; const sw = el.classList.contains('toggle') && el.querySelector('.track'); if (sw) { t.style.marginLeft = 'auto'; el.insertBefore(t, sw); } else el.appendChild(t); }
}
/** The channel logo as a picture, once it has loaded. It is kept small, inside the layout itself, so templates carry it. */
function logoOf(k) {
  const url = pro() ? (k && k.logo) || profile().logo : RR_MARK; if (!url) return null; // a layout's own logo, or else the one on the Profile. Free videos carry the Round Reel mark
  let img = imgCache.get(url);
  if (!img) { img = new Image(); img.onload = () => paint(); img.src = url; imgCache.set(url, img); }
  return img.complete && img.naturalWidth ? img : null;
}
async function readLogo(file) {
  const bmp = await createImageBitmap(file), s = Math.min(1, 240 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const png = c.toDataURL('image/png'); return png.length < 200000 ? png : c.toDataURL('image/jpeg', 0.85);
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
/** The course photo behind a flyover hole card: any photo the round has, whatever shows between holes. */
function flyPic(r, h) { const ids = r.bgs || []; return ids.length ? bgOf(ids[h % ids.length]).img : null; }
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
const musicOf = (k) => { const m = { ...DEFAULT_MUSIC, ...(k.music || {}) }; if (m.track !== 'own' && !TRACKS.some((t) => t.id === m.track)) m.track = DEFAULT_MUSIC.track; return m; }; // a song that has left the list gives the default one
let ownTrack = null, ownFor = ''; // the user's own file, decoded once
async function trackFor(r, m) {
  if (m.track !== 'own') return loadTrack(m.track);
  if (!r.musicFile) return loadTrack(DEFAULT_MUSIC.track);
  if (ownFor !== r.musicFile.id) { const blob = await getClip(r.musicFile.id); ownTrack = await decodeFile(blob); ownFor = r.musicFile.id; }
  return ownTrack;
}
/** Everything the export needs to lay the music under the video. */
async function musicForExport(r, k) {
  const m = musicOf(k);
  if (!m.on) return null;
  const t = await trackFor(r, m);
  return { L: t.L, R: t.R, gain: bedGain(m.vol), lift: m.lift, liftBy: LIFT, duck: m.duck !== false, levels: r.mlev || {} };
}
async function playSample(r, id) {
  if (ui.playing === id) { preview(null); ui.playing = ''; return redraw(); }
  unlock(); // inside the tap, or a phone keeps the speaker shut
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
  return `<div class="card"><button class="toggle" data-act="music-on" aria-pressed="${m.on}"><span>Background music<br><span class="muted">A beat under the whole video. It is added when the video is built, never while filming.</span></span><span class="track"><i></i></span></button></div>
  ${m.on ? `<div class="card">${TRACKS.map((t) => row(t.id, t.name, t.mood)).join('')}${r.musicFile ? row('own', r.musicFile.name, 'Your own file') : ''}</div>
    ${noFile ? '' : `<label class="btn">${r.musicFile ? 'Change My Own Music File' : 'Use My Own Music File'}<input type="file" accept="audio/*,.mp3,.m4a,.wav,.aac" data-musfile></label>`}
    <label class="col" style="gap:0">Volume<input type="range" min="0.1" max="1" step="0.05" value="${m.vol}" data-musvol aria-label="Music volume"></label>
    <div class="card"><button class="toggle" data-act="music-duck" aria-pressed="${m.duck !== false}"><span>Lower when someone talks<br><span class="muted">The music dips under voices and comes back when they stop</span></span><span class="track"><i></i></span></button></div>
    <div class="card"><button class="toggle" data-act="music-lift" aria-pressed="${m.lift}"><span>Lift on the cards<br><span class="muted">A little louder on the opening, scorecards and final card, then back down for the golf</span></span><span class="track"><i></i></span></button></div>
    <p class="muted">Tap play to hear a sample. Music from Spotify or Apple Music cannot be used, because those apps do not allow their songs to be copied into a video. A file you own works.</p>` : ''}
  <div class="card"><button class="toggle" data-act="clean-sound" aria-pressed="${k.clean !== false}"><span>Clean Up Clip Sound<br><span class="muted">Cuts wind rumble and evens out voices when the video is built</span></span><span class="track"><i></i></span></button></div>`;
}
/** A small confirm screen before anything is deleted for good. */
/**
 * While the video is being built a screen says so and keeps the phone awake. It can be put away, and the build carries on
 * behind whatever page is open, shown as a small bar above the bottom of the screen. The work stops only if the app
 * itself is left or the screen goes off, which is the phone's rule and not the app's.
 */
const building = () => { const j = ui.job; return j && j.running ? (j.min ? `<button class="buildpill" data-act="build-show" aria-label="Building your video. Tap to see it."><span class="prog"><i id="progbar" style="width:${Math.round((j.p || 0) * 100)}%"></i></span><span id="proglabel">${esc(j.label || 'Starting')}</span></button>`
  : `<div class="modal dark" role="alertdialog" aria-label="Building your video"><div class="col" style="align-items:stretch;gap:14px;max-width:340px;width:100%;color:#fff">
  <h2 style="color:#fff;font-size:26px">Building Your Video</h2>
  <div class="prog" style="margin:0"><i id="progbar" style="width:${Math.round((j.p || 0) * 100)}%"></i></div><span id="proglabel">${esc(j.label || 'Starting')}</span>
  <button class="btn" data-act="build-min">Keep Using the App</button>
  <p style="color:#B9C4BE">The build carries on while you use other pages. Keep Round Reel on the screen: the phone pauses the build if you switch apps or press the side button.</p></div></div>`)
  : ui.built ? `<button class="buildpill done" data-act="build-open">${ui.built.error ? 'The video could not be built. Tap to see why.' : 'Your video is ready. Tap to open it.'}</button>` : ''; };
const asker = () => (ui.ask ? `<div class="modal" role="alertdialog" aria-label="${esc(ui.ask.title)}"><div class="sheet col" style="align-items:stretch">
  <h2 style="color:var(--ink);font-size:24px">${esc(ui.ask.title)}</h2><p>${esc(ui.ask.text)}</p>
  <div class="row"><button class="btn grow" data-act="ask-no">Cancel</button><button class="btn grow solid-danger" data-act="ask-yes">${esc(ui.ask.yes || 'Delete')}</button></div></div></div>` : '');
/** What a layout has switched on that this round has nothing for yet, such as photos. Each has where to go to fill it in. */
function missing(r) {
  const k = lookOf(r), out = [], names = (list) => list.map((p) => pName(p, r.players.indexOf(p))).join(', ');
  const noPhoto = r.players.filter((p) => !(r.photos || {})[p.id]);
  if (noPhoto.length && (k.photoBoard || k.photoCards || (k.meet && k.meetPhoto !== false))) out.push({ t: 'Player photos', x: 'No photo yet for ' + names(noPhoto) + '.', go: 'players' });
  const noAbout = r.players.filter((p) => !(p.nick || p.from || p.known || p.fun));
  if (k.meet && noAbout.length) out.push({ t: 'Player intro cards', x: 'Nothing under About yet for ' + names(noAbout) + '.', go: 'players' });
  // The stakes, a shot challenge, the bag and head to head are not listed: those cards wait quietly and show once there is something for them.
  if (k.recap && k.between === 'photo' && !(r.bgs || []).length) out.push({ t: 'Photos behind the scorecard', x: 'Your Photos is chosen, and no photos are added.', go: 'look' });
  return out;
}
const misser = () => (ui.miss ? `<div class="modal" role="alertdialog" aria-label="Quick note"><div class="sheet col" style="align-items:stretch">
  <h2 style="color:var(--ink);font-size:24px">Quick Note</h2><p>These are switched on in your layout, and are not filled in yet:</p>
  <ul class="miss">${ui.miss.map((m) => `<li><b>${esc(m.t)}</b><br><span class="muted">${esc(m.x)}</span></li>`).join('')}</ul>
  <button class="btn primary" data-act="miss-fix">Go Back and Fill Them In</button><button class="btn" data-act="miss-skip">Skip and Start Filming</button></div></div>` : '');
/** A small notice with one button, for something the user should know before going on. */
const noter = () => (ui.note ? `<div class="modal" role="alertdialog" aria-label="${esc(ui.note.title)}"><div class="sheet col" style="align-items:stretch">
  <h2 style="color:var(--ink);font-size:24px">${esc(ui.note.title)}</h2><p>${esc(ui.note.text)}</p>${ui.note.more ? `<p class="muted">${esc(ui.note.more)}</p>` : ''}
  <button class="btn primary" data-act="note-ok">Got It</button></div></div>` : '');
/** Every delete in the app goes through this one small page: what will go, then Cancel or the action. */
const ask = (title, text, run, yes = 'Delete') => { ui.ask = { title, text, run, yes }; redraw(); };

const cropper = () => (ui.crop ? `<div class="modal" role="dialog" aria-label="Crop the photo"><div class="sheet col">
  <h2>Move and Zoom</h2><canvas id="cropcv" width="${CROP * 2}" height="${CROP * 2}" style="width:${CROP}px;height:${CROP}px"></canvas>
  <label class="col" style="gap:0;width:100%">Zoom<input type="range" min="1" max="4" step="0.01" value="${ui.crop.zoom}" data-zoom></label>
  <p class="muted">Drag the photo so the face sits inside the circle.</p>
  <div class="row" style="width:100%"><button class="btn grow" data-act="crop-cancel">Cancel</button><button class="btn primary grow" data-act="crop-save">Use Photo</button></div></div></div>` : '');

/* ---------- small pieces of markup ---------- */
const svg = (paths, extra = '') => `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" ${extra}>${paths.map((d) => `<path d="${d}"/>`).join('')}</svg>`;
const CAMERA = ['M4 6h10a2 2 0 0 1 2 2v1.5l4-2.5v10l-4-2.5V16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z'];
const BACK = ['M15 4l-8 8 8 8 1.6-1.6L10.2 12l6.4-6.4z'];
const head = (title, back, step) => `<div class="bar"><button class="btn icon" data-go="${back}" aria-label="Back">${svg(BACK)}</button><span class="step">${step || ''}</span><span style="width:48px"></span></div><h1>${title}</h1>`;
const tgl = (key, label, on) => { // the layout page shows every change in its preview, so its switches carry no notes
  if (VERSUS.includes(key) && !versus(subject())) return `<button class="toggle solo" data-look-toggle="${key}" aria-pressed="false" aria-disabled="true"><span>${label}</span><i class="pill">Match</i><span class="track"><i></i></span></button>`; // nobody to play against
  return toggle(key, label, on); };
const toggle = (key, label, on, note) => `<button class="toggle" data-look-toggle="${key}" aria-pressed="${!!on}"><span>${label}${note ? `<br><span class="muted">${note}</span>` : ''}</span><span class="track"><i></i></span></button>`;
// A dropdown: one button that shows the current choice, and opens the full list when tapped. Picking redraws the screen, which shuts it.
const dropdown = (id, label, title, inner) => `<details class="dd" data-dd="${id}"><summary aria-label="${esc(label)}"><span>${esc(title)}</span></summary><div class="ddlist">${inner}</div></details>`;
const chips = (attr, list, cur) => list.map((x) => `<button class="chip" data-${attr}="${esc(x.id ?? x)}" aria-pressed="${(x.id ?? x) === cur}">${esc(x.name ?? x)}</button>`).join('');
/** The colour a player is shown in: the team's colour in a team game, otherwise the player's own. */
const sideColor = (r, p, i) => (r.teams ? COLORS[(r.teamDefs[p.team] || r.teamDefs[0]).color] : COLORS[p.color] || COLORS[SOLO_COLORS[i % SOLO_COLORS.length]]);
const swatches = (attr, cur) => `<div class="sws">${Object.entries(COLORS).map(([n, c]) => `<button class="sw" style="background:${c}" data-${attr}="${n}" aria-pressed="${n === cur}" aria-label="${n}" title="${n}"></button>`).join('')}</div>`;
const frame = (look, inner = '') => `<div class="frame ${look.shape === 'tall' ? 'tall' : ''}" id="frame">${inner}<canvas id="cv" class="over" width="${size(look)[0]}" height="${size(look)[1]}"></canvas></div>`;
// Room left for clips. Under about 300 MB a few more shots can fill the phone, and a full phone drops the clip being recorded.
const LOW_SPACE = 300 * 1048576;
const spaceLeft = () => (ui.store && ui.store.quota ? Math.max(0, ui.store.quota - ui.store.usage) : Infinity);
const spaceWarn = () => (spaceLeft() < LOW_SPACE && ['film', 'studio', 'final'].includes(view()) ? `<p class="warn" role="status">Storage is almost full: about ${mb(spaceLeft())} left. Build and save your video, or back up your clips, then delete an old round.</p>` : '');
const message = () => (ui.msg ? `<p class="warn" role="status">${esc(ui.msg)}</p>` : '') + spaceWarn();

/* ---------- screens ---------- */
/*
 * Round Reel has two workspaces: Phone (this app) and Crew (the pages under crew/). The choice is kept under
 * WS_KEY, so the app opens where it was left; index.html sends a Crew user straight there.
 * The switch is a link, not a button, because it leaves this page.
 */
const WS_KEY = 'round-reel-workspace';
const workspaceSwitch = () => `<span class="ws" role="group" aria-label="Workspace"><span aria-current="true">Phone</span><a href="crew/" data-ws="crew">Crew</a></span>`;
document.addEventListener('click', (ev) => { const a = ev.target.closest && ev.target.closest('[data-ws]'); if (a) { try { localStorage.setItem(WS_KEY, a.dataset.ws); } catch (e) { /* the link still works */ } } });
/** The front door: a brand new user picks a workspace before anything else. Tests skip it unless they ask for it with RR_DOOR. */
function frontDoor() {
  let due = false;
  try { due = !localStorage.getItem(WS_KEY) && !localStorage.getItem(TOUR_KEY) && (window.RR_DOOR != null ? !!window.RR_DOOR : !navigator.webdriver); } catch (e) { /* private mode: straight to the Phone workspace */ }
  if (!due) return;
  const el = document.createElement('div'); el.className = 'door'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Choose a workspace');
  el.innerHTML = `<div class="doorsheet col"><span class="mark big">ROUND<b>REEL</b></span><h1>Golf Videos, Made Simple</h1><p>What are you filming? You can switch any time from the top of the home page.</p>
    <button class="doorpick" data-door="phone"><b>With My Phone</b><span>Film a round, tap in the scores, and get one finished video with a scoreboard on it.</span></button>
    <button class="doorpick" data-door="crew"><b>With a Crew</b><span>Plan the shoot, give everyone a job, and log every shot, note, camera and mic on one timeline. For 2 to 30 people.</span></button></div>`;
  el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-door]'); if (!b) return;
    try { localStorage.setItem(WS_KEY, b.dataset.door); } catch (e) { /* not remembered */ }
    if (b.dataset.door === 'crew') location.href = 'crew/'; else el.remove(); });
  document.body.appendChild(el);
}

/*
 * Clips live in the browser. A phone is far less likely to clear them once Round Reel is on the Home Screen, so anyone
 * with a round on a phone is asked once to put it there. On Android the phone can do it from a button.
 */
let installEvent = null;
window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); installEvent = ev; if (view() === 'home') redraw(); });
window.addEventListener('appinstalled', () => { installEvent = null; if (view() === 'home') redraw(); });
const installed = () => (window.RR_INSTALLED != null ? !!window.RR_INSTALLED : !!navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
function homeScreenCard() {
  if (installed() || desk() || S.a2hsOff || !S.rounds.some((r) => r.clips.length)) return '';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  return `<div class="card pad col" id="a2hs"><div><b>Keep Your Clips Safe</b><br><span class="muted">${installEvent ? 'Install Round Reel so the phone keeps your clips.' : ios ? 'Add Round Reel to the Home Screen so the phone keeps your clips. In Safari, tap Share, then Add to Home Screen.' : 'Add Round Reel to the Home Screen from the browser menu so the phone keeps your clips.'}</span></div>
    <div class="row">${installEvent ? '<button class="btn primary grow" data-act="install">Install Round Reel</button>' : ''}<button class="btn grow" data-act="a2hs-off">Got It</button></div></div>`;
}
const DAY = 86400000;
function home() {
  const rounds = [...S.rounds].sort((a, b) => b.created - a.created);
  const live = rounds.find((r) => !r.done && !r.reel && !r.cam), ready = live ? null : rounds.find((r) => r.done && !r.reel && !r.cam && r.clips.length && !r.built);
  const names = (r) => esc(r.players.map((p) => p.name).join(', '));
  const listed = rounds.filter((r) => r !== live && r !== ready); // the round in progress, or the one waiting to be built, has its own card at the top
  const busy = ready && ui.job && ui.job.running && ui.job.rid === ready.id;
  return `<div class="bar"><span class="mark">ROUND<b>REEL</b></span>${workspaceSwitch()}${gear()}</div>
  ${pro() ? '' : '<button class="proline" data-go="settings/plan"><i class="pill">Free</i><span class="grow">You are viewing the Free plan.</span><span class="go">Switch</span></button>'}
  ${inviteCard()}
  ${live ? `<div class="hero col"><span class="eyebrow">Round in progress</span><b class="big">${esc(formatName(live))} · Hole ${holeNo(live, live.hole)}</b>
    <span class="muted">${names(live)} · ${live.clips.length} ${live.clips.length === 1 ? 'clip' : 'clips'} so far</span>
    <button class="btn primary big" data-act="open" data-id="${live.id}">${svg(CAMERA)} Continue Filming</button>
    <button class="btn ghost danger" data-act="del-round" data-id="${live.id}">Delete This Round</button></div>` : ''}
  ${ready ? `<div class="hero col"><span class="eyebrow">${busy ? 'Building now' : 'Ready to build'}</span><b class="big">${esc(formatName(ready))}, ${new Date(ready.created).toLocaleDateString()}</b>
    <span class="muted">${names(ready)} · ${ready.clips.length} ${ready.clips.length === 1 ? 'clip' : 'clips'}</span>
    ${!busy && Date.now() - ready.created > 3 * DAY ? `<p class="warn">Filmed ${Math.floor((Date.now() - ready.created) / DAY)} days ago and not built yet. Build it, or back up the clips in the Studio, so nothing is lost.</p>` : ''}
    <button class="btn primary big" data-act="studio-open" data-id="${ready.id}">${busy ? 'Open the Studio' : 'Build the Video'}</button>
    ${busy ? '' : `<button class="btn ghost danger" data-act="del-round" data-id="${ready.id}">Delete This Round</button>`}</div>` : ''}
  <button class="btn ${live || ready ? '' : 'primary'} big" data-act="create">${svg(CAMERA)} ${rounds.length ? 'Start a New Video' : 'Create a Video'}</button>
  ${message()}${homeScreenCard()}
  <div class="col"><h2>Your rounds and reels</h2>
  ${listed.length ? listed.map((r) => roundCard(r)).join('')
    : `<p class="note">${rounds.length ? 'No finished rounds yet.' : 'No rounds yet.'}</p>`}</div>
  <p class="muted" style="text-align:center">Version ${VNAME}</p>${tabs('home')}${newSheet()}`;
}

let dayFmt = null; // made once: building it is the slow part of writing a date
const dayOf = (t) => (dayFmt = dayFmt || new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })).format(new Date(t));
/** One round as a card: the course, the game and who played, when, and where it stands. */
function roundCard(r, studio) {
  if (r.cam) { // a round filmed for someone else: this phone is one of its cameras
    const n = r.clips.length, sent = r.clips.filter((c) => c.sent).length;
    const pills = [n ? `<i class="pill ${sent === n ? 'on' : 'live'}">${sent === n ? 'All clips sent' : sent + ' of ' + n + ' sent'}</i>` : '<i class="pill live">Nothing filmed yet</i>'].join('');
    return `<div class="card pad col rcard"><div class="col" style="gap:3px"><b class="rt">Camera for ${esc(r.cam.owner || 'a Friend')}</b>${r.cam.course ? `<span>${esc(r.cam.course)}</span>` : ''}<span class="muted">${esc(r.players.map((p) => p.name).join(', '))}</span></div>
      <div class="pills">${pills}</div><span class="muted">${esc([dayOf(r.created), n + (n === 1 ? ' clip' : ' clips'), roundSize(r) ? mb(roundSize(r)) : ''].filter(Boolean).join(' · '))}</span>
      <div class="row"><button class="btn primary grow" data-act="open" data-id="${r.id}">Open</button><button class="btn ghost danger" data-act="del-round" data-id="${r.id}">Delete</button></div></div>`;
  }
  if (r.reel) {
    const t = r.tag || {}, c = r.clips[0], m = reelModel(r, c);
    const when = dayOf(r.created);
    const pills = [c ? `<i class="pill on">Filmed</i>` : `<i class="pill live">Not filmed yet</i>`, c && c.tr ? '<i class="pill">Tracer added</i>' : '', r.built ? '<i class="pill">Video built</i>' : ''].filter(Boolean).join('');
    const facts = [when, c ? time(c.b - c.a) + ' of video' : '', roundSize(r) ? mb(roundSize(r)) : ''].filter(Boolean).join(' · ');
    return `<div class="card pad col rcard"><div class="col" style="gap:3px"><b class="rt">Reel${t.course ? ' · ' + esc(t.course) : ''}</b><span>${esc([m.facts, m.shot].filter(Boolean).join(' · ').toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase()) || 'One shot')}</span><span class="muted">${esc(t.name || '')}</span></div>
      <div class="pills">${pills}</div><span class="muted">${esc(facts)}</span>
      <div class="row"><button class="btn primary grow" data-act="${studio ? 'studio-open' : 'open'}" data-id="${r.id}">${studio ? 'Open in Studio' : c ? 'Open' : 'Film It'}</button>${studio ? '' : `<button class="btn ghost danger" data-act="del-round" data-id="${r.id}">Delete</button>`}</div></div>`;
  }
  const n = r.clips.length, k = lookOf(r), course = (r.course && r.course.name) || '', label = (k.label || '').trim();
  const len = n ? timeline(r, k).reduce((a, x) => a + x.len, 0) : 0, holes = played(r);
  const title = course || label || formatName(r);
  const game = [course || label ? formatName(r) : '', r.holes + (r.holes === 1 ? ' hole' : ' holes'), r.course && r.course.tee ? r.course.tee + ' tees' : ''].filter(Boolean).join(' · ');
  const when = dayOf(r.created);
  const result = r.done && holes ? finalModel(r).title.toLowerCase().replace(/(^|\s|\()\S/g, (c) => c.toUpperCase()).replace('(e)', '(E)') : '';
  const pills = [r.done ? `<i class="pill on">Finished</i>` : `<i class="pill live">On hole ${holeNo(r, r.hole)}</i>`, result ? `<i class="pill">${esc(result)}</i>` : holes && !r.done ? `<i class="pill">${holes} ${holes === 1 ? 'hole' : 'holes'} scored</i>` : '', r.built ? '<i class="pill">Video built</i>' : ''].filter(Boolean).join('');
  const facts = [when, n + (n === 1 ? ' clip' : ' clips'), len ? 'about ' + time(len) + ' of video' : '', roundSize(r) ? mb(roundSize(r)) : ''].filter(Boolean).join(' · ');
  return `<div class="card pad col rcard"><div class="col" style="gap:3px"><b class="rt">${esc(title)}</b><span>${esc(game)}</span><span class="muted">${esc(r.players.map((p) => p.name).join(', '))}</span></div>
    <div class="pills">${pills}</div><span class="muted">${esc(facts)}</span>
    <div class="row">${studio ? `<button class="btn primary grow" data-act="studio-open" data-id="${r.id}">Open in Studio</button>`
    : `<button class="btn primary grow" data-act="open" data-id="${r.id}">${r.done ? 'Open' : 'Resume Filming'}</button><button class="btn ghost danger" data-act="del-round" data-id="${r.id}">Delete</button>`}</div></div>`;
}

/* ---------- a new video: a full round, or a quick Reel ---------- */
function newScreen() {
  return `${head('What Are You Filming?', 'home', 'New Video')}
  <button class="pick" data-act="create-round"><span class="pk">${svg(CAMERA)}</span><span class="grow col" style="gap:4px"><b>Round</b><span class="muted">Every shot and every score. Players, a scoreboard, a scorecard after each hole and a winner at the end.</span></span></button>
  <button class="pick" data-act="create-reel"><span class="pk reel"><i></i></span><span class="grow col" style="gap:4px"><b>Reel</b><span class="muted">One shot, one recording. Film it upright, add the Shot Tracer, and save it to your phone. No scores, no setup.</span></span></button>
  ${S.draft ? '<p class="muted">You have a round set up but not started. Round picks it back up.</p>' : ''}`;
}
/** The same choice as a small sheet over Home, so starting a video does not leave the page. */
const newSheet = () => (ui.pickNew ? `<div class="modal low" data-act="new-close"><div class="sheet col" style="align-items:stretch;gap:10px" role="dialog" aria-label="What are you filming?">
  <h2 style="color:var(--ink);font-size:22px;margin:0">What Are You Filming?</h2>
  <button class="pick small" data-act="create-round"><span class="pk">${svg(CAMERA)}</span><span class="grow col" style="gap:2px"><b>Round</b><span class="muted">${S.draft ? 'Picks up the round you set up' : 'Every shot and score'}</span></span></button>
  <button class="pick small" data-act="create-reel"><span class="pk reel"><i></i></span><span class="grow col" style="gap:2px"><b>Reel</b><span class="muted">One shot with a tracer</span></span></button>
  <button class="pick small" data-go="join"><span class="pk">${svg(GROUP)}</span><span class="grow col" style="gap:2px"><b>Join as a Camera</b><span class="muted">Film for a friend’s round</span></span></button>
  <button class="btn ghost" data-act="new-close">Cancel</button></div></div>` : '');
/** A tap on a player's photo: a small page to replace it or take it off. */
const photoSheet = () => { const r = ui.pmenu && subject(), i = r ? r.players.findIndex((p) => p.id === ui.pmenu) : -1; return i < 0 ? '' : `<div class="modal low" data-act="photo-close"><div class="sheet col" style="align-items:stretch;gap:10px" role="dialog" aria-label="Photo of ${esc(pName(r.players[i], i))}">
  <h2 style="color:var(--ink);font-size:22px;margin:0">${esc(pName(r.players[i], i))}</h2>
  <label class="btn">Replace Photo<input type="file" accept="image/*" data-photo="${r.players[i].id}"></label>
  <button class="btn danger" data-act="photo-off" data-id="${r.players[i].id}">Remove Photo</button>
  <button class="btn ghost" data-act="photo-close">Cancel</button></div></div>`; };
const reelDraft = () => { const me = profile(); return { name: me.name.trim().slice(0, 24), course: (me.course || '').trim(), hole: '', par: 0, yards: '', club: '', shape: 'tall' }; };
/** The label's fields, shared by the Reel's setup page and the Studio. */
function reelFields(t, club = true) {
  return `<label class="col" style="gap:4px">Your name<input type="text" data-rtag="name" maxlength="24" autocapitalize="words" value="${esc(t.name || '')}" placeholder="Name on the label"></label>
  <label class="col" style="gap:4px">Course<input type="text" data-rtag="course" maxlength="44" autocapitalize="words" value="${esc(t.course || '')}" placeholder="Course name, and the town if you like"></label>
  <div class="row" style="align-items:flex-end"><label class="grow col" style="gap:4px">Hole<input type="number" inputmode="numeric" min="1" max="18" data-rtag="hole" value="${t.hole || ''}" placeholder="Number"></label>
    <label class="grow col" style="gap:4px">Distance<input type="number" inputmode="numeric" min="1" max="700" data-rtag="yards" value="${t.yards || ''}" placeholder="Yards"></label></div>
  <div class="col" style="gap:6px"><span>Par</span><div class="seg">${[[0, 'None'], [3, '3'], [4, '4'], [5, '5']].map(([v, n]) => `<button data-rpar="${v}" aria-pressed="${(+t.par || 0) === v}">${n}</button>`).join('')}</div></div>
  ${club ? `<label class="col" style="gap:4px">Club<select data-rtag="club" aria-label="Club"><option value="">Not noted</option>${CLUBS.map(([id, n]) => `<option value="${id}" ${t.club === id ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}`;
}
function reelScreen() {
  const t = (S.rdraft = S.rdraft || reelDraft()), k = { ...lastLook(), shape: t.shape, corner: 'tr' };
  return `${head('New Reel', 'new', 'One Shot')}
  <p class="muted">A Reel is one shot with a small label in the corner. Fill in what you want on the label. Anything left empty is left off.</p>
  <div class="reelpv">${frame(k)}</div>
  <div class="card pad col">${reelFields(t)}</div>
  <div class="col" style="gap:6px"><span>Video Shape</span><div class="seg"><button data-rshape="tall" aria-pressed="${t.shape === 'tall'}">Upright</button><button data-rshape="wide" aria-pressed="${t.shape !== 'tall'}">Wide</button></div>
    <p class="muted">${t.shape === 'tall' ? 'Upright fills a phone screen, and you film with the phone standing up.' : 'Wide is the television shape. Turn the phone sideways for the sharpest picture.'}</p></div>
  <button class="btn primary big" data-act="reel-start">${svg(CAMERA)} Start Filming</button>`;
}

/* ---------- settings ---------- */
const GEAR = ['M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z'];
const MIC = ['M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z'];
const gear = () => `<button class="gear" data-go="settings" aria-label="Settings">${svg(GEAR).replace('width="22" height="22"', 'width="28" height="28"')}</button>`;
/** The owner of this phone: who they are, their golf, and how they like the app. */
/** The app's color sets, to try out under Appearance: id, name, and the two colors on its button. */
const COLOR_SETS = [['green', 'Green and Yellow', '#1F4D36', '#FDC82F'], ['blue', 'Blue and Black', '#1D5FD0', '#111418'], ['red', 'Red and Black', '#C62828', '#111418'], ['greenred', 'Green and Red', '#1F6B45', '#D93A3A'], ['white', 'White and Green', '#FFFFFF', '#16804A'], ['navy', 'Navy and Gold', '#1B2A4E', '#E0A82E']];
const colorSet = () => (COLOR_SETS.some((c) => c[0] === (S.profile || {}).colors) ? S.profile.colors : 'green');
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
  document.documentElement.dataset.colors = colorSet(); // Blue and Black is being tried out; Green and Yellow is one tap away under Appearance
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#0E1512' : '#FFFFFF';
}
if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', applyTheme);
/** Asks the site which version is newest, without the saved copy getting in the way. */
async function checkVersion() {
  try { const t = await (await fetch('sw.js?check=' + Date.now(), { cache: 'no-store' })).text(), m = t.match(/shell-v(\d+)/); ui.latest = m ? +m[1] : 0; } catch (e) { ui.latest = -1; }
  if (view() === 'settings') redraw();
}
/* Settings is a short list of rows, one per section, and each row opens its own page. */
const CHEV = ['M9.3 5.3 8 6.6l5.3 5.4L8 17.4l1.3 1.3L16 12z'];
const PERSON_SVG = svg(['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0z']);
/** The people saved under Settings, Players: each with a name, a photo and what goes on their intro card. */
const friends = () => (S.friends = S.friends || []);
/** Everything a saved player, or the phone's owner, brings into a round. */
function seat(r, p, src, photo) {
  p.name = (src.name || '').trim().slice(0, 16);
  for (const f of ['nick', 'from', 'known', 'fun']) { if ((src[f] || '').trim()) p[f] = src[f].trim(); else delete p[f]; }
  delete p.hcp; delete p.hcpx; if (src.hcp !== '' && src.hcp != null) { p.hcpx = Math.round(+src.hcp * 10) / 10 || 0; p.hcp = Math.max(0, Math.min(54, Math.round(+src.hcp) || 0)); }
  r.photos = r.photos || {}; if (photo) r.photos[p.id] = photo; else delete r.photos[p.id];
}
/** Puts a saved player ("@me" is the phone's owner) into a round being set up. False when the round is full. */
/**
 * The players a round being set up needs for the game picked: a match starts with two, a team game with two a side,
 * a solo round with one. Players are added blank, ready to be named. Going back to fewer only takes away blank ones:
 * nobody who was named, pictured, picked from the list or added by hand is ever removed.
 */
const blankPlayer = (r, p) => !String(p.name || '').trim() && !p.fid && p.id !== r.me && !(r.photos || {})[p.id];
const NEEDS = { match: 2, skins: 2, bestball: 4, scramble: 4, shamble: 4, altshot: 4 };
function fitPlayers(r, n, trim) {
  if (!r || r !== S.draft || !(n > 0)) return;
  while (r.players.length < Math.min(12, n)) r.players.push({ id: 'p' + Date.now().toString(36) + r.players.length, name: '', team: r.players.length % r.teamDefs.length, auto: true });
  if (trim) for (let i = r.players.length - 1; i >= 0 && r.players.length > n; i--) if (r.players[i].auto && blankPlayer(r, r.players[i])) r.players.splice(i, 1); // only the ones this added, and only while they are still blank
  if (r.teams) { const per = Math.ceil(r.players.length / r.teamDefs.length); r.teamDefs.forEach((_, t) => { if (!r.players.some((p) => p.team === t)) r.players.filter((p) => blankPlayer(r, p)).slice(-per).forEach((p) => { p.team = t; }); }); } // no side is left empty
}
function seatIn(r, key) {
  const me = key === '@me', src = me ? profile() : friends().find((x) => x.id === key); if (!src) return true;
  if (r.players.some((p) => (me ? p.id === r.me : p.fid === key))) return true;
  let p = r.players.find((x) => !x.name.trim() && !x.fid && x.id !== r.me && !(r.photos || {})[x.id]);
  if (!p) { if (r.players.length >= 12) return false; p = { id: 'p' + Date.now().toString(36) + r.players.length, name: '', team: r.players.length % r.teamDefs.length }; r.players.push(p); }
  seat(r, p, src, src.photo); if (me) { r.me = p.id; r.meRev = src.rev || 1; } else { p.fid = key; p.frev = src.rev || 1; }
  return true;
}
const SET_ICONS = {
  quick: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-2 5.5 6 3.5-6 3.5z'],
  tips: ['M12 2l2.9 6.3 6.6.7-5 4.6 1.5 6.7L12 16.9 5.9 20.3l1.5-6.7-5-4.6 6.7-.7z'],
  profile: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5z'],
  golf: ['M6.5 20V4h2v1l10 3.5-10 3.5v8z'],
  rounds: ['M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z'],
  mic: MIC,
  look: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 16V5a7 7 0 0 1 0 14z'],
  help: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm1 14.5h-2v-2h2zm1.6-6.9-.8.8c-.6.6-.8 1-.8 2.1h-2V13c0-1 .3-1.8 1-2.5l1.1-1.1c.3-.3.4-.6.4-1a1.5 1.5 0 0 0-3 0h-2a3.5 3.5 0 1 1 7 0c0 .8-.3 1.6-.9 2.2z'],
  version: ['M12 5V2L7.5 6 12 10V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z'],
  plan: ['M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.5 5.7 21.1l1.5-7L2 9.3l7-.8z'],
  storage: ['M5 4h14a1 1 0 0 1 1 1v4H4V5a1 1 0 0 1 1-1zm-1 7h16v4H4zm0 6h16v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM6.5 7.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm0 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'],
  guide: ['M6 3h9l4 4v14H6zm8 1.5V8h3.5zM8.5 11h7v1.5h-7zm0 3h7v1.5h-7zm0 3h5v1.5h-5z'],
};
// one picture per guide in the Help Center
const HELP_ICONS = {
  start: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-2 5.5 6 3.5-6 3.5z'],
  film: CAMERA,
  tracer: ['M3 20C5 11.5 9.5 7 16.6 5.6l.4 2C11 8.8 7 12.7 5 20z', 'M19.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
  score: ['M4 4h16v16H4zm2 2v3h12V6zm0 5v3h5v-3zm7 0v3h5v-3zm-7 5v2h5v-2zm7 0v2h5v-2z'],
  course: ['M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z'],
  look: SET_ICONS.look,
  sound: MIC,
  save: ['M11 4h2v8.2l3.3-3.3 1.4 1.4L12 16l-5.7-5.7 1.4-1.4L11 12.2zM5 18h14v2H5z'],
  account: SET_ICONS.profile,
  fix: ['M21 6.5a5 5 0 0 1-6.6 4.7l-8 8a2 2 0 0 1-2.8-2.8l8-8A5 5 0 0 1 17.5 3l-3 3 .9 2.6 2.6.9z'],
};
const guideRow = (t, title) => srow('settings/help/' + t.id, HELP_ICONS[t.id] || SET_ICONS.guide, title || esc(t.title), esc(t.blurb));
const srow = (to, icon, title, line, pill) => `<button class="srow" data-go="${to}"><span class="ic">${svg(icon)}</span><span class="t"><b>${title}</b><span>${line}</span></span>${pill ? `<span class="pill live">${pill}</span>` : ''}<span class="go">${svg(CHEV)}</span></button>`;
const fold = (q, body, open) => `<details class="fold" ${open ? 'open' : ''}><summary>${esc(q)}</summary>${body}</details>`;
const paras = (ps) => ps.map((t) => `<p>${esc(t)}</p>`).join('');
const versionLine = () => (ui.updating ? esc(ui.updating) : ui.latest === -1 ? 'Could not check for a newer version. You may have no signal.' : ui.latest > VERSION ? 'Version ' + versionName(ui.latest) + ' is ready.' : ui.latest ? 'You have the newest version.' : 'Checking for a newer version…');
/** The guides in the Help Center, or what matches the words typed in its search box. */
function helpList() {
  const words = (ui.helpQ || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return `<div class="card">${HELP.map((t) => guideRow(t)).join('')}</div>`;
  const has = (text) => words.every((w) => text.toLowerCase().includes(w));
  const guides = HELP.filter((t) => has(t.title + ' ' + t.blurb + ' ' + (t.steps || []).flat().join(' ') + ' ' + (t.tips || []).join(' ')));
  const answers = HELP.flatMap((t) => t.qa.filter(([q, ps]) => has(q + ' ' + ps.join(' '))).map(([q, ps]) => fold(q, `<p class="muted">${esc(t.title)}</p>` + paras(ps))));
  return `${guides.length ? `<div class="card">${guides.map((t) => guideRow(t)).join('')}</div>` : ''}
    ${answers.length ? `<div class="card">${answers.join('')}</div>` : ''}
    ${guides.length || answers.length ? '' : '<p class="note">Nothing matches that. Try one word, such as zoom, tracer, score or save.</p>'}`;
}
/** The first thing after the tour: who you are. It fills Player 1, the intro card and the scoreboard photo from then on. */
function welcome() {
  const p = profile();
  return `<h1>Create Your Profile</h1>
  <p class="note">This is you in every video. It fills in Player 1 on each new round, so you only type it once.</p>${message()}
  <div class="card pad col">
    <label class="col" style="gap:4px">Your Name<input type="text" data-prof="name" maxlength="16" autocapitalize="words" value="${esc(p.name)}" placeholder="As it shows on the scoreboard"></label></div>
  <div class="card pad col">
    <div class="row"><label class="av photo ${p.photo ? 'has' : ''}" style="box-shadow:0 0 0 3px var(--pine);${p.photo ? `background-image:url(${p.photo})` : ''}" title="Add a photo">${p.photo ? '' : svg(['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0z'])}<input type="file" accept="image/*" data-photo="@me" aria-label="Your photo"></label>
      <span class="grow"><b>Your Photo</b><br><span>${p.photo ? 'Tap the circle to change it' : 'Tap the circle to add one'}</span></span></div>
    <p class="note">When photos are switched on in a video layout, your photo shows on the scoreboard, the scorecard and your player intro card.</p></div>
  <div class="col"><h2>About You</h2><div class="card pad col">
    <label class="col" style="gap:4px">Nickname<input type="text" data-prof="nick" maxlength="28" value="${esc(p.nick || '')}" placeholder="The California King"></label>
    <label class="col" style="gap:4px">From<input type="text" data-prof="from" maxlength="28" value="${esc(p.from || '')}" placeholder="San Diego, California"></label>
    <label class="col" style="gap:4px">Known For<input type="text" data-prof="known" maxlength="40" value="${esc(p.known || '')}" placeholder="Long drives, short putts"></label>
    <p class="note">These show on your player intro card. You can change them any time under Settings, Profile.</p></div></div>
  <button class="btn primary big" data-act="welcome-done">Save and Start</button>`;
}
function settings() {
  const p = profile(), a = S.account, [page, topicId] = sub();
  if (ui.latest == null) { ui.latest = 0; checkVersion(); }
  const newer = ui.latest > VERSION, nclubs = Object.values(p.clubs).filter((v) => +v > 0).length;
  const themeName = { light: 'Light', dark: 'Dark', auto: 'Match phone' }[p.theme] || 'Match phone';
  const saveBtn = '<button class="btn primary big save" data-act="set-save">Save</button>'; // changes are kept as they are made; this confirms it and goes back
  if (page === 'golf') return go('settings/profile'), ''; // My Golf is part of Profile now
  if (page === 'profile') return `${head('Profile', 'settings')}${message()}
  <div class="card pad col">
    <label class="col" style="gap:4px">Your name, as it shows on the scoreboard<input type="text" data-prof="name" maxlength="16" autocapitalize="words" value="${esc(p.name)}" placeholder="Your name"></label>
    <p class="muted">New rounds put you in as Player 1 under this name.</p></div>
  <div class="col"><h2>My Golf</h2><div class="card pad col">
    <label class="row"><span class="grow">Handicap<br><span class="muted">Whole number, 0 to 54. Leave empty if you do not have one.</span></span><input type="number" inputmode="numeric" min="0" max="54" data-prof="hcp" value="${esc(p.hcp)}" placeholder="None" style="width:96px;text-align:center"></label>
    <div class="col" style="gap:4px"><label for="homeq">Home course</label>
      <div class="row"><input id="homeq" type="text" data-prof="course" maxlength="40" autocapitalize="words" enterkeyhint="search" value="${esc(p.course || '')}" placeholder="Where you play most"><button class="btn" data-act="home-search" ${ui.hc && ui.hc.busy ? 'disabled' : ''}>Search</button></div>
      ${p.courseId && p.courseWhere ? `<span class="muted">${esc(p.courseWhere)}</span>` : ''}
      ${ui.hc && ui.hc.busy ? '<p class="muted">Searching\u2026</p>' : ''}${ui.hc && ui.hc.err ? `<p class="warn">${esc(ui.hc.err)}</p>` : ''}
      ${ui.hc && ui.hc.results ? (ui.hc.results.length ? `<div class="card">${ui.hc.results.slice(0, 8).map((x) => `<button class="prow pick" data-act="home-pick" data-id="${esc(x.id)}"><span class="grow"><b>${esc(x.name)}</b><br><span class="muted">${esc([[x.city, x.state].filter(Boolean).join(', '), x.holes ? x.holes + ' holes' : ''].filter(Boolean).join(' \u00b7 '))}</span></span></button>`).join('')}</div>` : '<p class="muted">No courses were found with that name. What you typed is kept as it is.</p>') : ''}</div>
    <p class="muted">Your handicap goes with you into every new round and is used in games that play with handicaps.</p></div></div>
  <div class="col"><h2>Your Logo</h2><div class="card pad col">
    ${p.logo ? `<div class="logobox"><img src="${p.logo}" alt="Your logo"></div>` : ''}
    <div class="row"><button class="btn grow" data-act="prof-logo-rr">Use the Round Reel Logo</button><label class="btn grow">${p.logo ? 'Replace' : 'Upload'}<input type="file" accept="image/*" data-proflogo></label></div>
    ${p.logo ? '<button class="btn ghost danger" data-act="prof-logo-del">Remove</button>' : ''}
    <p class="muted">Goes in the corner of every video, and on the opening and closing cards. A layout with a logo of its own uses that one.</p></div></div>
  <div class="col"><h2>About Me</h2><div class="card pad col">
    <div class="row"><label class="av photo ${p.photo ? 'has' : ''}" style="box-shadow:0 0 0 3px var(--pine);${p.photo ? `background-image:url(${p.photo})` : ''}" title="Add a photo">${p.photo ? '' : svg(['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0z'])}<input type="file" accept="image/*" data-photo="@me" aria-label="Your photo"></label>
      <span class="grow">Your photo${p.photo ? '' : '<br><span class="muted">Tap the circle to add one</span>'}</span>${p.photo ? '<button class="btn ghost danger" data-act="prof-photo-del">Remove</button>' : ''}</div>
    <label class="col" style="gap:4px">Nickname<input type="text" data-prof="nick" maxlength="28" value="${esc(p.nick || '')}" placeholder="The California King"></label>
    <label class="col" style="gap:4px">From<input type="text" data-prof="from" maxlength="28" value="${esc(p.from || '')}" placeholder="San Diego, California"></label>
    <label class="col" style="gap:4px">Known for<input type="text" data-prof="known" maxlength="40" value="${esc(p.known || '')}" placeholder="Long drives, short putts"></label>
    <label class="col" style="gap:4px">Fun line<input type="text" data-prof="fun" maxlength="40" value="${esc(p.fun || '')}" placeholder="Allergic to fairways"></label>
    <p class="muted">This goes with you into every new round, for your intro card and the scoreboard photo. You can still change it for one round on the Players page.</p></div></div>
  <div class="col"><h2>What\u2019s in the Bag</h2>
    ${CLUBS.some((c) => c[3] && c[0] in p.clubs) ? `<div class="card">${CLUBS.filter((c) => c[3] && c[0] in p.clubs).map(([id, n, , d]) => `<div class="prow"><span class="grow"><b>${n}</b></span><input type="number" inputmode="numeric" min="1" max="400" style="width:96px;text-align:center" data-club="${id}" value="${esc(p.clubs[id] || '')}" placeholder="Yards" aria-label="${n} yards"><button class="btn ghost danger" data-act="club-del" data-id="${id}" aria-label="Remove ${n}">\u2715</button></div>`).join('')}</div>` : ''}
    ${CLUBS.some((c) => c[3] && !(c[0] in p.clubs)) ? `<select data-clubadd aria-label="Add a club"><option value="">Add a Club</option>${CLUBS.filter((c) => c[3] && !(c[0] in p.clubs)).map(([id, n]) => `<option value="${id}">${n}</option>`).join('')}</select>` : ''}</div>
  ${saveBtn}
  ${a ? `<div class="col"><h2>Account</h2><div class="card pad col"><div><span class="muted">Signed in as</span><br><b>${esc(a.email || a.name)}</b></div>
    <button class="btn" data-act="sign-out">Sign Out</button>
    <p class="muted">Signing out leaves your rounds and clips on this phone. You need a signal to sign back in.</p>
    <button class="btn ghost danger" data-act="del-account">Delete Account</button></div></div>`
  : cloudOn() ? `<div class="col"><h2>Account</h2><div class="card pad col"><div><b>No account on this phone</b><br><span class="muted">Round Reel works without one. Your rounds and clips stay on this phone either way.</span></div>
    <button class="btn" data-go="login">Sign In or Create an Account</button></div></div>` : ''}`;
  if (page === 'rounds') return `${head('New Rounds', 'settings')}${message()}
  <div class="card"><button class="toggle" data-act="prof-fill" aria-pressed="${p.fill !== false}"><span>Put me in as Player 1<br><span class="muted">Every new round starts with your name and handicap</span></span><span class="track"><i></i></span></button></div>
  <div class="col"><h2>New Rounds Start With</h2><div class="seg">${[9, 18].map((n) => `<button data-prof-holes="${n}" aria-pressed="${(p.holes === 9 ? 9 : 18) === n}">${n} Holes</button>`).join('')}</div>
    <p class="muted">You can still change the holes and the players for each round.</p></div>
  ${saveBtn}`;
  if (page === 'players') {
    ui.fedit = topicId || ''; // the saved player being edited is part of the address, so the back arrow leaves it
    const f = friends().find((x) => x.id === ui.fedit);
    if (f) return `${head(f.name.trim() || 'New Player', 'settings/players')}${message()}
  <div class="card pad col">
    <div class="row"><label class="av photo ${f.photo ? 'has' : ''}" style="width:72px;height:72px;box-shadow:0 0 0 3px var(--pine);${f.photo ? `background-image:url(${f.photo})` : ''}" title="Add a photo">${f.photo ? '' : PERSON_SVG}<input type="file" accept="image/*" data-photo="@f:${f.id}" aria-label="Photo"></label>
      <label class="col grow" style="gap:4px">Name<input type="text" data-fr="name" maxlength="16" autocapitalize="words" value="${esc(f.name)}" placeholder="Name on the scoreboard"></label></div>
    ${f.photo ? '<button class="btn ghost danger" data-act="fr-photo-del">Remove Photo</button>' : ''}
    <label class="col" style="gap:4px">Nickname<input type="text" data-fr="nick" maxlength="28" value="${esc(f.nick || '')}" placeholder="The California King"></label>
    <div class="row"><label class="col grow" style="gap:4px">From<input type="text" data-fr="from" maxlength="28" value="${esc(f.from || '')}" placeholder="San Diego, California"></label><label class="col" style="gap:4px;width:92px">Handicap<input type="number" inputmode="decimal" min="0" max="54" step="0.1" data-fr="hcp" value="${f.hcp != null ? f.hcp : ''}" placeholder="10.5"></label></div>
    <label class="col" style="gap:4px">Known for<input type="text" data-fr="known" maxlength="40" value="${esc(f.known || '')}" placeholder="Long drives, short putts"></label>
    <label class="col" style="gap:4px">Fun line<input type="text" data-fr="fun" maxlength="40" value="${esc(f.fun || '')}" placeholder="Allergic to fairways"></label></div>
  <button class="btn primary big" data-act="fr-done">Save</button>
  <button class="btn ghost danger" data-act="fr-del">Delete This Player</button>`;
    S.friends = friends().filter((x) => (x.name || '').trim() || x.photo || x.nick); // one that was added and left empty is dropped
    return `${head('Players', 'settings')}${message()}
  <div class="card">
    <button class="prow pick" data-go="settings/profile"><span class="av" style="width:40px;height:40px;background-color:var(--paper);${p.photo ? `background-image:url(${p.photo})` : ''}">${p.photo ? '' : PERSON_SVG}</span><span class="grow"><b>${esc(p.name.trim() || 'You')}</b><br><span class="muted">You \u00b7 from your Profile</span></span></button>
    ${friends().map((x) => `<button class="prow pick" data-act="fr-edit" data-id="${x.id}"><span class="av" style="width:40px;height:40px;background-color:var(--paper);${x.photo ? `background-image:url(${x.photo})` : ''}">${x.photo ? '' : PERSON_SVG}</span><span class="grow"><b>${esc(x.name.trim() || 'No name yet')}</b><br><span class="muted">${esc([x.nick, x.from, x.hcp != null && x.hcp !== '' ? 'Handicap ' + x.hcp : ''].filter(Boolean).join(' \u00b7 ') || 'Tap to fill in')}</span></span></button>`).join('')}
  </div>
  <button class="btn primary big" data-act="fr-add">Add a Player</button>`;
  }
  if (page === 'mic') return `${head('Camera and Microphone', 'settings')}${message()}
  <div class="card pad col">
    <div><b>${p.micId ? esc(p.micName || 'Chosen microphone') : 'Phone\u2019s Choice'}</b><br><span class="muted">${p.micId ? 'Used for every clip and voice recording. If it is not connected, the phone\u2019s own microphone is used.' : 'The phone picks. With an external microphone plugged in or paired, most phones switch to it by themselves.'}</span></div>
    ${ui.mics ? `<div class="opts"><button class="chip" data-mic="" aria-pressed="${!p.micId}">Phone\u2019s Choice</button>${ui.mics.map((m) => `<button class="chip" data-mic="${esc(m.id)}" aria-pressed="${p.micId === m.id}">${esc(m.name)}</button>`).join('')}</div>${ui.mics.length ? '' : '<p class="muted">No microphones were found.</p>'}` : ''}
    <button class="btn" data-act="mic-find">${ui.mics ? 'Look Again' : 'Find Microphones'}</button>
    <p class="muted">To use an external microphone, plug it in or pair it over Bluetooth first, then tap ${ui.mics ? 'Look Again' : 'Find Microphones'} and choose it. The phone will ask to use the microphone the first time.</p></div>
  ${saveBtn}`;
  if (page === 'look') return `${head('Appearance', 'settings')}${message()}
  <div class="seg">${[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match Phone']].map(([id, n]) => `<button data-theme-pick="${id}" aria-pressed="${p.theme === id}">${n}</button>`).join('')}</div>
  <h2>App Colors</h2>
  <div class="themes">${COLOR_SETS.map(([id, n, a, b]) => `<button data-colors-pick="${id}" aria-pressed="${colorSet() === id}"><span class="sw"><i style="background:${a}"></i><i style="background:${b}"></i></span>${n}</button>`).join('')}</div>
  <p class="muted">This changes the app only. The look of your videos is set in each layout.</p>
  ${saveBtn}`;
  if (page === 'tips') return `${head('Pro Tips', 'settings')}
    <p class="note">How to film golf that looks good, most important first.</p>
    <div class="card pad"><ol class="tiplist big">${TIPS.map(([t, x]) => `<li><b>${t}</b><span>${x}</span></li>`).join('')}</ol></div>`;
  if (page === 'start') return `${head('Quick Start', 'settings')}
    <p class="note">From nothing to a finished video in seven steps. Tap a step to go there.</p>
    <div class="card">${[
      ['settings/profile', 'Set Up Your Profile', 'Your name and photo fill in Player 1 on every round'],
      ['layouts', 'Pick or Design a Layout', 'Pro and Quick Start are ready, or build your own look'],
      ['home', 'Create a Video', 'Tap Create a Video, choose Round, then set the course, players and game'],
      ['settings/tips', 'Film Each Shot', 'Pick who is hitting, tap record, tap again to stop. Read the Pro Tips first'],
      ['settings/help', 'Enter the Scores', 'After each hole, tap in what everyone made. The scoreboard does the rest'],
      ['studios', 'Open the Studio', 'Trim clips, add a tracer, set the moment the putt drops, write captions'],
      ['studios', 'Build and Save', 'On the Build tab, tap Build Video, then save it to your phone or share it'],
    ].map(([to, t, x], i) => `<button class="srow" data-go="${to}"><span class="qsn">${i + 1}</span><span class="t"><b>${t}</b><span>${x}</span></span><span class="go">${svg(CHEV)}</span></button>`).join('')}</div>
    <button class="btn" data-act="tour-start">Take the Tour</button>`;
  if (page === 'plan') {
    // What each plan holds. Nothing is charged for yet and nothing is locked: this page shows what the plans will be.
    // Free on the left, Pro on the right. Each line names what that plan gives; a dash where Free has nothing.
    const FEATS = [['Film Rounds and Reels', 'Film Rounds and Reels'], ['Scores and Every Game Format', 'Scores and Every Game Format'], ['Up to 4 Players', 'Up to 12 Players'], ['Essentials Layout Settings', 'Essentials and Advanced Layout Settings'], ['Videos in Full HD', 'Videos in 4K<small>With the iPhone app</small>'], ['Broadcast Scoreboard', 'Every Scoreboard Style, Color and Card'], ['3 Shot Tracers in Each Video', 'Unlimited Shot Tracers'], ['1 Song', 'All Songs, or Your Own Music'],
      ['Quick Start Layout', 'Pro Layout'], ['', 'Your Logo on the Video'], ['', 'Captions and Voiceover'], ['', 'Replays, Highlights and Shorts'], ['', 'Save Your Own Layouts'], ['', 'YouTube Title, Description and Thumbnail'], ['', 'No Round Reel Mark on the Video']];
    return `${head('Subscription', 'settings')}${message()}
  <p class="note">Round Reel is in testing, so nothing is charged. Choose which plan to view the app as.</p>
  <div class="seg" role="group" aria-label="View the app as"><button data-plan="free" aria-pressed="${!pro()}">View as Free</button><button data-plan="pro" aria-pressed="${pro()}">View as Pro</button></div>
  <div class="card plan cmp">
    <div class="phead">
      <span class="pc"><span class="planname">Free</span><span class="planprice">$0</span><small>Film a round and get your video</small></span>
      <span class="pc pro"><span class="row between"><span class="planname">Pro</span><i class="pill best">Best Videos</i></span><span class="planprice">$49.99<small> a year</small></span><small>Or $7.99 a month</small></span></div>
    ${FEATS.map(([f, p]) => `<div class="prow2"><span class="pc${f ? '' : ' none'}"${f ? '' : ' aria-label="Not included"'}>${f || '\u2014'}</span><span class="pc pro">${p}</span></div>`).join('')}
    <div class="pad"><button class="btn primary big" disabled>Coming With the iPhone App</button></div></div>`;
  }
  if (page === 'version') return `${head('Version History', 'settings')}${message()}
  <div class="card pad col">
    <div><b>Version ${VNAME}</b><br><span class="muted">${versionLine()}</span></div>
    <button class="btn ${newer ? 'primary' : ''}" data-act="update-app" ${ui.updating ? 'disabled' : ''}>Update App</button>
    <p class="muted">Updating reloads the app with the newest version. Your rounds, clips and settings are not touched.</p></div>
  <div class="col"><h2>What Changed</h2><div class="card">${CHANGES.filter(([v]) => v >= FIRST).map(([v, when, lines], i) => fold('Version ' + versionName(v) + (v === VERSION ? ' (Current)' : ''), `<p class="muted">${esc(when)}</p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`, i === 0)).join('')}</div></div>`;
  if (page === 'storage') return `${head('Storage', 'settings')}${message()}
  <div class="card pad col">${ui.store ? `<div><b>${mb(ui.store.usage)} used</b><br><span class="muted">${ui.store.quota ? 'of about ' + mb(ui.store.quota) + ' this browser allows Round Reel' : 'on this phone'}</span></div>` : ''}
    <span>${S.rounds.length} ${S.rounds.length === 1 ? 'round' : 'rounds'} and ${S.templates.length} ${S.templates.length === 1 ? 'layout' : 'layouts'} are saved on this phone.</span>
    ${ui.store && ui.store.kept != null ? `<div><b>${ui.store.kept ? 'Clips are protected' : 'Clips are not protected yet'}</b><br><span class="muted">${ui.store.kept ? 'The phone will not clear them by itself when it runs low on space.' : 'The phone may clear them if it runs very low on space.'}</span></div>${ui.store.kept ? '' : '<button class="btn primary" data-act="protect">Protect My Clips</button>'}` : ''}
    <p class="muted">Clips are the big part. Save your finished video, then delete the round on the Rounds tab to get the space back. Nothing is uploaded, so a deleted round cannot be brought back. To keep the raw clips, open the round in the Studio and tap Back Up Clips.</p>
    <button class="btn" data-go="home">Go to Rounds</button></div>`;
  if (page === 'help' && topicId) {
    const at = HELP.findIndex((t) => t.id === topicId), t = HELP[at];
    if (!t) return go('settings/help'), '';
    const next = HELP[(at + 1) % HELP.length];
    return `${head(esc(t.title), ui.helpBack || 'settings/help', 'Help Center')}
    <p class="muted">${esc(t.blurb)}.</p>
    ${t.pic ? helpPic(t.pic, t.title) : ''}
    ${t.steps ? `<ol class="steps">${t.steps.map(([lead, text, pic]) => `<li><b>${esc(lead)}</b><span>${esc(text)}</span>${pic ? helpPic(pic, lead) : ''}</li>`).join('')}</ol>` : ''}
    ${t.tips ? `<div class="col"><h2>Tips</h2><div class="note"><ul>${t.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` : ''}
    <div class="col">${t.steps ? '<h2>Questions</h2>' : ''}<div class="card">${t.qa.map(([q, ps]) => fold(q, paras(ps))).join('')}</div></div>
    <div class="card">${guideRow(next, 'Next: ' + esc(next.title))}${srow('settings/help', SET_ICONS.help, 'All Guides', 'Back to the Help Center')}</div>`;
  }
  if (page === 'help') return `${head('Help Center', 'settings')}
  <div class="card pad col"><div><h2>Tour Video</h2><span class="muted">Under three minutes: a video from the first tee to the finished file, then a round with a crew</span></div>
    <video class="tourvid" controls playsinline preload="metadata" poster="assets/tour.jpg" src="assets/tour.mp4?v=141" aria-label="Round Reel tour video"></video></div>
  <div class="card pad col"><div><h2>Welcome Video</h2><span class="muted">A ten second sample</span></div>
    <video class="tourvid" controls playsinline preload="metadata" poster="assets/welcome.jpg" src="assets/welcome.mp4?v=141" aria-label="Round Reel welcome video"></video></div>
  <input type="search" data-helpq value="${esc(ui.helpQ || '')}" placeholder="Search the guides" aria-label="Search the guides" autocomplete="off" enterkeyhint="search">
  <div class="col" id="helplist">${helpList()}</div>`;
  if (page) return go('settings'), '';
  return `${head('Settings', 'home')}${message()}${Date.now() - (ui.savedAt || 0) < 4000 ? '<p class="note" role="status">Saved.</p>' : ''}
  <div class="card">
    ${srow('settings/profile', SET_ICONS.profile, 'Profile', esc([p.name || 'No name yet', p.hcp !== '' && p.hcp != null ? 'Handicap ' + p.hcp : 'no handicap', a ? a.email || a.name : nclubs ? nclubs + (nclubs === 1 ? ' club' : ' clubs') + ' with distances' : 'no club distances yet'].join(' · ')))}
    ${srow('settings/rounds', SET_ICONS.rounds, 'New Rounds', (p.holes === 9 ? 9 : 18) + ' holes · ' + (p.fill !== false ? 'you are Player 1' : 'Player 1 is left empty'))}
    ${srow('settings/players', SET_ICONS.profile, 'Players', friends().length ? friends().length + (friends().length === 1 ? ' saved player' : ' saved players') : 'Save the people you play with')}
    ${srow('settings/mic', SET_ICONS.mic, 'Camera and Microphone', (p.micId ? esc(p.micName || 'chosen microphone') : 'phone\u2019s microphone'))}
    ${srow('settings/look', SET_ICONS.look, 'Appearance', themeName)}
  </div>
  <div class="card">
    ${srow('settings/start', SET_ICONS.quick, 'Quick Start', 'Seven steps from nothing to a finished video')}
    ${srow('settings/tips', SET_ICONS.tips, 'Pro Tips', 'How to film golf that looks good')}
    ${srow('settings/help', SET_ICONS.help, 'Help Center', 'Guides for filming, the Shot Tracer, scoring and saving')}
    ${srow('settings/version', SET_ICONS.version, 'Version History', 'Version ' + VNAME + ' · ' + (newer ? 'Version ' + versionName(ui.latest) + ' is ready' : ui.latest > 0 ? 'you have the newest' : ui.latest === -1 ? 'could not check' : 'checking…'), newer ? 'Update' : '')}
    ${srow('settings/storage', SET_ICONS.storage, 'Storage', (ui.store ? mb(ui.store.usage) + ' used · ' : '') + S.rounds.length + (S.rounds.length === 1 ? ' round' : ' rounds') + ' on this phone')}
  </div>
  <div class="card">
    ${srow('settings/plan', SET_ICONS.plan, 'Subscription', 'Viewing as ' + (pro() ? 'Pro' : 'Free') + ' \u00b7 nothing is charged while Round Reel is in testing')}
  </div>
  <button class="btn" data-act="report">Report a Problem</button>
  <div class="card">
    ${srow('legal/privacy', SET_ICONS.help, 'Privacy Policy', 'What stays on your phone and what does not')}
    ${srow('legal/terms', SET_ICONS.help, 'Terms of Use', 'What you and Round Reel agree to')}
  </div>
  <button class="btn" data-act="tour-start">Take the Tour</button>
  <p class="muted" style="text-align:center">Round Reel · Version ${VNAME}</p>`;
}

/* ---------- sign in ----------
 * Shown first when accounts are switched on and nobody has signed in on this phone. Once someone has,
 * the phone remembers them, so the app still opens on the course with no signal.
 */
const needLogin = () => cloudOn() && !S.account && !S.guest; // an account is offered first, never required: everything works on this phone without one
function login() {
  const A = (ui.auth = ui.auth || { mode: 'up', name: '', email: '', pw: '', msg: '' });
  const rec = ui.recover && !ui.recover.expired, mode = rec ? 'new' : A.mode, up = mode === 'up', forgot = mode === 'forgot';
  const field = (label, input) => `<label class="field"><span>${label}</span>${input}</label>`;
  const pass = (label, fresh) => field(label, `<span class="passbox"><input type="${A.show ? 'text' : 'password'}" name="password" autocomplete="${fresh ? 'new-password' : 'current-password'}" minlength="8" value="${esc(A.pw)}" ${fresh ? 'placeholder="At least 8 characters"' : ''} required><button type="button" class="btn ghost" data-act="auth-peek" aria-pressed="${!!A.show}">${A.show ? 'Hide' : 'Show'}</button></span>`);
  const lead = { up: 'Create your account to start filming.', in: 'Welcome back. Sign in to keep going.', forgot: 'Enter your email and we will send a link to choose a new password.', new: 'Choose a new password.' }[mode];
  const submit = { up: 'Create Account', in: 'Sign In', forgot: 'Email Me a Link', new: 'Save New Password' }[mode];
  return `<div class="login">
  <div class="login-logo"><img src="icons/icon-512.png" width="112" height="112" alt="Round Reel">
    <span class="mark big">ROUND<b>REEL</b></span><span class="muted">Film the round. The video builds itself.</span></div>
  <p class="lead">${lead}</p>
  ${cloudOn() ? '' : '<p class="note">This is a preview of the sign in page. Accounts are not switched on yet, so nothing is sent.</p>'}
  <p class="warn" role="alert" ${A.msg ? '' : 'hidden'}>${esc(A.msg)}</p>
  ${A.sent ? `<p class="note" role="status">${esc(A.sent)}</p>` : ''}
  <form class="login-form" data-auth novalidate>
    ${up ? field('Full Name', `<input type="text" name="name" autocomplete="name" autocapitalize="words" maxlength="60" value="${esc(A.name)}" placeholder="First and last name" required>`) : ''}
    ${rec ? '' : field('Email', `<input type="email" name="email" inputmode="email" autocapitalize="off" autocomplete="username" value="${esc(A.email)}" placeholder="name@example.com" required>`)}
    ${forgot ? '' : pass(rec ? 'New Password' : 'Password', up || rec)}
    ${rec || forgot ? '' : `<div class="seg" role="group" aria-label="What would you like to do?"><button type="button" data-authmode="up" aria-pressed="${up}">Create Account</button><button type="button" data-authmode="in" aria-pressed="${!up}">Sign In</button></div>`}
    <button class="btn primary big" type="submit" ${A.busy ? 'disabled' : ''}>${A.busy ? 'One moment…' : submit}</button>
    ${mode === 'in' ? '<button type="button" class="btn ghost" data-authmode="forgot">Forgot Password</button>' : ''}
    ${forgot || rec ? '<button type="button" class="btn ghost" data-authmode="in">Back to Sign In</button>' : ''}
  </form>
  ${!cloudOn() || S.guest || S.account ? '<button class="btn ghost" data-go="home">Back to Round Reel</button>' : '<button class="btn ghost" data-act="guest">Continue Without an Account</button>'}
  <p class="muted" style="text-align:center">You will be asked to agree to the <a href="#legal/terms">Terms</a> and <a href="#legal/privacy">Privacy Policy</a> before you start.</p></div>`;
}
async function submitAuth() {
  const A = ui.auth, rec = ui.recover && !ui.recover.expired, mode = rec ? 'new' : A.mode, up = mode === 'up', name = A.name.trim(), email = A.email.trim();
  A.sent = '';
  A.msg = up && name.split(/\s+/).filter(Boolean).length < 2 ? 'Enter your full name, first and last.'
    : !rec && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Enter your email address.'
    : mode !== 'forgot' && A.pw.length < 8 ? 'Your password needs at least 8 characters.' : '';
  if (A.msg) return redraw();
  if (!cloudOn()) { A.msg = 'Accounts are not switched on yet. This page is a preview.'; return redraw(); }
  A.busy = true; redraw();
  try {
    if (mode === 'forgot') { await sendReset(email, location.origin + location.pathname); A.busy = false; A.mode = 'in'; A.sent = 'If that email has an account, a link is on its way. Open it on this phone to choose a new password.'; return redraw(); }
    S.account = rec ? await setNewPassword(ui.recover, A.pw) : up ? await signUp(name, email, A.pw) : await signIn(email, A.pw);
    if (!S.account.name) S.account.name = name; ui.auth = null; ui.recover = null; save(); if (S.agreed && S.agreed.v >= LEGAL_V) noteAgreement(S.agreed.v, S.agreed.t); return go('home');
  }
  catch (e) { A.msg = explain(e); }
  A.busy = false; redraw();
}

/* ---------- privacy and terms ----------
 * Plain words, shown from the sign in page and from Settings. They say what the app does today; keep them true when it changes.
 */
/* Raise LEGAL_V whenever the Privacy or Terms pages change in a way that matters: everyone is then asked to agree again. */
const LEGAL_V = 1, LEGAL_DATE = 'December 29, 2026';
const LEGAL = {
  privacy: ['Privacy Policy', [
    ['Who this covers', 'This policy explains what Round Reel does with information when you use the app. By using Round Reel you agree to it.'],
    ['What stays on your phone', 'Your rounds, scores, layouts, player photos and video clips are kept in this browser on your phone. They are not uploaded to us, and we cannot see them.'],
    ['Your account', 'An account is optional. If you create one, your name, email address and password are held by Supabase, the service that runs sign in for Round Reel. The password is stored in a scrambled form that we cannot read. We use your email only for sign in, password resets and messages about your account. The date you agreed to these pages is kept with your account.'],
    ['Course lookup', 'When you search for a course, the name you type is sent to OpenGolfAPI, a public golf course database. If you choose Near Me, your rough location is sent instead. Neither is tied to your account.'],
    ['Camera and microphone', 'Round Reel uses the camera and microphone only while you film or record, and only after you allow it. What they capture is saved on your phone and nowhere else.'],
    ['Other services', 'The app\u2019s lettering comes from Google Fonts, and the caption engine is downloaded from jsDelivr the first time you use captions. Like any website, these services and our host, GitHub Pages, see your phone\u2019s internet address when a file is fetched.'],
    ['What we do not do', 'There are no ads and no tracking. We do not sell or share information about you.'],
    ['How long it is kept', 'Rounds and clips stay on your phone until you delete them or clear the browser\u2019s data. Account details are kept until you delete the account.'],
    ['Deleting your data', 'Deleting a round removes it and its clips from this phone. Delete Account, in Settings under Profile, removes your account and the name and email held with it.'],
    ['Children', 'Round Reel is not meant for children under 13, and we do not knowingly collect information from them.'],
    ['Changes', 'If this policy changes in a way that matters, the app will show you the new version and ask you to agree before you carry on.'],
  ]],
  terms: ['Terms of Use', [
    ['Agreement', 'These terms are an agreement between you and Round Reel. You must agree to them, and to the Privacy Policy, to use the app. If you do not agree, do not use it.'],
    ['Your videos', 'The videos you make are yours. You are responsible for what you film and share, including having permission from the people and places in it, and for following the rules of the course.'],
    ['Your account', 'Keep your password to yourself. You are responsible for what is done with your account.'],
    ['Fair use', 'Do not use Round Reel to break the law, to film people who have asked not to be filmed, or to interfere with the app or its services.'],
    ['Testing', 'Round Reel is in testing. It is provided as it is and as available, with no promise that it is free of faults, always available, or right for any particular purpose.'],
    ['Keep a copy', 'Clips live on your phone, and a phone can lose them. Save your finished video, and back up clips you cannot lose, before clearing your browser or changing phones.'],
    ['Limits', 'As far as the law allows, Round Reel is not liable for lost clips, lost data, or any indirect loss that comes from using the app.'],
    ['Ending', 'You can stop using Round Reel at any time and delete your account in Settings. We may end or limit access for anyone who breaks these terms.'],
    ['Changes', 'If these terms change in a way that matters, the app will show you the new version and ask you to agree before you carry on.'],
  ]],
};
const agreeOn = () => (window.RR_AGREE != null ? !!window.RR_AGREE : cloudOn()); // the app's own tests run with accounts off and skip this step
const needAgree = () => agreeOn() && !(S.agreed && S.agreed.v >= LEGAL_V);
function legal() {
  const [key] = sub(), page = LEGAL[key] || LEGAL.privacy;
  return `${head(page[0], needLogin() ? 'login' : needAgree() ? 'agree' : 'settings')}
  <div class="card pad col">${page[1].map(([t, x]) => `<div><b>${t}</b><br><span>${x}</span></div>`).join('')}
  ${SUPPORT ? `<div><b>Contact</b><br><a href="mailto:${esc(SUPPORT)}">${esc(SUPPORT)}</a></div>` : ''}</div>
  <p class="muted" style="text-align:center">Version ${LEGAL_V} · Last updated ${LEGAL_DATE}${S.agreed && S.agreed.v >= LEGAL_V ? ' · You agreed on ' + dayOf(S.agreed.t) : ''}</p>`;
}
/** Nobody uses Round Reel without agreeing to the Terms and the Privacy Policy. Shown once, and again when they change. */
function agree() {
  const again = S.agreed && S.agreed.v < LEGAL_V;
  return `<div class="login">
  <div class="login-logo"><span class="mark big">ROUND<b>REEL</b></span></div>
  <h1 style="text-align:center">${again ? 'Our Terms Have Changed' : 'Before You Start'}</h1>
  <p class="lead">Please read these two pages. Round Reel keeps your rounds and clips on your phone, shows no ads and does no tracking.</p>
  <div class="card">${srow('legal/terms', SET_ICONS.help, 'Terms of Use', 'What you and Round Reel agree to')}${srow('legal/privacy', SET_ICONS.help, 'Privacy Policy', 'What stays on your phone and what does not')}</div>
  <button class="toggle card pad" data-act="agree-tick" role="checkbox" aria-checked="${!!ui.agreeOk}" style="text-align:left;gap:12px"><span>I have read and agree to the Terms of Use and the Privacy Policy</span><span class="box" aria-hidden="true">${ui.agreeOk ? '\u2713' : ''}</span></button>
  <button class="btn primary big" data-act="agree-yes" ${ui.agreeOk ? '' : 'disabled'}>Agree and Continue</button>
  ${S.account ? '<button class="btn ghost" data-act="sign-out">Sign Out</button>' : cloudOn() ? '<button class="btn ghost" data-act="agree-back">Back to Sign In</button>' : ''}</div>`;
}

/* The three home tabs: rounds you film, layouts you design, and the studio where videos are built. */
const TABS = [['home', 'Rounds', ['M6.5 20V4h2v1l10 3.5-10 3.5v8z']], ['layouts', 'Layouts', ['M3 5h18v14H3zm2 2v10h14V7zm8 1h5v4h-5z']], ['studios', 'Studio', ['M4 5h16v14H4zm2 2v10h12V7zm4 2 5 3-5 3z']]];
/* ---------- Group Round: several phones film one round ----------
 * The owner's phone shows an invite. Another phone joins with it and becomes a camera: it films, and afterwards hands its
 * clips over. The phones never have to reach each other during the round. See group.js for how the clips are sorted.
 */
const GROUP = ['M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm7.5 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 19a7 7 0 0 1 14 0v1H2zm15.9 1v-1a8.9 8.9 0 0 0-1.6-5.1A5.5 5.5 0 0 1 22 19v1z'];
const JOIN_KEY = 'round-reel-join', CAM_BATCH = 8; // clips are handed over a few at a time, so the phone's share sheet is never given more than it can carry
const keepInvite = (text) => { if (!readInvite(text)) return; try { localStorage.setItem(JOIN_KEY, String(text).trim()); } catch (e) { ui.invite = String(text).trim(); } };
const pendingInvite = () => { let t = ui.invite || ''; try { t = localStorage.getItem(JOIN_KEY) || t; } catch (e) { /* private mode: kept for this visit only */ } return t ? readInvite(t) : null; };
const dropInvite = () => { ui.invite = ''; try { localStorage.removeItem(JOIN_KEY); } catch (e) { /* nothing was kept */ } };
const inviteLink = (r) => location.origin + location.pathname.replace(/index\.html$/, '') + '#join/' + invite(r, profile().name || (S.account && S.account.name) || '', lookOf(r).shape);
const camOwner = (inv) => (inv.owner ? esc(firstName({ name: inv.owner })) + '\u2019s Round' : 'A Friend\u2019s Round');
/** An invite that is waiting to be answered, as a card. It is on the home page and on the join page. */
function inviteCard() {
  const inv = pendingInvite(); if (!inv) return '';
  const have = S.rounds.some((x) => x.cam && x.cam.rid === inv.rid);
  return `<div class="hero col" id="invite"><span class="eyebrow">You Are Invited</span><b class="big">${camOwner(inv)}</b>
    <span class="muted">${esc([inv.course, inv.players.map((p) => p.name).join(', ')].filter(Boolean).join(' \u00b7 '))}</span>
    <button class="btn primary big" data-act="join-go">${svg(CAMERA)} ${have ? 'Open the Camera' : 'Join as a Camera'}</button>
    <button class="btn ghost" data-act="join-drop">Not Now</button></div>`;
}
function joinScreen() {
  const inv = pendingInvite(), scanning = !!scan.stream;
  return `<div class="bar"><button class="btn icon" data-go="home" aria-label="Back to home">${svg(BACK)}</button><span class="step">Join as a Camera</span><span style="width:48px"></span></div>
  ${message()}
  ${inv ? inviteCard() : `<div class="scanbox">${scanning ? '<video id="scanv" playsinline muted></video>' : `<button class="btn primary" data-act="join-scan">${svg(CAMERA)} Scan the Code</button>`}</div>
  <div class="col" style="gap:8px"><h2>Or Paste the Invite Link</h2><div class="row"><input type="text" data-joincode class="grow" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Invite link" aria-label="Invite link"><button class="btn" data-act="join-paste">Join</button></div></div>
  <p class="muted">The owner of the round opens Add a Camera on their phone to show the code. You film, and they keep the scores and build the video.</p>`}`;
}
/* Reading the code with this phone's camera. The reader is only loaded when it is asked for. */
const scan = { stream: null, timer: 0 };
function stopScan() { clearInterval(scan.timer); scan.timer = 0; if (scan.stream) { scan.stream.getTracks().forEach((t) => t.stop()); scan.stream = null; } }
const loadScanner = () => (window.jsQR ? Promise.resolve() : new Promise((ok, no) => { const el = document.createElement('script'); el.src = 'vendor/qr/jsQR.js'; el.onload = ok; el.onerror = () => no(new Error('offline')); document.head.appendChild(el); }));
async function startScan() {
  ui.msg = '';
  try {
    await loadScanner();
    scan.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } } });
  } catch (e) { stopScan(); ui.msg = e && e.message === 'offline' ? 'The code reader could not be loaded. Paste the invite link instead.' : 'The camera could not be opened. Paste the invite link instead.'; return redraw(); }
  redraw();
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  scan.timer = setInterval(() => {
    const v = document.getElementById('scanv'); if (!v) return;
    if (v.srcObject !== scan.stream) { v.srcObject = scan.stream; v.play().catch(() => {}); }
    if (!v.videoWidth) return;
    const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)); cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
    cx.drawImage(v, 0, 0, cv.width, cv.height);
    const hit = window.jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
    if (hit && readInvite(hit.data)) { keepInvite(hit.data); stopScan(); redraw(); }
  }, 250);
}
/** The owner's page for the round's cameras: the invite as a code and a link, who has added clips, and adding more. */
function camSheet() {
  const r = ui.cams && round(); if (!r || r.reel || r.cam) return '';
  const list = cameras(r);
  return `<div class="modal low"><div class="sheet col" style="align-items:stretch;gap:10px" role="dialog" aria-label="Cameras">
    <h2 style="color:var(--ink);font-size:22px;margin:0;text-transform:none">Add a Camera</h2>
    <div class="qr" id="camqr" data-link="${esc(inviteLink(r))}">${ui.camQR || ''}</div>
    <p class="muted" style="text-align:center">On the other phone: Start a New Video, then Join as a Camera.</p>
    <button class="btn" data-act="cam-link">${ui.camCopied ? 'Invite Link Copied' : 'Share the Invite Link'}</button>
    ${list.length ? `<div class="card pad col" style="gap:4px">${list.map((c) => `<div class="row between"><b>${esc(c.name)}</b><span class="muted">${c.n} ${c.n === 1 ? 'clip' : 'clips'}</span></div>`).join('')}</div>` : ''}
    ${ui.busy ? `<p class="note" role="status">${esc(ui.busy)}</p>` : `<label class="btn${list.length || r.clips.length ? ' primary' : ''}">Add Camera Clips<input type="file" accept="video/*" multiple data-camimport></label>`}
    ${ui.camMsg ? `<p class="note" role="status">${esc(ui.camMsg)}</p>` : ''}
    <button class="btn ghost" data-act="cams-close">Done</button></div></div>`;
}
async function drawInviteCode() {
  const r = round(); if (!r) return;
  try {
    const { default: qrcode } = await import('../vendor/qr/qrcode.mjs'), q = qrcode(0, 'M');
    q.addData(inviteLink(r)); q.make();
    ui.camQR = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  } catch (e) { ui.camQR = '<p class="note">The code could not be drawn. Share the invite link instead.</p>'; }
  if (ui.cams) redraw();
}
/** The note that travels with a clip: read from the end of the file, or failing that from its name. */
async function camMeta(f) {
  let m = readName(f.name);
  try { const t = readTail(new Uint8Array(await f.slice(Math.max(0, f.size - TAIL_MAX)).arrayBuffer())); if (t) m = t; } catch (e) { /* the name is enough */ }
  return m;
}
/** Puts one clip from another phone into the round, on the hole and in the order its time says. */
async function addCamClip(r, f, m) {
  if (r.clips.some((c) => c.gid === m.c)) return false; // already here from an earlier hand-over
  const { measure } = await import('./export.js'), id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await putClip(id, f); measureStorage();
  const ms = await measure(f), dur = Math.round((ms.dur > 0 ? ms.dur : 0) * 100) / 100;
  if (!dur || ms.audio) { await deleteClip(id); throw new Error('One clip could not be read.'); }
  const known = r.players.some((p) => p.id === m.p), h = placeHole(r, m.t, m.h);
  const clip = { id, who: known ? m.p : r.players[0].id, h, a: 0, b: dur, dur, w: ms.w, vh: ms.h, fps: ms.fps, size: f.size, cam: m.n || 'Camera', gid: m.c };
  if (m.t > 0) clip.t = m.t;
  if (!known) clip.x = true; // filmed as an extra: no scoreboard on it
  else if (sharedStrokes(at(r, h))) clip.s = nextShot(r, h, clip.who);
  r.clips.splice(placeIndex(r, h, m.t), 0, clip);
  return true;
}
/** Takes the clips that came from another phone's camera out of a list of files and adds them. What is left is handed back. */
async function takeCamClips(r, files) {
  const rest = []; let added = 0, dup = 0, other = 0, bad = 0; const names = new Set();
  if (!r || r.reel || r.cam) return { rest: files, added, msg: '' };
  const tagged = []; for (const f of files) { const m = await camMeta(f); if (m) tagged.push([f, m]); else rest.push(f); }
  tagged.sort((a, b) => a[1].t - b[1].t);
  for (const [f, m] of tagged) {
    if (m.r !== r.id) { other++; continue; }
    ui.busy = 'Adding clip ' + (added + dup + bad + 1) + ' of ' + tagged.length + '\u2026'; redraw();
    try { if (await addCamClip(r, f, m)) { added++; names.add(m.n || 'Camera'); } else dup++; } catch (e) { bad++; }
  }
  if (tagged.length) save();
  const from = [...names].join(' and '), parts = [added ? 'Added ' + added + (added === 1 ? ' clip' : ' clips') + (from ? ' from ' + from : '') + '.' : '', dup ? dup + (dup === 1 ? ' was' : ' were') + ' already here.' : '', other ? other + (other === 1 ? ' belongs' : ' belong') + ' to a different round.' : '', bad ? bad + ' could not be read.' : ''];
  return { rest, added, msg: parts.filter(Boolean).join(' ') };
}
/** Add Camera Clips, on the owner's cameras page: only clips that came from a camera are taken. */
async function importCams(files) {
  const r = round(); if (!r) return;
  ui.busy = 'Reading ' + files.length + (files.length === 1 ? ' clip' : ' clips') + '\u2026'; ui.camMsg = ''; redraw();
  const got = await takeCamClips(r, files);
  ui.camMsg = [got.msg, got.rest.length ? got.rest.length + (got.rest.length === 1 ? ' file was' : ' files were') + ' not sent from a Round Reel camera.' : ''].filter(Boolean).join(' ') || 'Nothing was added.';
  ui.busy = ''; redraw();
}
/** The camera's clips as files ready to hand over, each with its note in its name and on its end. */
async function camFiles(r, list) {
  const n = firstName({ name: profile().name || (S.account && S.account.name) || 'Camera' }), out = [];
  for (const c of list) {
    const blob = await getClip(c.id); if (!blob) continue;
    const mp4 = !/webm/i.test(blob.type || ''), m = { r: r.cam.rid, c: c.id, t: c.t || 0, h: c.h, p: c.x ? '' : c.who, n };
    out.push(new File(mp4 ? [blob, tail(m)] : [blob], clipName(m, mp4 ? 'mp4' : 'webm'), { type: blob.type || 'video/mp4' }));
  }
  return out;
}
const markSent = (r, ids) => { r.clips.forEach((c) => { if (ids.includes(c.id)) c.sent = true; }); };
function saveFile(f) { const a = document.createElement('a'), url = URL.createObjectURL(f); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }

/* ---------- the first-time tour ----------
 * A new user is walked through the app once, a card at a time, so the screens themselves do not need a paragraph
 * beside every button. Each card can bring its own tab up behind it. It can be taken again from Settings.
 */
/** A picture of the real app for the Help Center. They are made by `npm run help:shots`. */
const helpPic = (name, alt) => `<img class="helppic" src="assets/help/${name}.jpg" alt="The app: ${esc(alt)}" loading="lazy">`;
const TOUR_KEY = 'round-reel-tour';
const TOUR = [
  { t: 'Welcome to Round Reel', x: 'Film your round on this phone, tap in the scores, and get one finished video with a scoreboard on it. This tour takes under a minute.', ic: CAMERA },
  { t: 'Rounds', x: 'This tab is home. Tap Create a Video to start a Round, or a Reel for one shot with a tracer. Every round you film is listed here.', go: 'home', ic: TABS[0][2] },
  { t: 'Filming', x: 'Pick who is hitting, tap the record button, and tap it again to stop. Four icons then act on that clip: redo, swap player, highlight and note. At the end of each hole, enter the scores.', go: 'home', ic: CAMERA },
  { t: 'Layouts', x: 'A layout is the look of your video: scoreboard, colors, music, hole cards, a stats card and your logo. Pro and Quick Start are ready to use, and each fits the round: on your own, a match, or teams. Design your own, save it, and reuse it on any round.', go: 'layouts', ic: TABS[1][2] },
  { t: 'Studio', x: 'After filming, open a round here to trim clips, fix scores and add music or captions. Then build the full video, a short highlight reel and a thumbnail, and save them to your phone.', go: 'studios', ic: TABS[2][2] },
  { t: 'Shot Tracer', x: 'In the Studio, pick a shot and tap Add a Tracer. Five steps draw a line on the ball\u2019s flight: impact, landing, apex, flight and speed.', go: 'studios', ic: ['M4 20C7 6 13 3 20 12l-1.6 1.2C13 6 9 8 6 20z'] },
  { t: 'Settings and Help', x: 'The gear at the top right holds your profile, microphone and storage. The Help Center there explains every screen, and you can take this tour again any time.', go: 'home', ic: GEAR },
];
/** What makes a clip look good, most important first. The first four are shown once before the first filming; all of them are Settings, Pro Tips. */
const TIPS_KEY = 'round-reel-tips';
const TIPS = [
  ['Be Still', 'Hold the phone with both hands, elbows in, and stay calm. A steady picture is the biggest difference between a home video and a real one, and the Shot Tracer needs it.'],
  ['Start Early, Stop Late', 'Start recording before the swing starts, and keep filming until the ball has landed and stopped. You can always trim a clip. You cannot add what was never filmed.'],
  ['Stand Back', 'Film from a distance so the whole golfer is in the picture, head to feet, with room above for the ball to fly.'],
  ['Zoom on Purpose', 'Pick your zoom before the swing and leave it. If you zoom while filming, make it one slow, deliberate move.'],
  ['Get a Gimbal or a Tripod', 'A phone gimbal or a small tripod is the best thing you can buy for golf video. Walking shots turn smooth and swing shots stay locked.'],
  ['Film Down the Line', 'For full swings, stand behind the golfer looking at the target. That is the view where a tracer looks best and the ball is easiest to follow.'],
  ['Put the Sun Behind You', 'Light on the golfer, not in the lens. Wipe the lens before the round, too.'],
  ['Talk to the Camera', 'Say the hole, the distance and the club before the shot, and react after it. Stay close to the phone so the wind does not drown you out. Captions pick up what you say.'],
  ['Film the Putt From Behind', 'Get low behind the ball or behind the hole, and keep rolling until the ball drops. That is the moment Set Score uses in the Studio.'],
  ['Film More Than Golf', 'The walk, the view, the laugh after a bad bounce. Add them as extras. They are what make a round feel like a story.'],
  ['Get the Phone Ready', 'Charge it, free up storage, and turn on Do Not Disturb so a call does not cut a clip.'],
  ['Film What You Like', 'There is no wrong way. Short clips, steady hands, and have fun with it.'],
];
const tipsDue = () => { if (window.RR_TIPS != null ? !window.RR_TIPS : navigator.webdriver) return false; try { return !localStorage.getItem(TIPS_KEY); } catch (e) { return false; } };
const tipsSheet = () => (view() === 'film' && ui.tour == null && tipsDue() ? `<div class="tour tips" role="dialog" aria-label="Filming tips"><div class="toursheet col">
    <div class="row"><span class="touric">${svg(CAMERA).replace('width="22" height="22"', 'width="28" height="28"')}</span><div class="grow"><span class="tourn">Before You Film</span><h2>Four Quick Tips</h2></div></div>
    <ol class="tiplist">${TIPS.slice(0, 4).map(([t, x]) => `<li><b>${t}</b><span>${x}</span></li>`).join('')}</ol>
    <div class="row"><button class="btn ghost" data-act="tips-more">More Pro Tips</button><button class="btn primary grow" data-act="tips-done">Got It</button></div></div></div>` : '');
/** The tour waits for the account: nothing covers the sign in page, and the first card comes up on the home page. */
const tour = () => { const i = ui.tour; if (i == null || needLogin() || needAgree()) return ''; const s = TOUR[i], last = i === TOUR.length - 1;
  return `<div class="tour" role="dialog" aria-label="Tour, step ${i + 1} of ${TOUR.length}"><div class="toursheet col">
    <div class="row"><span class="touric">${svg(s.ic).replace('width="22" height="22"', 'width="28" height="28"')}</span><div class="grow"><span class="tourn">${i + 1} of ${TOUR.length}</span><h2>${s.t}</h2></div></div>
    <p>${s.x}</p>
    <div class="tourdots">${TOUR.map((_, n) => `<i class="${n === i ? 'on' : ''}"></i>`).join('')}</div>
    <div class="row">${i ? '<button class="btn" data-act="tour-back">Back</button>' : ui.first ? '' : '<button class="btn ghost" data-act="tour-done">Skip</button>'}<button class="btn primary grow" data-act="${last ? 'tour-done' : 'tour-next'}">${last ? (ui.first && !profile().name ? 'Next: Your Profile' : 'Start Using Round Reel') : 'Next'}</button></div></div></div>`; };
const tourTo = (i) => { ui.tour = i; const s = TOUR[i]; if (s && s.go && view() !== s.go) go(s.go); else redraw(); };
const tabs = (cur) => `<nav class="tabs" aria-label="Sections">${TABS.map(([id, n, ic]) => `<button data-go="${id}" aria-current="${cur === id ? 'page' : 'false'}">${svg(ic)}<span>${n}</span></button>`).join('')}</nav>`;
const clone = (x) => JSON.parse(JSON.stringify(x));
const fullLook = (k) => ({ ...DEFAULT_LOOK, ...clone(k || {}), tracer: false });
/** The Pro Layout as it is today, for a round made earlier: its shape, label, logo, music, captions and tracer stay as they are. */
const latestPro = (r) => { const o = r.look || {}, n = fullLook((proTpl() || { look: PRO_MATCH_LOOK }).look); for (const key of ['shape', 'fit', 'label', 'logo', 'mark', 'music', 'tracer', 'traceApex', 'traceStay', 'captions', 'capColor', 'capCard', 'outroText']) if (o[key] !== undefined) n[key] = clone(o[key]); return n; };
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
  // A new round starts with one player, whoever owns the phone. Everyone else is added with Add a Player.
  const me = profile(), d = newRound({ holes: me.holes === 9 ? 9 : 18 }); d.players.length = 1; d.players.forEach((p) => { p.name = ''; }); d.teamDefs.forEach((t) => { t.name = ''; });
  if (me.fill !== false) { // Player 1 is whoever owns the phone, with their handicap ready for any game that uses one
    if (me.name.trim()) d.players[0].name = me.name.trim().slice(0, 16);
    d.me = d.players[0].id; d.meRev = me.rev || 1;
    if (me.hcp !== '' && me.hcp != null) d.players[0].hcp = Math.max(0, Math.min(54, Math.round(+me.hcp) || 0));
    for (const f of ['nick', 'from', 'known', 'fun']) if ((me[f] || '').trim()) d.players[0][f] = me[f].trim(); // About Me, from the Profile
  }
  d.look = lastLook(); d.look.shape = 'wide'; d.look.fit = 'fill'; d.photos = {}; if (me.fill !== false && me.photo) d.photos[d.players[0].id] = me.photo; return d;
}
const lookLine = (k) => [k.style, k.shape === 'tall' ? 'Portrait' : 'Landscape', k.theme + ' board', musicOf(k).on ? 'Music on' : 'No music'].join(' · ');

function layouts() {
  const free = !pro(), list = S.templates.filter((t) => !free || t.id === 'quick'); // the Free view has Quick Start, and nothing else to pick
  return `<div class="bar"><span class="mark">ROUND<b>REEL</b></span>${gear()}</div>
  ${free ? '' : '<button class="btn primary big" data-act="tpl-new">New Layout</button>'}
  ${message()}
  <div class="col"><h2>${free ? 'Your Layout' : 'Your Layouts'}</h2>
  ${list.length ? list.map((t) => { const k = fullLook(t.look), tall = k.shape === 'tall'; return `<div class="card pad col">
    <div class="row" style="align-items:flex-start"><canvas class="mini ${tall ? 'tall' : ''}" data-mini="${t.id}" width="${tall ? 270 : 480}" height="${tall ? 480 : 270}"></canvas>
      <div class="grow col" style="gap:4px"><b>${esc(t.name)}</b>${t.pro ? `<i class="pill on" style="align-self:flex-start">${t.id === 'quick' ? 'Simple and Clean' : 'Best of Round Reel'}</i>` : ''}<span class="muted">${t.pro ? (t.id === 'quick' ? 'A small black scoreboard, the opening card, a scorecard after each hole, the final card and one song. A match also shows who leads at each tee.' : 'A clean broadcast look in black and blue: intros, hole cards, tracer, replays, captions, music, scorecards and an outro. A match adds a versus card and a best player card.') : esc(lookLine(k))}</span></div></div>
    <div class="row wrap"><button class="btn primary grow" data-act="tpl-use" data-id="${t.id}">Use This Layout</button>${free ? '' : `<button class="btn" data-act="tpl-edit" data-id="${t.id}">Edit</button>${t.pro ? (sameLook(t.look, proBase(t)) ? '' : `<button class="btn ghost" data-act="tpl-pro-reset" data-id="${t.id}">Put It Back</button>`) : `<button class="btn ghost danger" data-act="tpl-del" data-id="${t.id}">Delete</button>`}`}</div></div>`; }).join('')
    : '<p class="note">No layouts yet.</p>'}
  ${free ? '<button class="proline" data-go="settings/plan"><i class="pill best">Pro</i><span class="grow">The Pro layout and layouts of your own come with Pro.</span><span class="go">See Plans</span></button>' : ''}</div>${tabs('layouts')}`;
}

function studios() {
  const rounds = [...S.rounds].filter((r) => r.clips.length && !r.cam).sort((a, b) => b.created - a.created); // a camera's clips are edited on the owner's phone
  return `<div class="bar"><span class="mark">ROUND<b>REEL</b></span>${gear()}</div>
  ${message()}
  <div class="col"><h2>Rounds with Clips</h2>
  ${rounds.length ? rounds.map((r) => roundCard(r, true)).join('')
    : '<p class="note">No clips yet.</p>'}</div>${tabs('studios')}`;
}

/** Names, photos, colours and the About lines can be changed after filming has started. Who is playing, and the teams, cannot: the scores hang on them. */
function roster() {
  const r = round(); if (!r || r.reel) return go('home'), '';
  return `${head('Edit Players', ui.rosterBack === 'studio' ? 'studio' : 'film', '')}
  <div class="col"><div class="card">${r.players.map((p, i) => `<div class="prow">
    ${r.photos && r.photos[p.id] ? `<button class="av photo has" style="box-shadow:0 0 0 3px ${sideColor(r, p, i)};background-image:url(${r.photos[p.id]})" data-act="photo-menu" data-id="${p.id}" aria-label="Photo of ${esc(pName(p, i))}"></button>`
    : `<label class="av photo" style="box-shadow:0 0 0 3px ${sideColor(r, p, i)}" title="Add a photo">${svg(['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0z'])}<input type="file" accept="image/*" data-photo="${p.id}" aria-label="Photo for ${esc(pName(p, i))}"></label>`}
    <input type="text" class="grow" aria-label="Player ${i + 1} name" value="${esc(p.name)}" placeholder="Player ${i + 1}" autocapitalize="words" data-player-name="${i}" maxlength="16">
    ${r.teams ? '' : `<button class="sw" style="background:${sideColor(r, p, i)}" data-act="pcolor" data-i="${i}" aria-expanded="${ui.pcolor === i}" aria-label="Color for ${esc(pName(p, i))}" title="Change color"></button>`}
    <button class="btn ghost pabout" data-act="pabout" data-i="${i}" aria-expanded="${ui.pabout === i}" aria-label="About ${esc(pName(p, i))}">${p.known || p.fun || p.nick || p.from ? 'About ✓' : 'About'}</button></div>
    ${ui.pabout === i ? `<div class="pad col" style="gap:8px;border-top:1px solid var(--line)">
      <label class="col" style="gap:4px">Nickname<input type="text" data-pnick="${i}" maxlength="28" value="${esc(p.nick || '')}" placeholder="The California King"></label>
      <div class="row"><label class="col grow" style="gap:4px">From<input type="text" data-pfrom="${i}" maxlength="28" value="${esc(p.from || '')}" placeholder="San Diego, California"></label><label class="col" style="gap:4px;width:92px">Handicap<input type="number" inputmode="decimal" min="0" max="54" step="0.1" data-hcpx="${i}" value="${p.hcpx != null ? p.hcpx : p.hcp != null ? p.hcp : ''}" placeholder="10.5"></label></div>
      <label class="col" style="gap:4px">Known for<input type="text" data-pknown="${i}" maxlength="40" value="${esc(p.known || '')}" placeholder="Long drives, short putts"></label>
      <label class="col" style="gap:4px">Fun line<input type="text" data-pfun="${i}" maxlength="40" value="${esc(p.fun || '')}" placeholder="Allergic to fairways"></label></div>` : ''}
    ${!r.teams && ui.pcolor === i ? `<div class="pad col" style="gap:8px;border-top:1px solid var(--line)">${swatches('player-color-' + i, p.color || SOLO_COLORS[i % SOLO_COLORS.length])}</div>` : ''}`).join('')}</div>
    </div>
  <button class="btn primary" data-go="${ui.rosterBack === 'studio' ? 'studio' : 'film'}">Done</button>`;
}
/**
 * A round being set up keeps its saved players in step with where they came from. When the Profile or a saved player
 * has been changed since it was brought in, or was brought in before this was kept track of, it is brought in again.
 */
function freshen(r) {
  const me = profile(), mine = r.me && r.players.find((p) => p.id === r.me);
  if (mine && me.fill !== false && r.meRev !== (me.rev || 1)) { seat(r, mine, { ...me, name: me.name.trim() || mine.name }, me.photo); r.meRev = me.rev || 1; }
  r.players.forEach((p) => { const f = p.fid && friends().find((x) => x.id === p.fid); if (f && p.frev !== (f.rev || 1)) { seat(r, p, f, f.photo); p.frev = f.rev || 1; } });
}
/** Custom is in play when it is the format, or the game of one stretch. */
const usesCustom = (r) => r.format === 'custom' || (r.format === 'multi' && stretches(r).some((x) => x.format === 'custom'));
const STRETCH_FORMATS = FORMATS.filter((f) => f.id !== 'multi');
const fmtName = (id) => (FORMATS.find((f) => f.id === id) || FORMATS[0]).name;
/** Write the stretches back the way they are played, so the numbers on screen are the ones saved. */
const fitSegs = (r) => { if (r.format === 'multi') r.segs = stretches(r).map((x) => ({ format: x.format, n: x.to - x.from })); };
/** Several formats: the players and the sides the hungriest game needs. */
function fitMulti(r) {
  fitSegs(r); if (r.segs.some((x) => x.format === 'custom') && !r.custom) r.custom = newCustom();
  if (r.segs.some((x) => TEAM_FORMATS.includes(x.format))) { if (!r.teams) { r.teams = true; r.autoTeams = true; r.players.forEach((p, i) => { if (p.team == null || p.team >= r.teamDefs.length) p.team = i % r.teamDefs.length; }); } }
  else if (r.autoTeams) { r.teams = false; r.autoTeams = false; }
  fitPlayers(r, Math.max(...r.segs.map((x) => NEEDS[x.format] || 1)), true);
}
function stretchEditor(r) {
  const L = stretches(r);
  return `<div class="col" id="stretches"><h2>Stretches</h2><div class="card">${L.map((x, i) => `<div class="prow" style="flex-wrap:wrap" data-stretch="${i}">
    <span class="grow"><b>${x.to - x.from < 2 ? 'Hole' : 'Holes'} ${stretchHoles(r, x)}</b></span>
    <button class="stepper" data-act="seg-step" data-i="${i}" data-d="-1" aria-label="One hole fewer in stretch ${i + 1}" ${x.to - x.from <= 1 || L.length < 2 ? 'disabled' : ''}>−</button><span class="num">${x.to - x.from}</span>
    <button class="stepper" data-act="seg-step" data-i="${i}" data-d="1" aria-label="One hole more in stretch ${i + 1}" ${L.length < 2 || L[i === L.length - 1 ? i - 1 : i + 1].to - L[i === L.length - 1 ? i - 1 : i + 1].from <= 1 ? 'disabled' : ''}>+</button>
    <div style="flex-basis:100%;display:flex;gap:8px;align-items:center">${dropdown('seg' + i, 'Format for stretch ' + (i + 1), fmtName(x.format), STRETCH_FORMATS.map((f) => `<button class="chip" data-segf="${f.id}" data-i="${i}" aria-pressed="${f.id === x.format}">${esc(f.name)}</button>`).join(''))}
    ${L.length > 1 ? `<button class="btn ghost danger" data-act="seg-del" data-i="${i}" aria-label="Remove stretch ${i + 1}">Remove</button>` : ''}</div></div>`).join('')}</div>
    ${L.length < MAX_STRETCHES && L.some((x) => x.to - x.from > 1) ? '<button class="btn" data-act="seg-add">Add a Stretch</button>' : ''}</div>`;
}
function players() {
  const r = S.draft; if (!r) return go('home'), '';
  freshen(r);
  const f = rules(r), c = r.custom;
  return `${head('Format and Players', 'home', 'Step 1 of 2')}
  <div class="col"><h2>Video Idea</h2>${dropdown('idea', 'Video Idea', (ideaOf(r) || { name: 'Start From an Idea' }).name, chips('idea', IDEAS, r.idea))}</div>
  <div class="col"><h2>Format</h2>${dropdown('format', 'Format', (FORMATS.find((x) => x.id === r.format) || f).name, chips('format', FORMATS, r.format))}<p class="muted">${r.players.length === 1 && !r.teams ? 'With one player this is a solo round: your strokes and your score to par, with no winner or versus cards.' : esc(f.note)}</p></div>
  ${r.format === 'multi' ? stretchEditor(r) : ''}
  ${usesCustom(r) && c ? `<div class="card pad col"><h2>Design Your Game</h2>
    <label class="col" style="gap:4px">Name<input type="text" data-custom-name maxlength="22" value="${esc(c.name)}"></label>
    <div class="col" style="gap:6px"><span>How it is scored</span><div class="opts">${chips('cscore', SCORINGS, c.score)}</div><p class="muted">${SCORINGS.find((x) => x.id === c.score).note}</p></div>
    ${c.score === 'points' ? `<div class="col" style="gap:6px"><span>Points for each result</span><div class="card">${POINT_ROWS.map(([k, n]) => `<div class="prow"><span class="grow">${n}</span>
      <button class="stepper" data-cpoint="${k}" data-d="-1" aria-label="One less point for ${n}">−</button><span class="num">${String(c.points[k]).replace('-', '−')}</span>
      <button class="stepper" data-cpoint="${k}" data-d="1" aria-label="One more point for ${n}">+</button></div>`).join('')}</div></div>` : ''}
    ${c.score === 'skins' ? `<div class="card"><button class="toggle" data-act="ccarry" aria-pressed="${c.carry !== false}"><span>Tied holes carry over<br><span class="muted">Off means a tied hole is worth nothing</span></span><span class="track"><i></i></span></button></div>` : ''}
    <div class="col" style="gap:6px"><span>How a team scores a hole</span><div class="opts">${chips('ccount', COUNTS, c.count)}</div><p class="muted">${COUNTS.find((x) => x.id === c.count).note}${r.teams ? '' : ' This only matters when you play in teams.'}</p></div></div>` : ''}
  <div class="col"><h2>Holes</h2><div class="seg">${[9, 18].map((n) => `<button data-holes="${n}" aria-pressed="${r.holes === n && !ui.hcustom}">${n} Holes</button>`).join('')}<button data-holes="custom" aria-pressed="${!!ui.hcustom || ![9, 18].includes(r.holes)}">Custom</button></div>
    ${ui.hcustom || ![9, 18].includes(r.holes) ? `<div class="card"><div class="prow"><span class="grow">Number of Holes</span><button class="stepper" data-act="holes-step" data-d="-1" aria-label="One hole fewer" ${r.holes <= 1 ? 'disabled' : ''}>−</button><span class="num" id="holesn">${r.holes}</span><button class="stepper" data-act="holes-step" data-d="1" aria-label="One hole more" ${r.holes >= 18 ? 'disabled' : ''}>+</button></div></div>` : ''}</div>
  ${coursePanel(r)}
  <div class="col"><h2>Sides</h2><div class="seg"><button data-teams="0" aria-pressed="${!r.teams}">Solo</button><button data-teams="1" aria-pressed="${r.teams}">Teams</button></div>${TEAM_FORMATS.includes(r.format) ? `<p class="muted">${r.teams ? esc(FORMATS.find((x) => x.id === r.format).name) + ' is a team game, so this is set to Teams.' : esc(FORMATS.find((x) => x.id === r.format).name) + ' is normally played in teams.'}</p>` : ''}</div>
  ${r.teams ? `<div class="col"><h2>Teams</h2>${r.teamDefs.map((t, i) => `<div class="card pad col"><div class="row"><span class="dot" style="background:${COLORS[t.color]}"></span>
    <input type="text" aria-label="Team ${i + 1} name" value="${esc(t.name)}" placeholder="${esc(tName(t))}" data-team-name="${i}" maxlength="18">
    ${r.teamDefs.length > 2 ? `<button class="btn ghost danger" data-act="del-team" data-i="${i}">Remove</button>` : ''}</div>
    ${swatches('team-color-' + i, t.color)}</div>`).join('')}
    ${r.teamDefs.length < 6 ? '<button class="btn" data-act="add-team">Add a Team</button>' : ''}</div>` : ''}
  <div class="col"><h2>Players, ${r.players.length} of 12</h2>
    <div class="card">${r.players.map((p, i) => `<div class="prow" style="flex-wrap:wrap">
    ${r.photos && r.photos[p.id] ? `<button class="av photo has" style="box-shadow:0 0 0 3px ${sideColor(r, p, i)};background-image:url(${r.photos[p.id]})" data-act="photo-menu" data-id="${p.id}" aria-label="Photo of ${esc(pName(p, i))}"></button>`
    : `<label class="av photo" style="box-shadow:0 0 0 3px ${sideColor(r, p, i)}" title="Add a photo">${svg(['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0z'])}<input type="file" accept="image/*" data-photo="${p.id}" aria-label="Photo for ${esc(pName(p, i))}"></label>`}
    <input type="text" class="grow" aria-label="Player ${i + 1} name" value="${esc(p.name)}" placeholder="Player ${i + 1}" autocapitalize="words" data-player-name="${i}" maxlength="16" style="min-width:${r.teams ? '55%' : '0'}">
    ${r.teams ? `<select aria-label="Team for ${esc(pName(p, i))}" data-player-team="${i}" style="width:auto;max-width:120px">${r.teamDefs.map((t, j) => `<option value="${j}" ${p.team === j ? 'selected' : ''}>${esc(tName(t))}</option>`).join('')}</select>` : ''}
    ${r.teams ? '' : `<button class="sw" style="background:${sideColor(r, p, i)}" data-act="pcolor" data-i="${i}" aria-expanded="${ui.pcolor === i}" aria-label="Color for ${esc(pName(p, i))}" title="Change color"></button>`}
    <button class="btn ghost pabout" data-act="pabout" data-i="${i}" aria-expanded="${ui.pabout === i}" aria-label="About ${esc(pName(p, i))}">${p.known || p.fun || p.nick || p.from ? 'About ✓' : 'About'}</button>
    ${r.players.length > 1 ? `<button class="btn ghost danger" data-act="del-player" data-i="${i}" aria-label="Remove ${esc(pName(p, i))}">✕</button>` : ''}</div>
    ${ui.pabout === i ? `<div class="pad col" style="gap:8px;border-top:1px solid var(--line)"><span class="muted">For ${esc(pName(p, i))}\u2019s intro card. Leave anything blank to leave it off.</span>
      <label class="col" style="gap:4px">Nickname<input type="text" data-pnick="${i}" maxlength="28" value="${esc(p.nick || '')}" placeholder="The California King"></label>
      <div class="row"><label class="col grow" style="gap:4px">From<input type="text" data-pfrom="${i}" maxlength="28" value="${esc(p.from || '')}" placeholder="San Diego, California"></label><label class="col" style="gap:4px;width:92px">Handicap<input type="number" inputmode="decimal" min="0" max="54" step="0.1" data-hcpx="${i}" value="${p.hcpx != null ? p.hcpx : p.hcp != null ? p.hcp : ''}" placeholder="10.5"></label></div>
      <label class="col" style="gap:4px">Known for<input type="text" data-pknown="${i}" maxlength="40" value="${esc(p.known || '')}" placeholder="Long drives, short putts"></label>
      <label class="col" style="gap:4px">Fun line<input type="text" data-pfun="${i}" maxlength="40" value="${esc(p.fun || '')}" placeholder="Allergic to fairways"></label>
      ${!p.fid && p.id !== r.me && p.name.trim() ? `<button class="btn" data-act="fr-keep" data-i="${i}">Save ${esc(p.name.trim())} to My Players</button>` : ''}</div>` : ''}
    ${!r.teams && ui.pcolor === i ? `<div class="pad col" style="gap:8px;border-top:1px solid var(--line)"><span class="muted">Color for ${esc(pName(p, i))}</span>${swatches('player-color-' + i, p.color || SOLO_COLORS[i % SOLO_COLORS.length])}</div>` : ''}`).join('')}</div>
    ${r.players.length < 12 ? `<button class="btn" data-act="add-player" aria-expanded="${!!ui.padd}">Add a Player</button>` : ''}
    ${ui.padd && r.players.length < 12 ? `<div class="card" id="padd">${(r === S.draft ? [...(profile().name.trim() && !(r.me && r.players.some((x) => x.id === r.me)) ? [['@me', profile().name.trim(), profile().photo]] : []), ...friends().filter((x) => x.name.trim() && !r.players.some((q) => q.fid === x.id)).map((x) => [x.id, x.name.trim(), x.photo])] : []).map(([id, n, pic]) => `<button class="prow pick" data-seat="${id}"><span class="av" style="width:40px;height:40px;background-color:var(--paper);${pic ? `background-image:url(${pic})` : ''}">${pic ? '' : PERSON_SVG}</span><span class="grow"><b>${esc(n)}</b></span></button>`).join('')}
      ${r === S.draft ? `<button class="prow pick" data-act="fr-new-in"><span class="av" style="width:40px;height:40px;background-color:var(--paper)">${svg(['M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z'])}</span><span class="grow"><b>Create New Player</b></span></button>` : ''}
      <button class="prow pick" data-act="add-blank"><span class="av" style="width:40px;height:40px;background-color:var(--paper)">${PERSON_SVG}</span><span class="grow"><b>Guest</b><br><span class="muted">Name only, not saved</span></span></button></div>` : ''}</div>
  ${r.players.length > 1 ? hcpPanel(r) : ''}
  ${r.teams && r.teamDefs.some((t, i) => !r.players.some((p) => p.team === i)) ? `<p class="warn">${esc(r.teamDefs.filter((t, i) => !r.players.some((p) => p.team === i)).map(tName).join(' and '))} ${r.teamDefs.filter((t, i) => !r.players.some((p) => p.team === i)).length > 1 ? 'have' : 'has'} no player yet. Tap Add a Player.</p>` : ''}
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
    <div class="row">${card && edits ? '<button class="btn grow" data-act="course-reset">Put the Course\u2019s Numbers Back</button>' : ''}<button class="btn primary grow" data-act="card-edit">Done</button></div></div>`;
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
      <button class="btn ghost" data-act="course-back">Back to Results</button></div>${credit}</div>`;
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
    ${!r.course && !c.edit ? '<button class="btn ghost" data-act="card-edit">Enter Holes by Hand</button>' : ''}
    ${r.course ? '' : startPick}
    </div></div>`;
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
    <p class="muted">Strokes are worked out against the best player in the group${r.holes < 18 ? ', and scaled down for ' + r.holes + (r.holes === 1 ? ' hole' : ' holes') : ''}. ${given.length ? given.map(([n, s]) => `<b>${esc(n)} gets ${s}</b>`).join(', ') + '.' : 'Enter the handicaps to see who gets strokes.'}</p>` : ''}</div>`;
}

/** One section of the layout page, folded under its name so the page is short. Tap the name to open it. */
const lookSect = (id, name, open) => `<details class="drop lk" data-fold="lk-${id}" ${(ui.folds['lk-' + id] ?? (open || !!window.RR_FOLDS_OPEN)) ? 'open' : ''}><summary><span class="grow">${name}</span></summary><div class="col">`;
function lookScreen() {
  const lall = !!window.RR_FOLDS_OPEN, ltab = ui.ltab === 'adv' ? 'adv' : 'ess'; // two tabs: what most videos need, and everything else. The tests lay out both
  const tpl = view() === 'layout', r = tpl ? S.tdraft : S.draft; if (!r) return go(tpl ? 'layouts' : 'home'), '';
  const k = lookOf(r), raw = r.look, free = !pro(); // what shows is fitted to the round and the plan. What is switched lands in the round's own layout
  { const pv = ui.preview || 'play', key = pv.startsWith('x-') ? pv.slice(2) : { status: 'status', replay: 'replay', caption: 'captions', count: 'counter', stats: 'stats', meet: 'meet', hole: 'holeCards', lower: 'lower' }[pv]; // a card that is no longer in the video is not left in the preview
    if ((key && !k[key] && !(pv === 'hole' && k.flyover)) || (pv === 'winner' && !tpl && r.players.length < 2)) ui.preview = pv === 'stats' ? 'final' : 'play'; }
  return `${tpl ? head(r.tplId ? 'Edit Layout' : 'New Layout', 'layouts', 'Layouts') : head('Video Layout', 'players', 'Step 2 of 2')}
  <div class="sticky col">${frame(k)}
  ${(() => {
    // Two rows of cards to look at: the round's own, then the ones about a player. A card shows here once it is switched on,
    // and the scorecard is listed once although it plays after every hole and again at the end.
    const on = (id) => ui.preview === id || (id === 'play' && ['pop', 'status', 'replay', 'caption', 'count'].includes(ui.preview)) || (id === 'recap' && ['final', 'stats'].includes(ui.preview));
    // every card that is switched on, in the order it plays in the video, wrapped into rows of four
    const list = [['intro', 'Intro'], ...(k.stakes ? [['x-stakes', 'Stakes']] : []), ...(k.meet ? [['meet', 'Players']] : []), ...(k.h2h && (tpl || sides(r).length === 2) ? [['x-h2h', 'Versus']] : []), ...(k.bag ? [['x-bag', 'Bag']] : []),
      ...(k.holeCards ? [['hole', 'Hole']] : []), ...(k.lower ? [['lower', 'Name Tag']] : []), ['play', 'Play'], ...(k.contest ? [['x-contest', 'Challenge']] : []), ['recap', 'Scorecard'], ...(k.turn ? [['x-turn', 'Turn']] : []),
      ...(r.players.length > 1 || tpl ? [['winner', 'Winner']] : []), ...(k.potr ? [['x-potr', r.players.length > 1 || tpl ? 'Best Player' : 'Summary']] : []), ...(k.outro ? [['x-outro', 'Outro']] : [])];
    return `<div class="seg strip">${list.map(([id, n]) => `<button data-preview="${id}" aria-pressed="${on(id)}">${n}</button>`).join('')}</div>`;
  })()}</div>
  ${tpl ? `<div class="col"><h2>Layout Name</h2><input type="text" data-tpl-name maxlength="24" value="${esc(r.tplName || '')}" placeholder="For example, Saturday Skins" aria-label="Layout name"></div>`
    : S.templates.length && !free ? `<div class="col">${dropdown('tpl', 'Choose a Template', (S.templates.find((t) => sameLook(t.look, raw)) || { name: sameLook(DEFAULT_LOOK, raw) ? 'Design From Scratch' : 'Choose a Template' }).name, S.templates.map((t) => `<button class="chip" data-use-tpl="${t.id}" aria-pressed="${sameLook(t.look, raw)}">${esc(t.name)}</button>`).join('') + `<button class="chip" data-use-tpl="@scratch" aria-pressed="${sameLook(DEFAULT_LOOK, raw)}">Design From Scratch</button>`)}</div>` : ''}
  <div class="seg stabs" role="tablist">${[['ess', 'Essentials'], ['adv', 'Advanced']].map(([id, n]) => `<button role="tab" data-ltab="${id}" aria-pressed="${ltab === id}">${n}</button>`).join('')}</div>
  ${ltab === 'ess' && !lall ? `<div class="col"><h2>In the Video</h2><div class="card">
    ${tgl('meet', 'Player intro cards', k.meet)}${tgl('holeCards', 'Hole intro cards', k.holeCards)}${tgl('tracer', 'Shot tracer', k.tracer)}${tgl('replay', 'Slow-motion replay of best shots', k.replay)}${tgl('captions', 'Captions', k.captions)}${tgl('outro', 'Outro card', k.outro)}</div></div>` : ''}
  ${ltab === 'ess' || lall ? `${lookSect('colors', 'Colors and Lettering', true)}
  <div class="col"><h2>Board Color</h2>${swatches('look-theme', k.theme)}</div>
  <div class="col"><h2>Accent Color</h2>${swatches('look-accent', k.accent)}</div>
  <div class="col"><h2>Lettering</h2><div class="opts">${Object.keys(FONTS).map((n) => `<button class="chip" style="font-family:${FONTS[n].replace(/"/g, "'")}" data-look-font="${n}" aria-pressed="${k.font === n}">${n}</button>`).join('')}</div></div></div></details>
  ${lookSect('music', 'Music and Sound', false)}
  <div class="col">${musicPanel(r, k, tpl).replace(/<p class="muted">[^<]*<\/p>/g, '')}</div></div></details>
  ${lookSect('logo', 'Your Logo', false)}
  <div class="col">
    ${k.logo ? `<div class="logobox"><img src="${k.logo}" alt="Your logo"></div><div class="row"><label class="btn grow">Replace Logo<input type="file" accept="image/*" data-logo></label><button class="btn ghost danger" data-act="del-logo">Remove</button></div>`
      : `<label class="upload">${svg(['M12 3l5 5h-3.2v6h-3.6V8H7zM5 18h14v2.5H5z'])}<b>Upload Logo</b><input type="file" accept="image/*" data-logo></label>`}</div></div></details>` : ''}
  ${ltab === 'adv' || lall ? `${lall ? '' : '<button class="proline" data-go="settings/plan"><i class="pill best">Pro</i><span class="grow">Advanced comes with Pro. It is unlocked while Round Reel is in testing.</span><span class="go">See Plans</span></button>'}${lookSect('board', 'Scoreboard', true)}
  <div class="col"><h2>Scoreboard Style</h2><div class="opts">${chips('look-style', ['Broadcast', 'Ticker', 'Classic', 'Minimal', 'Pills', 'Blade', 'Tour', 'Marquee', 'Outline', 'Colors'], k.style)}</div></div>
  <div class="col"><h2>Position</h2><div class="card corners">${[['tl', 'top:8px;left:8px', 'Top left'], ['tr', 'top:8px;right:8px', 'Top right'], ['bl', 'bottom:8px;left:8px', 'Bottom left'], ['br', 'bottom:8px;right:8px', 'Bottom right']].map(([c, pos, n]) => `<button data-look-corner="${c}" aria-pressed="${k.corner === c}" aria-label="${n}"><i style="${pos}"></i></button>`).join('')}</div></div>
  <div class="col"><h2>Scoreboard Background</h2><div class="seg"><button data-glass="0" aria-pressed="${!k.glass}">Solid</button><button data-glass="1" aria-pressed="${!!k.glass}">See-through</button></div></div>
  <div class="col"><h2>Label</h2><input type="text" data-look-label maxlength="22" value="${esc(k.label)}" placeholder="Course or event name, optional" aria-label="Label"></div>
  <div class="col"><h2>Icon</h2><div class="row wrap icons">${ICON_NAMES.map((n) => `<button data-look-icon="${n}" aria-pressed="${k.icon === n}" aria-label="${n}">${n === 'None' ? 'None' : svg(iconPaths(n))}</button>`).join('')}</div></div></div></details>
  ${lookSect('cards', 'Cards', false)}
  <div class="col"><h2>Scorecard Style</h2><div class="opts">${chips('look-card', CARD_STYLES.map(([id, name]) => ({ id, name })), k.card || 'Grid')}</div></div>
  <div class="col"><h2>Card Background</h2>${swatches('look-cardbg', k.cardBg || k.theme)}</div>
  <div class="col"><h2>Opening Card</h2><div class="seg"><button data-intro-bg="card" aria-pressed="${k.introBg !== 'clip'}">Plain Card</button><button data-intro-bg="clip" aria-pressed="${k.introBg === 'clip'}">Over Your Intro Video</button></div></div>
  <div class="col"><h2>Final Scorecard</h2><div class="seg"><button data-final-bg="color" aria-pressed="${k.finalBg !== 'clip'}">Plain Color</button><button data-final-bg="clip" aria-pressed="${k.finalBg === 'clip'}">Over a Closing Video</button></div></div>
  <div class="col"><h2>Before the First Tee</h2><div class="card">
    ${tgl('h2h', 'Head to Head card', k.h2h)}${tgl('bag', "What's in the Bag card", k.bag)}${tgl('stakes', 'Match Stakes card', k.stakes)}</div>
    ${k.stakes && !tpl ? `<input type="text" data-rx="stakes" maxlength="40" value="${esc(r.stakes || '')}" placeholder="Loser Buys Lunch" aria-label="What is at stake">` : ''}</div>
  <div class="col"><h2>During the Round</h2><div class="card">
    ${tgl('flyover', 'Hole Flyover cards', k.flyover)}${tgl('lower', 'Name tag on first shot', k.lower)}${tgl('contest', 'Shot Challenge card', k.contest)}${tgl('turn', 'Turn card after hole 9', k.turn)}</div>
    ${k.flyover && !tpl && !(k.recap && k.between === 'photo') ? `<div class="thumbs">${(r.bgs || []).map((id, i) => `<button class="thumb" data-act="del-bg" data-id="${id}" aria-label="Remove photo ${i + 1}" style="background-image:url(${bgOf(id).url})"><span>✕</span></button>`).join('')}
      <label class="btn">Add Course Photos<input type="file" accept="image/*" multiple data-bgs></label></div>` : ''}
    ${k.contest && !tpl ? `<div class="seg">${CONTESTS.map(([id, n]) => `<button data-ctype="${id}" aria-pressed="${((r.contest || {}).type || 'ctp') === id}">${n}</button>`).join('')}</div>
    <label class="row between"><span>Challenge Hole</span><select data-rx="contestH" aria-label="Challenge hole" style="width:auto"><option value="-1">Not Set</option>${Array.from({ length: r.holes }, (_, h) => `<option value="${h}" ${contestHole(r) === h ? 'selected' : ''}>Hole ${holeNo(r, h)}</option>`).join('')}</select></label>` : ''}</div>
  <div class="col"><h2>Running Counter</h2><div class="seg">${COUNTERS.map(([id, n]) => `<button style="font-size:13px" data-counter="${id}" aria-pressed="${(k.counter || '') === id}">${n}</button>`).join('')}</div></div>
  <div class="col"><h2>At the End</h2><div class="card">
    ${tgl('potr', 'Player of the Round card', k.potr)}${tgl('outro', 'Outro card', k.outro)}</div>
    ${k.outro ? `<input type="text" data-look-text="outroText" maxlength="44" value="${esc(k.outroText || '')}" placeholder="Next Round: Saturday at Pine Hills" aria-label="Line on the outro card">` : ''}</div></div></details>
  ${lookSect('show', 'Show on the Video', false)}
  <div class="col"><h2>On the Scoreboard</h2><div class="card">
    ${tgl('full', 'Full size scoreboard', k.full, 'Off makes the board smaller')}
    ${tgl('par', 'Par for the hole', k.par)}${tgl('dist', 'Yardage', k.dist)}${tgl('shots', 'Shot counter', k.shots)}
    ${tgl('shotInfo', 'Distance and club for each shot', k.shotInfo !== false, 'Shown on the shots where you note them while filming')}
    ${tgl('photoBoard', 'Player photos on the scoreboard', k.photoBoard)}</div></div>
  <div class="col"><h2>Cards and Moments</h2><div class="card">
    ${tgl('recap', 'Full scorecard after each hole', k.recap, 'The board grows to the middle of the screen')}
    ${tgl('photoCards', 'Player photos on the cards', k.photoCards)}
    ${tgl('holeCards', 'Hole intro cards', k.holeCards)}${tgl('pops', 'Birdie and eagle pop-ups', k.pops !== false)}${k.holeCards ? '' : tgl('status', 'Standings at each tee', k.status)}
    ${tgl('stats', 'Round stats card', k.stats)}${tgl('fade', 'Fade between holes', k.fade)}${tgl('replay', 'Slow-motion replay of best shots', k.replay)}
    ${tgl('meet', 'Player intro cards', k.meet)}${k.meet ? tgl('meetPhoto', 'Photos on the intro cards', k.meetPhoto !== false) : ''}</div></div>
  <div class="col"><h2>Tracer and Captions</h2><div class="card">
    ${tgl('tracer', 'Shot tracer', k.tracer, 'A line that follows the ball. You add one to each shot in the Studio')}
    ${tgl('traceApex', 'Mark the top of the flight', k.traceApex, 'A small APEX label where the ball is highest')}
    ${tgl('captions', 'Captions', k.captions, 'What is said shows as words on the video. They are written in the studio')}</div></div>
  ${k.captions ? `<div class="col"><h2>Caption Text</h2><div class="seg"><button data-capcolor="white" aria-pressed="${k.capColor !== 'black'}">White</button><button data-capcolor="black" aria-pressed="${k.capColor === 'black'}">Black</button></div></div>
  <div class="col"><h2>Caption Style</h2><div class="seg"><button data-capcard="1" aria-pressed="${k.capCard !== false}">On a Card</button><button data-capcard="0" aria-pressed="${k.capCard === false}">Text Only</button></div></div>` : ''}
  ${k.meet ? `<div class="col"><h2>Intro Card Side</h2><div class="seg"><button data-meetside="left" aria-pressed="${k.meetSide !== 'right'}">Left</button><button data-meetside="right" aria-pressed="${k.meetSide === 'right'}">Right</button></div></div>` : ''}
  ${k.meet && k.meetPhoto !== false ? `<div class="col"><h2>Intro Card Photo</h2><div class="seg"><button data-meetshape="round" aria-pressed="${k.meetShape !== 'wide'}">Round</button><button data-meetshape="wide" aria-pressed="${k.meetShape === 'wide'}">Full Width</button></div></div>` : ''}
  ${k.recap ? `<div class="col"><h2>Behind the Scorecard</h2>
      <div class="seg"><button data-between="replay" aria-pressed="${k.between !== 'photo'}">Replay Last Shot</button><button data-between="photo" aria-pressed="${k.between === 'photo'}">Your Photos</button></div>
      ${k.between === 'photo' && tpl ? '<p class="muted">Photos are added when you set up a round, since they belong to that day.</p>' : k.between === 'photo' ? `<div class="thumbs">${(r.bgs || []).map((id, i) => `<button class="thumb" data-act="del-bg" data-id="${id}" aria-label="Remove photo ${i + 1}" style="background-image:url(${bgOf(id).url})"><span>✕</span></button>`).join('')}
        <label class="btn">Add Photos<input type="file" accept="image/*" multiple data-bgs></label></div>
        <p class="muted">${(r.bgs || []).length ? 'Photos take turns, one per hole, in this order. Tap a photo to remove it.' : 'Add course or group photos. Until you add one, the replay is used.'}</p>`
    : ''}</div>` : ''}
  <div class="col"><h2>Tracer Line</h2><div class="opts trc">${Object.entries(TRACE_COLORS).map(([n, c]) => `<button class="chip" data-trcolor="${n}" aria-pressed="${(k.traceColor || TRACE_DEFAULT) === n}"><i style="background:${c}"></i>${n}</button>`).join('')}</div>
    <div class="seg">${TRACE_STYLES.map(([id, n]) => `<button data-trstyle="${id}" aria-pressed="${(k.traceStyle || 'line') === id}">${n}</button>`).join('')}</div>
    <div class="seg">${TRACE_WIDTHS.map(([w, n]) => `<button data-trwidth="${w}" aria-pressed="${(k.traceWidth || 1) === w}">${n}</button>`).join('')}</div></div></div></details>` : ''}
  ${tpl ? `${message()}<button class="btn primary big" data-act="tpl-save">Save Layout</button>`
    : `${free ? '' : `<div class="card pad col"><h2>Save This Layout</h2><div class="row"><input type="text" data-save-name maxlength="24" value="${esc(ui.saveName || '')}" placeholder="Name, for example Saturday Skins" aria-label="Name for this layout"><button class="btn" data-act="tpl-keep">Save</button></div></div>`}
  ${message()}
  <button class="btn primary big" data-act="start">${desk() ? 'Open the Studio' : svg(CAMERA) + ' Start Filming'}</button>`}`;
}

function scoreEntry(r, h) {
  r = at(r, h); // several formats: the boxes are the ones this hole's game asks for
  // In a team game with a score per player, show which ball counts and what the team makes on the hole.
  const R = rules(r), teamGame = r.teams && !teamEntry(r), S = teamGame ? sides(r) : [];
  const counts = (id, v) => { const s = S.find((x) => x.members.some((p) => p.id === id)); return s && s.members.length > 1 && R.count !== 'total' && net(r, h, id) === sideHole(r, s, h); };
  const filmed = (id) => { const l = strokesOn(r, h, id); return l.length ? (sharedStrokes(r) ? l[l.length - 1].s : l.length) : 0; };
  const sum = teamGame ? `<p class="muted">${R.count === 'total' ? 'Every score on the team is added together.' : 'The lowest score on each team is the one that counts.'} This hole: ${S.map((s) => `<b>${esc(s.name)} ${sideHole(r, s, h)}</b> (${fmtPar(sideHole(r, s, h) - sidePar(r, s, h))})`).join(', ')}.</p>` : '';
  return `<div class="card">${units(r).map((u) => { const v = got(r, h, u.id); return `<div class="prow"><span class="dot" style="background:${u.color}"></span>
    <div class="grow"><b>${esc(u.name)}</b><br><span class="muted">${scoreWord(v - parOf(r, h))}${filmed(u.id) ? ' · ' + filmed(u.id) + ' filmed' : ''}${strokesOnHole(r, u.id, h) ? ` · ${strokesOnHole(r, u.id, h) === 1 ? 'a stroke' : strokesOnHole(r, u.id, h) + ' strokes'} back, net ${net(r, h, u.id)}` : ''}${counts(u.id, v) ? ' · <b class="now">Counts</b>' : ''}</span></div>
    <button class="stepper" data-score="${esc(u.id)}" data-d="-1" data-h="${h}" aria-label="One less for ${esc(u.name)}">−</button><span class="num">${v}</span>
    <button class="stepper" data-score="${esc(u.id)}" data-d="1" data-h="${h}" aria-label="One more for ${esc(u.name)}">+</button></div>`; }).join('')}</div>${sum}`;
}

/* ---------- filming ----------
 * The page is laid out in the order things are needed with a club in the other hand: the hole at the
 * top, the picture, who is hitting, the record button, then what was just saved. Everything that is
 * set once (zoom, timer, the hole's numbers) folds away under it.
 */
const STAR = ['M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.5 5.7 21.1l1.5-7L2 9.3l7-.8z'];
const TAGS = ['Great shot', 'Fairway', 'Green', 'Rough', 'Bunker', 'Water', 'Penalty', 'Long putt', 'Use this one', 'Cut this'];
/** A card that folds open and shut, and stays the way it was left. */
const drop = (id, summary, body, open) => `<details class="drop" data-fold="${id}" ${(ui.folds[id] ?? !!open) ? 'open' : ''}><summary><span class="grow">${summary}</span></summary><div class="col">${body}</div></details>`;
/** The player picked as hitting. It stays picked until you change it. */
// Honors: whoever won the hole just played tees off first on the next one, so the filming picker starts on them. A tied hole
// leaves the honor where it was. With team scores, it goes to that team, and stays on a teammate who was already picked.
function honors(r, h) {
  if (r.reel || !r.scores[h]) return;
  const us = units(at(r, h)), low = Math.min(...us.map((u) => got(r, h, u.id))), best = us.filter((u) => got(r, h, u.id) === low);
  if (us.length > 1 && best.length === 1) {
    const mine = r.players.filter((p) => (teamEntry(at(r, h)) ? 'T' + p.team : p.id) === best[0].id);
    if (mine.length) r.honor = (mine.find((p) => p.id === r.who) || mine[0]).id;
  }
  if (r.honor && r.players.some((p) => p.id === r.honor)) r.who = r.honor;
}
const who = (r) => (r.players.some((p) => p.id === r.who) ? r.who : r.players[0].id);
const whoName = (r, id) => { const p = r.players.find((x) => x.id === id); return p ? p.name : ''; };
/** The stroke a saved clip counts as on its hole. */
const shotOf = (r, c) => { const e = strokesOn(r, c.h, shotKey(at(r, c.h), c.who)).find((x) => x.c === c); return e ? e.s : 0; };
const lastClip = () => { const r = round(); return (r && ui.lastClip && r.clips.find((c) => c.id === ui.lastClip.id)) || null; };
/** A player's face for a button: their photo, or their first letter on their colour. */
const face = (r, p) => { const pic = r.photos && r.photos[p.id]; return `<span class="face" style="background-color:${sideColor(r, p, r.players.indexOf(p))}${pic ? `;background-image:url(${pic})` : ''}">${pic ? '' : esc((p.name || '?').trim()[0] || '?').toUpperCase()}</span>`; };
/** The buttons that say who a clip belongs to. `hole` adds each player's count on that hole. */
const whoPicker = (r, cur, attr, hole) => {
  const film = hole != null, nx = film ? r.clips.filter((c) => c.h === hole && c.x && !c.after).length : 0, tries = film && sharedStrokes(at(r, hole)), one = r.players.length === 1;
  const btn = (p) => {
    const n = !film ? 0 : tries ? r.clips.filter((c) => c.h === hole && !c.x && c.who === p.id).length : nextShot(r, hole, p.id) - 1;
    const tally = !film ? '' : tries ? n + (n === 1 ? ' hit filmed' : ' hits filmed') : p.id === cur ? 'Shot ' + (n + 1) + ' is next' : n + (n === 1 ? ' shot filmed' : ' shots filmed');
    return `<button class="hit" data-${attr}="${esc(p.id)}" aria-pressed="${p.id === cur}">${face(r, p)}<span class="grow"><span class="nm">${esc(one && film ? 'Golf Shot' : p.name)}</span>${tally ? `<span class="tally">${tally}</span>` : ''}</span></button>`;
  };
  // A row of faces: each player's photo, or their initials on their colour, with the first name under it. It holds four
  // players and Extra on one line of a phone, whatever the length of the names.
  const ini = (p) => { const w = (p.name || '').trim().split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); };
  const dot = (p) => { const pic = r.photos && r.photos[p.id]; return `<span class="face" style="background-color:${sideColor(r, p, r.players.indexOf(p))}${pic ? `;background-image:url(${pic})` : ''};box-shadow:0 0 0 2px var(--paper),0 0 0 4px ${sideColor(r, p, r.players.indexOf(p))}">${pic ? '' : esc(ini(p))}</span>`; };
  const small = (p) => {
    const n = !film ? 0 : tries ? r.clips.filter((c) => c.h === hole && !c.x && c.who === p.id).length : nextShot(r, hole, p.id) - 1;
    const tally = !film ? '' : tries ? (n ? n + (n === 1 ? ' hit' : ' hits') : '') : p.id === cur ? 'Shot ' + (n + 1) : n ? n + ' filmed' : '';
    return `<button class="hit c" data-${attr}="${esc(p.id)}" aria-pressed="${p.id === cur}" aria-label="${esc(p.name)}">${dot(p)}<span class="nm">${esc(one && film ? 'Shot' : shortName(r, p) || p.name)}</span><span class="tally">${tally || '\u00a0'}</span></button>`;
  };
  if (r.players.length > 1 || r.teams) return `<div class="hitters c" style="grid-template-columns:repeat(${Math.min(5, r.players.length + 1)},minmax(0,1fr))">${(r.teams ? r.teamDefs.flatMap((t, i) => r.players.filter((p) => p.team === i)) : r.players).map(small).join('')}<button class="hit c x" data-${attr}="extra" aria-pressed="${cur === 'extra'}"><span class="face plain">${svg(CAMERA)}</span><span class="nm">Extra</span><span class="tally">${film && nx ? nx + ' filmed' : '\u00a0'}</span></button></div>`;
  const extra = `<button class="hit x" data-${attr}="extra" aria-pressed="${cur === 'extra'}"><span class="face plain">${svg(CAMERA)}</span><span class="grow"><span class="nm">Extra</span><span class="tally">${film && nx ? nx + ' filmed · ' : ''}No scoreboard</span></span></button>`;
  // in a team game each team gets its own column, under its name and color
  if (r.teams) return `<div class="col" style="gap:8px"><div class="opts teamcols">${r.teamDefs.map((t, i) => { const ms = r.players.filter((p) => p.team === i); return ms.length ? `<div class="col" style="gap:6px"><span class="tname"><i style="background:${COLORS[t.color]}"></i>${esc(tName(t))}</span>${ms.map(btn).join('')}</div>` : ''; }).join('')}</div>${extra}</div>`;
  return `<div class="hitters">${r.players.map(btn).join('')}${extra}</div>`;
};
/* Zoom: 1× is the phone's standard lens and the picture never goes wider than that. It can be
 * changed with the buttons on the picture, with two fingers, or with the slider, before a clip or
 * while it records. When the phone's own zoom cannot be driven, the app crops the picture instead
 * and remembers when the zoom moved, so the finished video zooms at the same moments. */
const zoomTop = () => (ui.hwZoom ? Math.min(10, cam.zoomMax()) : 4);
const zoomStops = () => [1, 2, 3, 5].filter((z) => z <= zoomTop() + 0.01 && (z < 5 || ui.hwZoom));
const zoomText = (z) => (Math.abs(z - Math.round(z)) < 0.05 ? Math.round(z) : z.toFixed(1)) + '×';
const zoomOn = () => { const z = ui.zoom || 1; return ui.zoomAim || zoomStops().filter((s) => s <= z + 0.04).pop() || 1; }; // the button that is lit: the one being glided to, or the one at or under the zoom
const zoomChips = () => `<div class="zooms" role="group" aria-label="Zoom">${zoomStops().map((z) => `<button data-zoomset="${z}" aria-pressed="${z === zoomOn()}" aria-label="Zoom ${z} times">${z === zoomOn() ? zoomText(ui.zoom || 1) : z + '×'}</button>`).join('')}</div>`;
function showZoom() {
  const z = ui.zoom || 1, on = zoomOn();
  document.querySelectorAll('.zooms button').forEach((b) => { const s = +b.dataset.zoomset; b.setAttribute('aria-pressed', s === on); b.textContent = s === on ? zoomText(z) : s + '×'; });
  for (const id of ['zoomval', 'zoomsum']) { const el = document.getElementById(id); if (el) el.textContent = z.toFixed(1) + '×'; }
  const sl = document.querySelector('[data-camzoom]'); if (sl && document.activeElement !== sl) sl.value = z;
}
function setZoomNow(z) {
  z = Math.round(Math.min(zoomTop(), Math.max(1, z || 1)) * 100) / 100;
  ui.zoom = z;
  if (ui.hwZoom) cam.setZoom(z);
  else if (cam.recording() && ui.zk && ui.zk.length < 1200) { // the picture is cropped, so note when the zoom moved
    const t = Math.round(cam.elapsed() * 100) / 100, last = ui.zk[ui.zk.length - 1];
    if (last && t - last[0] < 0.03) last[1] = z; else ui.zk.push([t, z]);
  }
  showZoom();
}
let zoomAnim = 0;
const stopGlide = () => { cancelAnimationFrame(zoomAnim); ui.zoomAim = 0; };
/** A tap on 2× glides there instead of jumping, so it looks right in a clip that is recording. The button lights at once. */
function zoomTo(target) {
  stopGlide();
  const from = ui.zoom || 1, t0 = performance.now(), calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm || Math.abs(target - from) < 0.02) return setZoomNow(target);
  ui.zoomAim = target; showZoom();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / 380), e = p * p * (3 - 2 * p);
    if (p >= 1) ui.zoomAim = 0;
    setZoomNow(from * Math.pow(target / from, e));
    if (p < 1) zoomAnim = requestAnimationFrame(step);
  };
  zoomAnim = requestAnimationFrame(step);
}
const camLine = () => { const i = cam.info(); return i.w ? `Camera is on at ${i.w} × ${i.h}` : 'Camera is on'; };
const delayWords = (n) => (n === 60 ? '1 minute' : n + ' seconds');

/** The clip that was just saved: what it was filed as, and the quick ways to put it right. */
function savedCard(r) {
  const c = lastClip();
  if (!c || cam.recording() || counting()) return '';
  const here = ui.outro ? c.end : r.stage === 'intro' ? c.h < 0 : r.stage === 'recap' ? c.h === r.hole && c.after : c.h === r.hole && !c.after && !c.end;
  if (!here) return '';
  const what = c.au ? 'voice recording' : c.end ? 'closing video' : c.h < 0 && c.pid ? esc(firstName(r.players.find((p) => p.id === c.pid))) + '\u2019s intro' : c.h < 0 ? 'intro clip' : c.x ? 'extra' : (sharedStrokes(at(r, c.h)) ? 'stroke ' : 'shot ') + shotOf(r, c) + (r.players.length > 1 ? ' for ' + esc(whoName(r, c.who)) : '');
  const canMove = !c.x && r.players.length > 1;
  const more = [time(c.b - c.a) + ' long', c.club ? clubName(c.club) : '', c.yd ? c.yd + (c.ft ? ' feet' : ' yards') : ''].filter(Boolean).join(' · ');
  const RING = ['M12 5V2L7.5 6 12 10V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z'], PERSON = ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0z'], STAR = ['M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z'], BOOK = ['M6 2h11a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm2 5v2h7V7zm0 4v2h7v-2zm0 4v2h4v-2z'];
  return `<div class="saved col" id="saved"><div class="row"><span class="tick" aria-hidden="true">✓</span><span class="grow what"><b>${(what[0].toUpperCase() + what.slice(1)).replace(' for ', ' \u00b7 ')}</b><span class="muted">${esc(more)}</span></span></div>
    <div class="quick"><button class="ib" data-act="redo" aria-label="Redo this clip" title="Redo">${svg(RING)}</button>${canMove ? `<button class="ib" data-act="lc-who" aria-expanded="${!!ui.fixWho}" aria-label="Swap player" title="Swap Player">${svg(PERSON)}</button>` : ''}<button class="ib" data-act="lc-star" aria-pressed="${!!c.star}" aria-label="Highlight" title="Highlight">${svg(STAR)}</button><button class="ib" data-act="lc-note" aria-expanded="${!!ui.noteOpen}" aria-pressed="${!!c.note}" aria-label="Note" title="Note">${svg(BOOK)}</button></div>
    ${ui.fixWho && canMove ? `<div class="col" style="gap:6px"><span class="muted">Who really hit it? Tap the player and the clip moves to them.</span><div class="hitters">${r.players.map((p) => `<button class="hit" data-lcwho="${esc(p.id)}" aria-pressed="${p.id === c.who}">${face(r, p)}<span class="grow"><span class="nm">${esc(p.name)}</span></span></button>`).join('')}</div></div>` : ''}
    ${ui.noteOpen ? `<div class="col" style="gap:8px"><input type="text" data-clipnote maxlength="80" value="${esc(c.note || '')}" placeholder="A note to yourself about this clip" aria-label="Note for this clip">
      <div class="tags">${TAGS.map((t) => `<button class="tag" data-tag="${t}" aria-pressed="${(c.note || '').split(', ').includes(t)}">${t}</button>`).join('')}</div>
      <p class="muted">Notes and highlights are for you. They show beside the clip in the Studio, not on the video.</p></div>` : c.note ? `<p class="muted">Note: ${esc(c.note)}</p>` : ''}</div>`;
}

/** The club to point out for the next shot, when the hitter owns the phone and their bag has distances. */
function clubTip(r) {
  const nx = r.next || {}, w = who(r), h = r.hole;
  if (!r.me || w !== r.me || nx.ft) return null;
  const bag = profile().clubs, far = +nx.yd || (nextShot(r, h, w) === 1 ? r.yards[h] || 0 : 0), id = suggestClub(bag, far);
  return id && nx.club !== id ? { id, text: 'From ' + far + ' yards your ' + clubName(id) + ' is the closest, at ' + bag[id] + '. It has a gold edge.' } : null;
}
/** Distance and club for the next shot. Both are optional, and both go on the scoreboard with that clip. */
function shotFold(r, h) {
  const nx = r.next || {}, w = who(r), mine = !!r.me && w === r.me, bag = profile().clubs, bagged = CLUBS.filter((c) => +bag[c[0]] > 0).length >= 3;
  const list = mine && bagged ? CLUBS.filter((c) => c[0] === 'putter' || +bag[c[0]] > 0) : CLUBS;
  const shot = nextShot(r, h, w), tip = clubTip(r);
  const sum = [nx.yd ? nx.yd + (nx.ft ? ' feet' : ' yards') : '', clubName(nx.club)].filter(Boolean).join(' · ');
  // Always on show, in one row: the distance is typed in the moment before the shot. The club is not asked for
  // here; it can be added to any shot afterwards in the Studio.
  if (shot === 1) return ''; // the tee shot's distance is the hole's own, typed once beside the par, so it is not asked for twice
  return `<div class="row shotbar"><input class="grow" type="number" inputmode="numeric" min="1" max="700" data-nextyd value="${nx.yd || ''}" placeholder="Yards to the pin for shot ${shot}" aria-label="Yards to the pin"></div>`;
}

/** The filming pages carry no instructions: those live in the Help Center. Lines that report a fact (marked keep) stay. */
const bare = (html) => String(html).replace(/<p class="muted">(?:(?!<\/p>)[\s\S])*<\/p>/g, '');
function film() { const r = round(); if (r && !r.reel && !r.cam && desk()) return go('studio'), ''; return bare(filmPage()); } // a computer has no filming page
const firstName = (p) => ((p && p.name) || 'Player').trim().split(/\s+/)[0] || 'Player';
/** The player whose intro is being filmed: the one picked, or the first without an intro yet. */
const pintroWho = (r) => (r.players.some((p) => p.id === ui.pwho) ? ui.pwho : (r.players.find((p) => !r.clips.some((c) => c.h < 0 && c.pid === p.id)) || r.players[0]).id);
function filmPage() {
  const r = round(); if (!r) return go('home'), '';
  if (r.reel && r.done) { if (r.clips.length) return go('studio'), ''; r.done = false; } // a Reel with its clip deleted is filmed again
  if (r.done && !ui.outro) return go('final'), '';
  const k = lookOf(r), h = r.hole, hn = holeNo(r, h), lastHole = h === r.holes - 1, nextNo = lastHole ? 0 : holeNo(r, h + 1);
  const camOn = cam.cameraOpen(), micOn = cam.micOnly(), busy = cam.recording() || counting();
  const voiceOk = ui.outro || (r.stage === 'intro' && ui.side); // voice only is for the intro and the closing
  const count = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const yd = r.yards[h], facts = [isMulti(r) ? rules(at(r, h)).name : '', 'Par ' + parOf(r, h), yd ? yd + ' yards' : '', h + 1 + ' of ' + r.holes].filter(Boolean).join(' · ');
  const tagLine = r.reel ? (() => { const m = reelModel(r); return [m.name, m.facts].filter(Boolean).join(' \u00b7 ') || 'One shot'; })() : '';
  const title = r.cam ? ['Hole ' + hn, 'Camera for ' + (r.cam.owner || 'a Friend')] : r.reel ? ['Reel', tagLine] : ui.outro ? ['Closing Video', 'Plays under the final scorecard'] : r.stage === 'intro' ? (ui.pintro ? ['Player Intros', 'One short clip for each player'] : ['Opening', formatName(r) + ' · ' + r.holes + (r.holes === 1 ? ' hole' : ' holes')]) : r.stage === 'recap' ? ['Hole ' + hn + ' Scorecard', h + 1 + ' of ' + r.holes + ' played'] : ['Hole ' + hn, facts];
  // The arrow goes back one step: a player intro or the round intro to the opening, a first hole with nothing filmed to the opening, anything else to Rounds.
  const fresh = !r.reel && r.stage === 'play' && h === 0 && !r.scores[0] && !r.clips.some((c) => c.h >= 0);
  const backBtn = ui.outro ? 'data-act="outro-done" aria-label="Back"' : r.stage === 'intro' && ui.pintro ? 'data-act="pintro" aria-label="Back to the Opening"' : r.stage === 'intro' && ui.side ? 'data-act="side" aria-label="Back to the Opening"' : fresh ? 'data-act="reopen" aria-label="Back to the Opening"' : 'data-go="home" aria-label="Back to Rounds"';
  const top = `<div class="bar"><button class="btn icon" ${backBtn}>${svg(BACK)}</button><div class="holehead"><b>${title[0]}</b><span>${esc(title[1])}</span></div>${ui.outro || r.cam ? '<span style="width:48px"></span>' : '<button class="btn ghost" data-go="studio">Studio</button>'}</div>`;
  const plain = ui.side || ui.outro || (r.stage === 'play' && r.extra) || (r.stage === 'intro' && ui.pintro); // the opening card is not drawn over the picture
  const fr = `<div class="sticky">${frame(k, `<canvas id="camcv" width="${size(k)[0]}" height="${size(k)[1]}"></canvas>${micOn && voiceOk ? `<div class="msg">${svg(MIC, 'width="40" height="40"')}<br>Voice only. ${ui.outro ? 'The final scorecard' : 'The opening card'} shows while you talk.</div>` : ''}${camOn || (r.stage !== 'play' && !ui.side && !ui.outro && !ui.pintro) ? '' : `<div class="msg">${cam.cameraSupported() ? 'The camera is off.' : 'This browser cannot use the camera here. Use Upload Video instead.'}</div>`}
    ${camOn && !micOn && (r.stage === 'play' || ui.side || ui.outro || ui.pintro) ? zoomChips() : ''}
    ${r.reel && !busy && !ui.busy ? '<button class="camx" data-act="cam-shut" aria-label="Close the camera view">\u00d7</button>' : ''}
    ${counting() ? `<div class="count" id="count" aria-live="off">${countLeft()}</div>` : ''}<div class="badge ${cam.recording() ? 'on' : ''}" id="badge" ${cam.recording() ? '' : 'hidden'}><i></i><span>${cam.recording() ? 'REC ' + time(cam.elapsed()) : ''}</span></div>`)}</div>`;
  // The record row, shared by golf shots, the filmed intro, extras and the closing video.
  const recRow = (label, sub) => `<div class="recrow"><div class="grow col" style="gap:2px"><b class="next">${label}</b><span class="muted" id="caminfo">${ui.busy ? esc(ui.busy) : cam.recording() ? 'Recording. Tap the button to stop.' : counting() ? 'Get ready. Tap the button to cancel.' : micOn ? 'Microphone is on. No picture is recorded.' : camOn ? (sub || camLine()) + (r.delay ? ' · starts ' + delayWords(r.delay) + ' after you tap' : '') : cam.cameraSupported() ? 'Turn the camera on to film' : ''}${camOn && profile().micId && cam.micName() ? '<br>Sound from ' + esc(cam.micName()) : ''}</span></div>
    ${camOn ? `<button class="recbtn" id="rec" data-act="rec" aria-pressed="${busy}" aria-label="${cam.recording() ? 'Stop recording' : counting() ? 'Cancel the start timer' : 'Record'}"><i></i></button>` : cam.cameraSupported() ? `<button class="btn primary" data-act="camera">${svg(CAMERA)} Turn On Camera</button>` : ''}</div>${busy || desk() ? '' : `<label class="btn natcam">${svg(CAMERA)} Use the Phone’s Camera<input type="file" accept="video/*" capture="environment" data-import aria-label="Film this clip with the phone's own camera"></label>`}`;
  const voice = voiceOk && cam.cameraSupported() && !busy ? (micOn ? '<button class="btn" data-act="camera">Switch to Camera</button>' : `<button class="btn" data-act="mic">${svg(MIC)} ${camOn ? 'Switch to Voice Only' : 'Record Voice Only'}</button>`) : '';
  const camFold = camOn ? drop('cam', `Camera Settings<br><span class="muted">Start timer ${r.delay ? delayWords(r.delay) : 'off'}${micOn ? '' : ' · zoom <span id="zoomsum">' + (ui.zoom || 1).toFixed(1) + '×</span>'}</span>`, `
    ${micOn ? '' : `<label class="col" style="gap:0"><span class="row between"><span>Zoom</span><span class="muted" id="zoomval">${(ui.zoom || 1).toFixed(1)}×</span></span>
      <input type="range" min="1" max="${zoomTop()}" step="0.1" value="${ui.zoom || 1}" data-camzoom aria-label="Zoom"></label>
      <p class="muted">1.0× is the phone\u2019s standard lens, and the camera starts there every time. Zoom in with the buttons on the picture or with two fingers, before or while you record.</p>`}
    <div class="col" style="gap:6px"><span>Start timer</span><div class="seg">${DELAYS.map(([n, t]) => `<button data-delay="${n}" aria-pressed="${(r.delay || 0) === n}">${t}</button>`).join('')}</div>
    <p class="muted">${r.delay ? 'Tap record, then you have ' + delayWords(r.delay) + ' to get set. You hear beep, beep, ding, and recording starts right after the ding.' : 'Recording starts as soon as you tap record. Set a timer when you are filming yourself.'}</p></div>`) : '';
  const closing = r.clips.find((c) => c.end);
  const addFiles = `<label class="btn">${svg(['M11 16V7.8l-3.6 3.6L6 10l6-6 6 6-1.4 1.4L13 7.8V16zm-6 4a2 2 0 0 1-2-2v-3h2v3h14v-3h2v3a2 2 0 0 1-2 2z'])} Upload Video<input type="file" accept="video/*" multiple data-import></label><p class="muted">For a video you already filmed with your phone's own camera. You can pick several at once.</p>`;
  const deck = (inner) => `${top}${r.reel && ui.camShut ? '' : fr}<div class="deck col">${message()}${inner}</div>`;
  if (r.cam) { // this phone is a camera for someone else's round: pick who is hitting, film, and send the clips over afterwards
    const w = who(r), n = r.clips.length, sent = r.clips.filter((c) => c.sent).length, left = n - sent, here = r.clips.filter((c) => c.h === h).length;
    const pack = ui.camPack && ui.camPack.rid === r.id ? ui.camPack : null, to = esc(firstName({ name: r.cam.owner || 'the Owner' }));
    const send = !n ? '' : !left ? `<div class="card pad row between"><span><b>All ${n} ${n === 1 ? 'Clip' : 'Clips'} Sent</b></span><button class="btn ghost" data-act="cam-resend">Send Again</button></div>`
      : pack ? `<button class="btn primary big" data-act="cam-share">Send ${pack.files.length === 1 ? '1 Clip' : pack.files.length + ' Clips'} to ${to}</button>${left > pack.files.length ? `<span class="muted" style="text-align:center">${sent} of ${n} sent. The rest follow in the next batch.</span>` : ''}`
      : `<button class="btn big" data-act="cam-send" ${busy || ui.busy ? 'disabled' : ''}>Send My Clips (${left})</button>${sent ? `<span class="muted" style="text-align:center">${sent} of ${n} sent</span>` : ''}`;
    return deck(`<div class="col" style="gap:8px"><h2>Who Is Hitting</h2>${whoPicker(r, r.extra ? 'extra' : w, 'who', h)}</div>
    ${recRow(r.extra ? 'Next clip: an extra' : 'Next clip: ' + esc(shortName(r, r.players.find((x) => x.id === w) || {}) || whoName(r, w)), count(here, 'clip', 'clips') + ' on this hole')}
    ${savedCard(r)}
    <div class="row">${h > 0 ? `<button class="btn" data-act="cam-hole" data-d="-1" ${busy ? 'disabled' : ''} aria-label="Back to hole ${holeNo(r, h - 1)}">${svg(BACK)}</button>` : ''}${lastHole ? '' : `<button class="btn primary grow" data-act="cam-hole" data-d="1" ${busy ? 'disabled' : ''}>Go to Hole ${nextNo}</button>`}</div>
    ${send}
    ${camFold}`);
  }
  if (r.reel) {
    const c = r.clips[0];
    const one = `<label class="btn">${svg(['M11 16V7.8l-3.6 3.6L6 10l6-6 6 6-1.4 1.4L13 7.8V16zm-6 4a2 2 0 0 1-2-2v-3h2v3h14v-3h2v3a2 2 0 0 1-2 2z'])} Upload a Video Instead<input type="file" accept="video/*" data-import></label>`;
    if (ui.camShut) return deck(`${savedCard(r)}
    ${c ? '<button class="btn primary big" data-act="reel-done">Create Your Tracer</button><p class="muted">Five short steps, then save the video to your phone.</p>' : '<p class="muted">The camera view is closed.</p>'}
    <button class="btn ${c ? '' : 'primary'} big" data-act="cam-open">${svg(CAMERA)} ${c ? 'Film It Again' : 'Open the Camera'}</button>
    ${c ? `<p class="muted keep">Shot filmed, ${time(c.b - c.a)}. Filming again replaces this take.</p>` : ''}${one}`);
    return deck(`${recRow(c ? 'Shot filmed, ' + time(c.b - c.a) : 'Film your shot', c ? 'Recording again replaces this take' : '')}${savedCard(r)}
    ${c && !busy ? '<button class="btn primary big" data-act="reel-done">Create Your Tracer</button><p class="muted">Five short steps, then save the video to your phone. Not happy with the take? Tap Redo, or just record again.</p>'
    : busy ? '' : `<p class="muted">One shot, one recording, up to two minutes. ${k.shape === 'tall' ? 'Stand the phone upright and keep it still.' : 'Keep the phone still.'} Tap the yellow button, hit, then tap it again to stop.</p>`}
    ${camFold}${busy ? '' : one}`);
  }
  if (ui.outro) return deck(`${recRow(closing ? (closing.au ? 'Closing voice recorded, ' : 'Closing video filmed, ') + time(closing.b - closing.a) : 'No closing video yet')}${savedCard(r)}${voice}${camFold}
    <p class="muted">The final scorecard plays over this video. A slow view of the course, the clubhouse or the group works well. Or record your voice only, and the scorecard plays on a plain color while you talk. Recording again replaces the one you have.</p>
    <button class="btn primary big" data-act="outro-done">Done</button>
    ${addFiles}`);
  if (r.stage === 'intro') {
    const ni = r.clips.filter((c) => c.h < 0 && !c.pid).length, np = r.clips.filter((c) => c.h < 0 && c.pid).length, first = holeNo(r, 0);
    if (ui.pintro) { // one clip for each player, filmed with that player's card on the picture
      const pw = pintroWho(r), p = r.players.find((x) => x.id === pw), has = (id) => r.clips.some((c) => c.h < 0 && c.pid === id);
      return deck(`<div class="col" style="gap:8px"><h2>Who Is This</h2><div class="hitters">${r.players.map((x) => `<button class="hit" data-pwho="${esc(x.id)}" aria-pressed="${x.id === pw}" ${busy ? 'disabled' : ''}>${face(r, x)}<span class="grow"><span class="nm">${esc(x.name)}</span><span class="sub">${has(x.id) ? 'Intro filmed' : 'Not filmed yet'}</span></span></button>`).join('')}</div></div>
    ${recRow(has(pw) ? 'Film ' + esc(firstName(p)) + ' again' : 'Film ' + esc(firstName(p)) + '\u2019s intro', has(pw) ? 'A new take replaces the one you have' : '')}${savedCard(r)}${camFold}
    <button class="btn primary big" data-act="tee">Start Hole ${first}</button>
    <button class="btn big" data-act="pintro">Back to the Opening</button>
    <button class="btn ghost" data-act="roster" ${busy ? 'disabled' : ''}>Edit Players</button>`);
    }
    if (!ui.side) return deck(`<button class="btn big" data-act="side">${svg(CAMERA)} Film Round Intro${ni ? ' (' + ni + ')' : ''}</button>
    <button class="btn big" data-act="pintro">${svg(CAMERA)} Film Player Intro${np ? ' (' + np + ' of ' + r.players.length + ')' : ''}</button>
    <button class="btn primary big" data-act="tee">Start Hole ${first}</button>
    <button class="btn" data-act="cams">${svg(GROUP)} Add a Camera</button>
    <button class="btn ghost" data-act="roster">Edit Players</button>`);
    return deck(`${recRow(count(ni, 'intro clip', 'intro clips'))}${savedCard(r)}${voice}${camFold}
    <button class="btn primary big" data-act="tee">Start Hole ${first}</button>
    <button class="btn big" data-act="side">Back to the Opening</button>
    ${addFiles}`);
  }
  if (r.stage === 'recap') {
    const go2 = `<button class="btn primary big" data-act="${lastHole ? 'finish' : 'next'}">${lastHole ? 'Finish the Round' : 'Go to Hole ' + nextNo}</button>`;
    const endHere = lastHole ? '' : `<button class="btn ghost" data-act="finish">End After Hole ${hn}</button><p class="muted">Ending now makes the final scorecard from the holes played. You can pick the round back up later.</p>`;
    const na = r.clips.filter((c) => c.h === h && c.after).length;
    if (!ui.side) return deck(`${go2}
    <p class="muted">This scorecard plays for a few seconds after the hole. A wrong score can still be fixed in the Studio.</p>
    <div class="row"><button class="btn grow" data-act="replay">Replay the Card</button><button class="btn grow" data-act="side">${svg(CAMERA)} Film an Extra${na ? ' (' + na + ')' : ''}</button></div>${endHere}`);
    return deck(`${recRow(count(na, 'extra', 'extras') + ' after this hole')}${savedCard(r)}${camFold}
    <p class="muted">Extras are for anything that is not a golf shot: a walk, a reaction, the view. They play after this hole's scorecard, with no scoreboard on them.</p>
    ${go2}
    <button class="btn" data-act="side">Back to the Scorecard</button>
    ${endHere}${addFiles}`);
  }
  const shared = sharedStrokes(at(r, h)), w = who(r), shot = nextShot(r, h, w), hitSide = sides(r).find((s) => s.members.some((p) => p.id === w)) || sides(r)[0];
  const one = r.players.length === 1, n = r.clips.filter((c) => c.h === h && !c.after).length;
  const nextLabel = r.extra ? 'Next clip: an extra' : (shared ? 'Next clip: stroke ' : 'Next clip: shot ') + shot + (one ? '' : ' for ' + esc(shared ? hitSide.name : shortName(r, r.players.find((x) => x.id === w) || {}) || whoName(r, w)));
  const si = (r.si || {})[h], holeSum = ['Par ' + parOf(r, h), yd ? yd + ' yards' : 'no distance yet', hcpMode(r) === 'holes' ? 'handicap ' + (si || 'not set') : ''].filter(Boolean).join(' · ');
  return deck(`<div class="col" style="gap:8px"><h2>${one ? 'What you are filming' : 'Who is hitting'}</h2>${whoPicker(r, r.extra ? 'extra' : w, 'who', h)}</div>
  ${shared && !r.extra ? `<div class="card"><div class="prow"><span class="dot" style="background:${hitSide.color}"></span><div class="grow"><b>${esc(hitSide.name)}</b><br><span class="muted">Next clip is</span></div>
      <button class="stepper" data-act="stroke" data-d="-1" aria-label="One stroke back" ${shot < 2 ? 'disabled' : ''}>−</button><span class="num" style="width:auto;font-size:22px;white-space:nowrap">Stroke ${shot}</span>
      <button class="stepper" data-act="stroke" data-d="1" aria-label="One stroke on">+</button></div></div>
    <p class="muted">When teammates hit the same shot, it stays on one stroke. It moves to the next stroke by itself when a player hits again. If the number is wrong for the next clip, fix it with − and +.</p>` : ''}
  ${r.extra ? `<label class="row between"><span>Where It Goes</span><select data-xto aria-label="Where this clip goes" style="width:auto;max-width:210px" ${busy ? 'disabled' : ''}><option value="">Right Here, Hole ${hn}</option><option value="intro" ${ui.xto === 'intro' ? 'selected' : ''}>Round Intro</option>${r.players.map((p, i) => `<option value="p:${esc(p.id)}" ${ui.xto === 'p:' + p.id ? 'selected' : ''}>${esc(firstName(p) || 'Player ' + (i + 1))}’s Intro${r.clips.some((c) => c.h < 0 && c.pid === p.id) ? ' (Film Again)' : ''}</option>`).join('')}</select></label>` : shotFold(r, h)}
  ${recRow(nextLabel, count(n, 'clip', 'clips') + ' on this hole')}
  ${savedCard(r)}
  <div class="col"><h2>Scores for hole ${hn}</h2>${scoreEntry(r, h)}</div>
  <button class="btn primary big" data-act="hole-done">Finish Hole ${hn}</button>
  ${drop('hole', `Hole ${hn}<br><span class="muted">${esc(holeSum)}</span>`, `<div class="row"><div class="seg grow">${[3, 4, 5].map((p) => `<button data-par="${p}" aria-pressed="${parOf(r, h) === p}">Par ${p}</button>`).join('')}</div>
    <input type="number" inputmode="numeric" min="1" max="999" data-yards placeholder="Yards" aria-label="Yards" value="${r.yards[h] || ''}" style="width:96px"></div>
    ${hcpMode(r) === 'holes' ? `<label class="row"><span class="grow">Hole handicap on the scorecard<br><span class="muted">1 is the hardest hole</span></span><input type="number" inputmode="numeric" min="1" max="18" data-si placeholder="${h + 1}" aria-label="Hole handicap" value="${si || ''}" style="width:96px"></label>
      <p class="muted keep">${(() => { const g = r.players.filter((p) => strokesOnHole(r, p.id, h)).map((p) => esc(p.name)); return g.length ? 'Getting a stroke on this hole: <b>' + g.join(', ') + '</b>.' : 'Nobody gets a stroke on this hole.'; })()}</p>` : ''}
    <p class="muted">${r.course ? 'Filled in from ' + esc(r.course.name) + '. Change anything that is wrong.' : 'These show on the scoreboard. Pick a course when you set up a round and they fill themselves in.'}</p>`, !r.course)}
  ${camFold}
  <button class="btn" data-act="cams">${svg(GROUP)} ${cameras(r).length ? 'Cameras' : 'Add a Camera'}</button>
  <button class="btn ghost" data-act="finish">End the Round Here</button>
  ${addFiles}`);
}

function finalScreen() {
  const r = round(); if (!r) return go('home'), '';
  if (r.cam) return go('film'), '';
  if (r.reel) return go(r.clips.length ? 'studio' : 'film'), '';
  const k = lookOf(r), st = stats(r), aw = awards(r);
  const canResume = !(r.hole === r.holes - 1 && r.stage === 'recap');
  return `<div class="bar"><button class="btn icon" data-go="home" aria-label="Back to home">${svg(BACK)}</button><span class="step">Round Complete</span><span style="width:48px"></span></div>
  ${frame(k)}
  ${aw.length ? `<div class="row wrap">${aw.map((a) => `<div class="award"><span class="muted">${a.t}</span><b>${esc(a.n)}</b><span class="muted">${a.d}</span></div>`).join('')}</div>` : ''}
  ${played(r) ? `<div class="card scroll"><table class="stats"><tr><th>${teamEntry(r) ? 'Team' : 'Player'}</th><th>Strokes</th><th>To Par</th><th>Birdies</th><th>Pars</th><th>Bogeys</th></tr>
    ${st.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.st}</td><td>${fmtPar(x.toPar)}</td><td>${x.b}</td><td>${x.p}</td><td>${x.bo}</td></tr>`).join('')}</table></div>` : '<p class="note">No holes were scored.</p>'}
  <button class="btn" data-act="outro">${svg(CAMERA)} ${r.clips.some((c) => c.end) ? 'Change the Closing Video' : 'Film a Closing'}</button>
  <p class="muted">Optional. The final scorecard plays over it. You can film a video or record your voice only. Without one, the scorecard plays on a plain color.</p>
  <button class="btn primary big" data-go="studio">Review and Export</button>
  <button class="btn" data-act="cams">${svg(GROUP)} ${cameras(r).length ? 'Cameras' : 'Add Camera Clips'}</button>
  ${canResume ? '<button class="btn" data-act="resume">Keep Playing This Round</button>' : ''}`;
}

const STABS = [['build', 'Build'], ['edit', 'Edit'], ['tracer', 'Tracer'], ['sound', 'Sound'], ['share', 'Share']];
/** About how long a build of this length will take on this phone, from how fast its last builds went. Empty until one has been built here. */
function buildGuess(r, total) {
  const rate = S.rate || {}, size = sizeFor(r), known = Object.keys(rate).map(Number);
  if (!known.length || !total) return '';
  const near = rate[size] ? size : known.sort((x, y) => Math.abs(x - size) - Math.abs(y - size))[0], secs = total * rate[near] * (near === size ? 1 : (size / near) ** 2); // four times the picture takes about four times as long
  return secs < 50 ? 'Under a Minute' : 'About ' + Math.max(1, Math.round(secs / 60)) + (Math.round(secs / 60) <= 1 ? ' Minute' : ' Minutes');
}
function studio() {
  const r = round(); if (!r) return go('home'), '';
  if (r.cam) return go('film'), ''; // a camera films: the owner's phone edits
  if (r.reel && !r.clips.length) { r.done = false; ui.trx = null; save(); return go('film'), ''; } // nothing to review until the shot is filmed
  prepExtras(r); restoreBuilt(r);
  const k = lookOf(r), T = timeline(r, k), total = T.reduce((a, x) => a + x.len, 0);
  ui.sel = Math.min(ui.sel, Math.max(0, T.length - 1));
  const it = T[ui.sel], clip = it && it.k === 'clip' ? r.clips[it.i] : null;
  if (ui.trx) { if (clip && clip.id === ui.trx.id && traceable(r, clip)) return '<div id="trx"></div>'; ui.trx = null; } // the tracer editor takes the whole screen
  const nextBare = clip && clip.tr ? T.findIndex((x, n) => n > ui.sel && x.k === 'clip' && !x.replay && traceable(r, r.clips[x.i]) && !r.clips[x.i].tr) : -1;
  const groups = []; T.forEach((x, i) => { let g = groups[groups.length - 1]; if (!g || g.name !== x.group) groups.push(g = { name: x.group, items: [] }); g.items.push([x, i]); });
  // the tracer comes first for a golf shot: it is the one thing in the Studio that is made here rather than adjusted
  const tracerCard = traceable(r, clip) ? `<div class="card pad col"><h2>Shot Tracer</h2>
      ${clip.tr ? `
        ${k.tracer ? '' : '<p class="warn">Tracers are turned off for this video.</p><button class="btn" data-act="trace-on">Turn Tracers On</button>'}
        <div class="row"><button class="btn grow" data-act="trace-edit">Change the Tracer</button><button class="btn ghost danger" data-act="trace-del">Remove</button></div>
        ${nextBare >= 0 ? '<button class="btn" data-act="trace-next">Trace the Next Shot</button>' : ''}`
    : `<button class="btn primary" data-act="trace-edit">Add a Tracer</button>`}
      <button class="btn ghost" data-act="help" data-id="tracer">How to Trace a Shot</button></div>` : '';
  const e = ui.exp, nclips = T.filter((x) => x.k === 'clip').length;
  // The tools sit in four tabs under the picture, so the picture and the timeline stay in view whichever is open.
  const tab = STABS.some((x) => x[0] === ui.stab) ? ui.stab : 'build', all = !!window.RR_FOLDS_OPEN; // every tab is laid out at once for the tests
  const side = wide() && !all, unsorted = r.clips.filter((c) => c.un).length; // on a wide screen the tabs sit over the tools they change
  const tabsEl = `<div class="seg stabs" role="tablist">${STABS.map(([id, n]) => `<button role="tab" data-stab="${id}" aria-pressed="${tab === id}">${n}</button>`).join('')}</div>`;
  // on a computer, videos come in here: all at once, in the order they were filmed
  const up = !r.reel && (r.desk || desk()) ? `<div class="uprow row"><label class="btn${r.clips.length ? '' : ' primary'}">${svg(['M11 16V7.8l-3.6 3.6L6 10l6-6 6 6-1.4 1.4L13 7.8V16zm-6 4a2 2 0 0 1-2-2v-3h2v3h14v-3h2v3a2 2 0 0 1-2 2z'])} Upload Videos<input type="file" accept="video/*,audio/*" multiple data-import-studio></label><span class="muted grow">${ui.busy ? esc(ui.busy) : unsorted ? unsorted + (unsorted === 1 ? ' clip' : ' clips') + ' to sort. Pick each one and set its place on the Edit tab.' : r.clips.length ? '' : 'Pick every video from the round at once. They are added oldest first.'}</span></div>` : '';
  const panes = {
    build: () => `    <div class="card">
      <div class="prow"><span class="grow">Video Length</span><b>${time(total)}</b></div>
      <div class="prow"><span class="grow">Clips</span><b>${nclips}</b></div>
      ${(() => { const est = buildGuess(r, total); return est ? `<div class="prow"><span class="grow">Time to Build</span><b>${est}</b></div>` : ''; })()}</div>
    <div class="col">
      ${ui.job && ui.job.running ? `<p class="muted">${ui.job.rid === r.id ? 'Building your video.' : 'Another video is being built. This one can be built when it is done.'}</p>`
    : `<button class="btn primary big" data-act="export" ${nclips ? '' : 'disabled'}>Build the Video</button>${nclips ? '' : `<p class="muted">${r.desk || desk() ? 'Upload your videos first.' : 'Film or add a clip first.'}</p>`}`}
      ${e && e.error ? `<p class="warn">${esc(e.error)}</p>` : ''}
      ${e && e.url ? `<video class="result" id="result" controls playsinline src="${e.url}"></video>
        <p class="muted">${e.w} × ${e.h} · ${time(e.seconds)} · ${mb(e.size)} · ${e.kept && e.at ? 'built ' + new Date(e.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '. Changes made since then are not in it until you build again.' : 'built in ' + Math.round(e.took) + ' seconds. ' + esc(e.note)}</p>
        ${e.file && navigator.canShare && navigator.canShare({ files: [e.file] }) ? '<button class="btn primary" data-act="share">Save to This Phone</button>' : ''}
        <a class="btn" href="${e.url}" download="${e.name}">Download the File</a>
        ${e.mp4 ? '' : '<p class="muted">This browser made a WebM file. Safari on iPhone makes MP4.</p>'}` : ''}</div>`,
    edit: () => { // one group at a time, so nothing sits a long scroll away
      const parts = [['clip', r.reel ? 'Clip' : clip && clip.au ? 'Voice' : 'Clip', `${clip ? `<div class="card pad col"><h2>${clip.au ? 'Trim this voice recording' : 'Trim this clip'}</h2><p class="muted">Keeping ${time(clip.b - clip.a)} of ${time(clip.dur)}</p>
      <label class="col" style="gap:0">Start <input type="range" min="0" max="${clip.dur}" step="0.1" value="${clip.a}" data-trim="a"></label>
      <label class="col" style="gap:0">End <input type="range" min="0" max="${clip.dur}" step="0.1" value="${clip.b}" data-trim="b"></label>
      ${clip && !clip.x && !clip.au && clip.dur > 6 ? `<button class="btn" data-act="trim-hit" ${ui.trimming ? 'disabled' : ''}>${ui.trimming ? 'Listening for the Hit' : 'Trim Around the Hit'}</button>` : ''}
      ${clip && !clip.x && sharedStrokes(at(r, clip.h)) ? `<div class="row between"><span>Counts as</span><span class="row"><button class="stepper" data-act="cstroke" data-d="-1" aria-label="One stroke back" ${it.shot < 2 ? 'disabled' : ''}>−</button><b style="white-space:nowrap">Stroke ${it.shot}</b><button class="stepper" data-act="cstroke" data-d="1" aria-label="One stroke on">+</button></span></div>` : ''}
      ${clip && !r.reel ? `<label class="col" style="gap:6px"><span>${clip.un ? 'Where does this clip go?' : 'Place in the video'}</span><select data-place aria-label="Place in the video">${clip.un ? '<option value="" selected disabled>Not sorted yet</option>' : ''}${[['intro', 'Round Intro'], ...r.players.map((p) => ['p:' + p.id, 'Player Intro: ' + esc(firstName(p))]), ...Array.from({ length: r.holes }, (_, h) => ['h:' + h, 'Hole ' + holeNo(r, h)]), ['end', 'Closing Video']].filter(([v]) => !clip.au || v === 'intro' || v === 'end').map(([v, n]) => `<option value="${v}" ${!clip.un && placeOf(r, clip) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
      ${clip && !clip.au && !r.reel && !clip.pid && !clip.end && clip.h >= 0 ? `<span>Who hit this shot</span>${whoPicker(r, clip.x ? 'extra' : clip.who, 'clipwho')}` : ''}
      ${clip && r.clips.some((c) => c.un && c !== clip) ? '<button class="btn" data-act="next-un">Next Unsorted Clip</button>' : ''}
      <button class="btn ghost danger" data-act="del-clip" data-id="${clip.id}">${r.reel ? 'Delete and Film Again' : 'Delete This Clip'}</button></div>` : ''}
    ${r.reel ? `<details class="card pad" data-fold="rtag" ${ui.folds.rtag ? 'open' : ''}><summary><b>Label</b></summary><div class="col" style="margin-top:10px">${reelFields(r.tag, false)}</div></details>` : ''}`],
        ['score', 'Score', `${setCard(r, clip)}
    ${it && it.k === 'info' && it.kind === 'stakes' ? `<div class="card pad col"><h2>Match Stakes</h2><input type="text" data-rx="stakes" maxlength="40" value="${esc(r.stakes || '')}" placeholder="Loser Buys Lunch" aria-label="What is at stake"></div>` : ''}
    ${k.contest && contestHole(r) >= 0 && it && it.h === contestHole(r) ? `<div class="card pad col"><h2>${(CONTESTS.find((c) => c[0] === r.contest.type) || CONTESTS[0])[1]}</h2>
      ${r.players.map((p, i) => `<label class="row between"><span>${esc(pName(p, i))}</span><input type="number" inputmode="decimal" min="0" max="999" step="0.1" style="width:110px" data-cv="${p.id}" value="${(r.contest.v || {})[p.id] || ''}" placeholder="${r.contest.type === 'ld' ? ((contestRows(r).find((x) => x.p === p) || {}).n || 'Yards') : 'Feet'}" aria-label="${esc(pName(p, i))}, ${r.contest.type === 'ld' ? 'yards' : 'feet'}"></label>`).join('')}</div>` : ''}
    ${k.flyover && it && it.k === 'hole' ? `<div class="card pad col"><h2>Hole Note</h2><input type="text" data-hnote="${it.h}" maxlength="44" value="${esc((r.hnotes || {})[it.h] || '')}" placeholder="Water Left, Bunker Short" aria-label="Note for hole ${holeNo(r, it.h)}"></div>` : ''}
    ${it && it.h != null && r.scores[it.h] ? `<div class="col"><h2>Scores for hole ${holeNo(r, it.h)}</h2>${scoreEntry(r, it.h)}</div>` : ''}`],
        ['details', 'Details', `${clip ? `<div class="card pad col"><h2>${clip.x ? 'Clip notes' : 'Shot details'}</h2>
      ${clip.x ? '' : `<div class="row" style="align-items:flex-end"><label class="grow col" style="gap:4px">Yards to the pin<input type="number" inputmode="numeric" min="1" max="700" data-cdyd value="${clip.yd || ''}" placeholder="Yards" aria-label="Yards to the pin"></label></div>
      <label class="col" style="gap:4px">Club<select data-cdclub aria-label="Club"><option value="">Not noted</option>${CLUBS.map(([id, n]) => `<option value="${id}" ${clip.club === id ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${k.shotInfo === false ? '<p class="muted">Switched off in this layout.</p>' : ''}`}
      <div class="card"><button class="toggle" data-act="cd-star" aria-pressed="${!!clip.star}"><span>Highlight</span><span class="track"><i></i></span></button>
        <button class="toggle" data-act="cd-steady" aria-pressed="${!!clip.steady}"><span>Steady This Clip</span><span class="track"><i></i></span></button></div>
      <label class="col" style="gap:4px">Note to yourself<input type="text" data-cdnote maxlength="80" value="${esc(clip.note || '')}" placeholder="Not shown on the video" aria-label="Note for this clip"></label></div>` : ''}`],
        ['round', 'Round', `${drop('more', `Round and Clips<br><span class="muted">${r.clips.length} ${r.clips.length === 1 ? 'clip' : 'clips'} on this phone${r.backed ? ' \u00b7 backed up ' + new Date(r.backed).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}</span>`, `${r.reel ? '' : '<button class="btn" data-act="roster" data-from="studio">Edit Players</button>'}
      ${(() => { const t = ui.tight && ui.tight.rid === r.id ? ui.tight : null; return r.clips.some((c) => !c.x && !c.au && c.dur > 6) ? `<button class="btn" data-act="tight-all" ${t && t.busy ? 'disabled' : ''}>${t && t.busy ? `Listening for the Hit \u00b7 ${Math.min(t.of, t.n + 1)} of ${t.of}` : 'Tighten Every Clip'}</button>${t && t.was ? '<button class="btn ghost" data-act="tight-undo">Undo the Trims</button>' : ''}` : ''; })()}
      ${r.clips.length ? `<div class="card"><button class="toggle" data-act="steady-all" aria-pressed="${r.clips.every((c) => c.steady)}"><span>Steady Every Clip</span><span class="track"><i></i></span></button></div>` : ''}
    ${pro() && !r.reel && k.theme === 'Black' && k.accent === 'White' && k.meet && k.holeCards && !sameLook(latestPro(r), r.look) ? '<button class="btn" data-act="pro-latest">Use the Latest Pro Layout</button>' : ''}
    ${r.clips.length ? `<button class="btn" data-act="backup" ${ui.backing ? 'disabled' : ''}>${ui.backing ? 'Getting the Clips Ready' : 'Back Up Clips'}</button>` : ''}`, true)}`]].filter((x) => x[2].trim());
      if (all) return parts.map((x) => x[2]).join('\n');
      const on = (parts.find((x) => x[0] === ui.etab) || parts[0] || [])[0];
      return `${parts.length > 1 ? `<div class="seg etabs" role="tablist">${parts.map(([id, n]) => `<button role="tab" data-etab="${id}" aria-pressed="${on === id}">${n}</button>`).join('')}</div>` : ''}${(parts.find((x) => x[0] === on) || ['', '', ''])[2]}`;
    },
    tracer: () => tracerCard || `<p class="note">${T.some((x) => x.k === 'clip' && traceable(r, r.clips[x.i])) ? 'A tracer goes on a shot played on a hole. Tap a shot in the timeline to trace it.' : 'A tracer goes on a shot played on a hole. Film one and it can be traced here.'}</p>`,
    sound: () => `    ${(() => { if (!it || it.replay || (clip && clip.au)) return ''; const vo = (r.vo || {})[partKey(it)], rec = ui.vo && ui.vo.rid === r.id && ui.vo.key === partKey(it); if (!vo && !cam.cameraSupported()) return '';
      return `<div class="card pad col"><h2>Voiceover</h2>${vo && !rec ? '<audio id="vo" controls preload="metadata" style="width:100%"></audio>' : ''}
      <div class="row"><button class="btn grow${rec ? ' primary' : ''}" id="vobtn" data-act="vo-rec" ${ui.vo && !rec ? 'disabled' : ''}>${rec ? 'Stop \u00b7 ' + time(cam.elapsed()) : vo ? 'Record Again' : 'Record a Voiceover'}</button>${vo && !rec ? '<button class="btn ghost danger" data-act="vo-del">Remove</button>' : ''}</div></div>`; })()}
    ${musicOf(k).on && it ? `<div class="col"><h2>Music on This Part</h2><div class="seg">${LEVELS.map(([v, n]) => `<button data-mlev="${v}" aria-pressed="${((r.mlev || {})[partKey(it)] ?? 1) === v}">${n}</button>`).join('')}</div></div>` : ''}
    ${drop('mus', `Music and Sound<br><span class="muted">${musicOf(k).on ? 'On \u00b7 ' + esc(musicOf(k).track === 'own' ? 'your own file' : (TRACKS.find((t) => t.id === musicOf(k).track) || {}).name || '') : 'Off'}</span>`, musicPanel(r, k).replace(/<p class="muted">[^<]*<\/p>/g, ''), ui.musOpen || !!window.RR_FOLDS_OPEN)}
    <details class="drop" data-fold="caps" ${(ui.folds.caps ?? !!window.RR_FOLDS_OPEN) ? 'open' : ''}><summary><span class="grow">Captions<br><span class="muted">${k.captions ? (ui.cap ? esc(ui.cap.label) : 'On') : 'Off'}</span></span></summary><div class="col">
      <div class="card"><button class="toggle" data-act="cap-on" aria-pressed="${!!k.captions}"><span>Show captions on the video</span><span class="track"><i></i></span></button></div>
      ${k.captions ? `<div class="col"><h2>Caption Text</h2><div class="seg"><button data-capcolor="white" aria-pressed="${k.capColor !== 'black'}">White</button><button data-capcolor="black" aria-pressed="${k.capColor === 'black'}">Black</button></div></div>
      <div class="col"><h2>Caption Style</h2><div class="seg"><button data-capcard="1" aria-pressed="${k.capCard !== false}">On a Card</button><button data-capcard="0" aria-pressed="${k.capCard === false}">Text Only</button></div></div>` : ''}
      ${k.captions ? (ui.cap ? `<p class="note" id="capmsg">${esc(ui.cap.label)}</p>` : `${(() => { const done = r.clips.filter((c) => c.cap).length, all = r.clips.length; return `<button class="btn ${done < all ? 'primary' : ''}" data-act="cap-write" ${all ? '' : 'disabled'}>${done && done >= all ? 'Write Them Again' : done ? 'Write Captions for the Other ' + (all - done) : 'Write Captions'}</button>
        <p class="muted">${done ? done + ' of ' + all + (all === 1 ? ' clip' : ' clips') + ' written.' : 'The first time downloads about 45 MB. Use Wi-Fi.'}</p>`; })()}`) : ''}
      ${k.captions && clip && !ui.cap ? `<label class="col" style="gap:4px">Captions for this clip<textarea data-cap rows="${Math.max(2, Math.min(6, (clip.cap || []).length + 1))}" placeholder="${clip.cap ? 'No words were heard in this clip. Type some here if you like.' : 'Not written yet. Tap the button above, or type here.'}">${esc((clip.cap || []).map((x) => x.t).join('\n'))}</textarea></label>` : ''}</div></details>`,
    share: () => `${(() => {
      if (r.reel || (ui.job && ui.job.running)) return '';
      const hl = highlightReel(r, k), hn = hl.filter((x) => x.k === 'clip').length, sc = shortCut(r, k), sn = sc.filter((x) => x.k === 'clip').length, shots = (n) => n + (n === 1 ? ' Shot' : ' Shots');
      const row = (id, act, name, what, list, n) => `<div class="prow" data-more="${id}"><span class="grow"><b>${name}</b><br><span class="muted">${what} \u00b7 ${shots(n)} \u00b7 ${time(list.reduce((a, x) => a + x.len, 0))}</span></span><button class="btn" data-act="${act}" aria-label="Build ${name}">Build</button></div>`;
      const rows = (hn && hn < T.filter((x) => x.k === 'clip' && !x.x).length ? row('hl', 'export-hl', 'Highlights', 'Your Best Shots', hl, hn) : '') + (sn ? row('short', 'export-short', 'Short', 'Upright, Under a Minute', sc, sn) : '');
      return rows ? `<div class="col"><h2>More Videos</h2><div class="card">${rows}</div></div>` : '';
    })()}
    ${r.reel ? '' : (() => { const y = youtubeKit(r, k), box = (id, name, text, rows) => `<div class="col" style="gap:6px"><div class="row between"><h2>${name}</h2><button class="btn ghost" style="min-height:36px" data-act="yt-copy" data-id="${id}">${ui.copied === id ? 'Copied' : 'Copy'}</button></div><textarea readonly rows="${rows}" id="yt-${id}" aria-label="${name} for YouTube">${esc(text)}</textarea></div>`;
      return drop('yt', 'YouTube<br><span class="muted">Title, description and chapters, written for you</span>', `${box('title', 'Title', y.title, 2)}${box('description', 'Description', y.description, Math.min(18, y.description.split('\n').length + 4))}${box('tags', 'Tags', y.tags, 3)}${shortCut(r, k).length ? box('short', 'Title for the Short', y.short, 2) : ''}
        <a class="btn" href="https://www.youtube.com/upload" target="_blank" rel="noopener">Open YouTube Upload</a>`, !!window.RR_FOLDS_OPEN); })()}
    ${r.reel ? '' : `<details class="drop" data-fold="thumb" ${(ui.folds.thumb ?? (!!ui.thumb || !!window.RR_FOLDS_OPEN)) ? 'open' : ''}><summary><span class="grow">Thumbnail</span></summary><div class="col">
      <input type="text" data-thumb maxlength="40" value="${esc(thumbTitle(r))}" placeholder="Big words for the picture" aria-label="Thumbnail words">
      <button class="btn" data-act="thumb">Make a Thumbnail from This Frame</button>
      ${ui.thumb ? `<img class="result" id="thumb" src="${ui.thumb.url}" alt="Your thumbnail">${ui.thumb.file && navigator.canShare && navigator.canShare({ files: [ui.thumb.file] }) ? '<button class="btn primary" data-act="thumb-save">Save to This Phone</button>' : `<a class="btn primary" href="${ui.thumb.url}" download="${ui.thumb.name}">Download</a>`}` : ''}</div></details>`}`,
  };
  return `<div class="bar"><button class="btn icon" data-go="${ui.back === 'studios' ? 'studios' : r.reel ? 'home' : r.done ? 'final' : 'film'}" aria-label="Back">${svg(BACK)}</button><span class="step">Studio · ${time(total)}</span><span style="width:48px"></span></div>
  ${r.reel ? '<h1>Your Reel</h1>' : ''}${message()}
  <div class="studio"><div class="pv col"><div class="vtop col">${frame(k, clip ? `<video id="clipv" playsinline controls preload="metadata"${whole(clip, k) ? ' style="object-fit:contain"' : ''}></video>` : '')}${clip && clip.zk ? '<p class="muted">Your zoom shows in the finished video.</p>' : it && it.k === 'clip' && it.z > 1.01 ? `<p class="muted">Filmed at ${it.z.toFixed(1)}× zoom. It shows in the finished video.</p>` : ''}</div>
    <div class="card"><div class="tl" role="list">${groups.map((g) => `<div class="grp"><span>${g.name}</span><div class="its">${g.items.map(([x, i]) => `<button class="${x.k === 'clip' ? ((r.clips[x.i] || {}).tr ? 'tr' : '') : 'cd'}${!x.replay && (r.vo || {})[partKey(x)] ? ' vo' : ''}${x.k === 'clip' && !x.replay && (r.clips[x.i] || {}).un ? ' un' : ''}" ${x.k === 'clip' && !x.replay && (r.clips[x.i] || {}).un ? 'title="Not sorted yet"' : x.k === 'clip' && (r.clips[x.i] || {}).tr ? 'title="Has a tracer"' : !x.replay && (r.vo || {})[partKey(x)] ? 'title="Has a voiceover"' : ''} style="min-width:${Math.max(44, Math.round(x.len * 9))}px" data-sel="${i}" aria-pressed="${i === ui.sel}">${x.star ? '★ ' : ''}${x.k === 'clip' ? (x.x || x.replay ? x.label : x.who && r.players.length > 1 ? esc(whoName(r, x.who).split(' ')[0].slice(0, 8)) + ' ' + x.shot : 'Shot ' + x.shot) : x.label}</button>`).join('')}</div></div>`).join('') || '<p class="muted">Nothing filmed yet.</p>'}</div></div>
    ${up}${side ? '' : tabsEl}</div>
  <div class="insp col">
    ${side ? tabsEl : ''}
    ${(all ? STABS.map((x) => x[0]) : [tab]).map((id) => panes[id]()).join('')}
  </div></div>`;
}

/* ---------- drawing the canvases ---------- */
let raf = 0;
const SAMPLE_TRACE = { a: [0.53, 0.9], m: [0.505, 0.17], b: [0.478, 0.452], t0: 0, dur: 5, ap: 92, yd: 148 }; // the line shown on the layout preview
/** True when a clip filmed the other way round is shown whole inside the frame, instead of filling it. */
const whole = (c, k) => k.fit === 'fit' && !!c.w && !!c.vh && (c.w >= c.vh) !== (k.shape !== 'tall');
/** Things the extra cards read that are worked out from outside the round: the user's own bag and the record against this opponent. */
function prepExtras(r) {
  if (!r || r.reel) return r;
  const clubs = profile().clubs || {}; if (r.me && Object.keys(clubs).length) r.bag = { ...clubs };
  const rec = recordOf(r, S.rounds); if (rec) r.rec = rec; else delete r.rec;
  return r;
}
/** A finished made-up round for previewing an extra card: the real round's players and anything already typed, with examples where nothing is. */
function extraSample(r, kind) {
  const s = sampleFor(prepExtras(r), true); s.done = true; s.me = s.me || s.players[0].id;
  if (!(s.stakes || '').trim()) s.stakes = 'Loser Buys Lunch';
  if (!s.bag || Object.values(s.bag).filter((v) => +v > 0).length < 3) s.bag = Object.fromEntries(CLUBS.filter((c) => c[3]).map((c) => [c[0], c[3]]));
  if (kind === 'contest') { const type = (r.contest || {}).type || 'ctp', base = type === 'ld' ? [268, 251, 244, 239] : [6, 14, 22, 31]; s.contest = { h: 2, type, v: Object.fromEntries(s.players.map((p, i) => [p.id, base[i % 4]])) }; }
  if (kind === 'h2h' && !(s.rec && s.rec[0] + s.rec[1] + s.rec[2])) s.rec = [3, 2, 0];
  if (kind === 'lower') { const p0 = s.players[0]; if (!p0.nick) p0.nick = 'The California King'; }
  s.clips = [{ h: 0, who: s.players[0].id, yd: 262 }];
  return s;
}
function sampleFor(r, all) { // look previews tell one made-up round: half played for Play and Hole End, all of it for Final and Winner
  const s = named(JSON.parse(JSON.stringify(r))); s.scores = {}; s.yards = {};
  const n = all ? s.holes : Math.max(1, Math.floor(s.holes / 2));
  const OFF = [[0, -1, 0, 1, 0, 0, -1, 0, 1], [1, 0, 0, 1, -1, 2, 0, 0, 1], [0, 1, 1, 0, 2, -1, 1, 0, 0], [1, 0, -1, 2, 0, 1, 0, 1, 0]], YD = { 3: [164, 152, 187, 141], 4: [385, 402, 356, 421], 5: [512, 538, 495, 547] };
  for (let h = 0; h < s.holes; h++) {
    s.yards[h] = (YD[s.pars[h]] || YD[4])[h % 4];
    if (h < n) { s.scores[h] = {}; units(at(s, h)).forEach((u, i) => { s.scores[h][u.id] = Math.max(1, s.pars[h] + OFF[i % 4][(h + (i > 3 ? 3 : 0)) % 9]); }); }
  }
  s.started = true; s.hole = Math.min(n, s.holes - 1); s.sampleLast = n - 1; return s;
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
  setCardLogo(logoOf(lookOf(round() || {}) || {}));
  const cv = document.getElementById('cv'), v = view(), r = subject();
  if (cv && v === 'reel' && S.rdraft) { // the Reel's setup page shows its label on a sample picture
    const x = cv.getContext('2d'), kk = { ...lastLook(), shape: S.rdraft.shape, corner: 'tr' };
    drawScene(x, cv.width, cv.height); drawTrace(x, cv.width, cv.height, SAMPLE_TRACE, Infinity, traceMap(cv.width, cv.height, cv.width, cv.height, false), kk); drawBoard(x, cv.width, cv.height, reelModel({ tag: S.rdraft }), kk, {});
    return;
  }
  if (!cv || !r) return;
  cancelAnimationFrame(raf);
  const k = lookOf(r), W = cv.width, H = cv.height, ctx = cv.getContext('2d'), ph = photosOf(r);
  ctx.clearRect(0, 0, W, H);
  const backdrop = (rr, kk) => drawPlain(ctx, W, H, kk); // behind the closing scorecard
  if (v === 'look' || v === 'layout') {
    const s = sampleFor(r, ui.preview === 'final' || ui.preview === 'winner'), pic = bgFor(r, k, 2), scene = () => (ui.preview === 'recap' && pic ? drawCover(ctx, pic, W, H) : drawScene(ctx, W, H));
    if (!['final', 'winner', 'recap', 'stats'].includes(ui.preview)) { s.pars[s.hole] = 3; s.yards[s.hole] = 148; } // the hole in the sample picture: a par three over water
    if (ui.preview === 'meet' && !k.meet) ui.preview = 'play';
    if (ui.preview.startsWith('x-') && !k[ui.preview.slice(2)]) ui.preview = 'play'; if (ui.preview === 'lower' && !k.lower) ui.preview = 'play'; if (ui.preview === 'count' && !k.counter) ui.preview = 'play';
    if (ui.preview === 'intro') { if (k.introBg === 'clip') { drawScene(ctx, W, H); drawCard(ctx, W, H, introModel(s, k), k, ph, 1); } else drawCard(ctx, W, H, introModel(s, k), k, ph); }
    else if (ui.preview === 'meet') { const p0 = s.players[0]; if (!p0.known && !p0.fun && !p0.nick && !p0.from) { if (!(r.players[0].name || '').trim()) p0.name = 'John Doe'; Object.assign(p0, { nick: 'The California King', from: 'San Diego, California', known: 'Long drives, short putts', fun: 'Allergic to fairways' }); if (p0.hcpx == null && !p0.hcp) p0.hcpx = 10.5; } drawScene(ctx, W, H); drawMeet(ctx, W, H, meetModel(s, p0.id), k, ph); }
    else if (ui.preview === 'hole') { if (k.flyover && !(s.hnotes || {})[s.hole]) s.hnotes = { ...(s.hnotes || {}), [s.hole]: 'Water Left, Bunker Short' }; drawHoleCard(ctx, W, H, holeCardModel(s, s.hole), k, 1, 0, k.flyover ? flyPic(r, s.hole) : null); }
    else if (ui.preview.startsWith('x-')) { const kind = ui.preview.slice(2), f = extraSample(r, kind); drawInfo(ctx, W, H, infoModel(f, { ...k, [kind]: true }, kind), k, ph, 9, 0, logoOf(k)); }
    else if (ui.preview === 'lower') { scene(); drawBoard(ctx, W, H, boardModel(s, s.hole, k, 1, s.players[0].id), k, ph); drawLower(ctx, W, H, lowerModel(extraSample(r, 'lower'), s.players[0].id), k); }
    else if (ui.preview === 'count') { scene(); drawBoard(ctx, W, H, boardModel(s, s.hole, k, 1, s.players[0].id), k, ph); drawCount(ctx, W, H, { label: (COUNTERS.find((c) => c[0] === k.counter) || ['', ''])[1].toUpperCase(), val: k.counter === 'pars' ? '3 OF 4' : k.counter === 'putts' ? '7' : '1', color: sides(s)[0].color }, k); }
    else if (ui.preview === 'stats') drawStats(ctx, W, H, statsModel(sampleFor(r, true)), k);
    else if (ui.preview === 'status') { scene(); drawBoard(ctx, W, H, boardModel(s, s.hole, k, 1, s.players[0].id), k, ph); drawStatus(ctx, W, H, { text: holeCardModel(s, s.hole).status || 'ALL SQUARE', label: 'THRU ' + s.hole }, k); }
    else if (ui.preview === 'pop') { scene(); drawBoard(ctx, W, H, boardModel(s, s.hole, k, 2, s.players[0].id), k, ph); drawPop(ctx, W, H, { word: 'BIRDIE', name: s.players[0].name, color: sides(s)[0].color }, k); }
    else if (ui.preview === 'winner') { s.done = true; if (k.finalBg === 'clip') { drawScene(ctx, W, H); drawCard(ctx, W, H, finalModel(s), k, ph, 1); } else drawCard(ctx, W, H, finalModel(s), k, ph); }
    else if (ui.preview === 'final') { s.done = true; if (k.finalBg === 'clip') drawScene(ctx, W, H); else drawPlain(ctx, W, H, k); drawFull(ctx, W, H, finalCardModel(s), k, ph, 1, null); }
    else if (ui.preview === 'recap') { if (animate) animateFull(ctx, W, H, s, k, s.sampleLast, scene); else { scene(); drawFull(ctx, W, H, fullModel(s, s.sampleLast), k, ph, 1, null); } }
    else { scene(); if (k.tracer) drawTrace(ctx, W, H, SAMPLE_TRACE, Infinity, traceMap(W, H, W, H, false), k); drawBoard(ctx, W, H, boardModel(s, s.hole, k, 1, (s.players[1] || s.players[0]).id, { yd: 148, club: '8i' }), k, ph); }
    if (ui.preview === 'replay') drawReplayTag(ctx, W, H, k);
    if (ui.preview === 'caption') drawCaption(ctx, W, H, 'right at the flag', k);
    if (['play', 'pop', 'status', 'replay', 'caption', 'lower', 'count'].includes(ui.preview)) drawMark(ctx, W, H, k, logoOf(k));
  } else if (v === 'film') {
    if (r.stage === 'intro' && ui.pintro && !ui.outro) drawMeet(ctx, W, H, meetModel(r, pintroWho(r)), k, ph); // the player's card, as it will sit on their clip
    else if (r.stage === 'play' && r.extra && (ui.xto || '').startsWith('p:')) drawMeet(ctx, W, H, meetModel(r, ui.xto.slice(2)), k, ph); // a missed player intro, with their card on the picture
    else if (ui.side || ui.outro || r.cam || (r.stage === 'play' && r.extra)) { /* plain camera, nothing drawn over it. A camera for someone else's round has no scoreboard of its own. */ }
    else if (r.stage === 'intro') drawCard(ctx, W, H, introModel(r, k), k, ph);
    else if (r.stage === 'recap') { if (animate) animateFull(ctx, W, H, r, k, r.hole); else drawFull(ctx, W, H, fullModel(r, r.hole), k, ph, 1, null); }
    else drawBoard(ctx, W, H, boardModel(r, r.hole, k, nextShot(r, r.hole, who(r)), who(r), r.next), k, ph);
  } else if (v === 'final') { backdrop(r, k); drawFull(ctx, W, H, finalCardModel(r), k, ph, 1, null); }
  else if (v === 'studio') {
    if (ui.trx) return; // the tracer editor paints its own picture
    const it = timeline(r, k)[ui.sel];
    if (!it) drawScene(ctx, W, H);
    else if (it.k === 'intro') drawCard(ctx, W, H, introModel(r, k), k, ph);
    else if (it.k === 'hole') drawHoleCard(ctx, W, H, holeCardModel(r, it.h), k, 1, 0, it.fly ? flyPic(r, it.h) : null);
    else if (it.k === 'info') drawInfo(ctx, W, H, infoModel(r, k, it.kind), k, ph, 9, 0, logoOf(k));
    else if (it.k === 'stats') drawStats(ctx, W, H, statsModel(r), k);
    else if (it.k === 'meet') { drawMeetBack(ctx, W, H, k, formatName(r).toUpperCase()); drawMeet(ctx, W, H, meetModel(r, it.pid), k, ph); }
    else if (it.k === 'winner') drawCard(ctx, W, H, finalModel(r), k, ph);
    else if (it.k === 'final') { backdrop(r, k); drawFull(ctx, W, H, finalCardModel(r), k, ph, 1, null); }
    else if (it.k === 'recap') { const pic = bgFor(r, k, it.h); if (pic) drawCover(ctx, pic, W, H); else drawScene(ctx, W, H); drawFull(ctx, W, H, fullModel(r, it.h), k, ph, 1, null); }
    else if (it.card === 'intro') { const vid = document.getElementById('clipv'), ts = vid && !vid.paused ? clipTime(vid) - it.a : 0; if (it.au) drawCard(ctx, W, H, introModel(r, k), k, ph); else if (ts < INTRO_SECONDS) drawCard(ctx, W, H, introModel(r, k), k, ph, 1); }
    else if (it.card === 'final') { if (it.au) backdrop(r, k); drawFull(ctx, W, H, finalCardModel(r), k, ph, 1, null); }
    else if (!it.x) {
      const c = r.clips[it.i], vid = document.getElementById('clipv');
      if (c && c.tr && k.tracer) { // before the hit the whole line shows, so it can be seen at a glance
        const at = vid ? clipTime(vid) : 0, mid = vid && (!vid.paused || at > c.tr.t0); // once the hit has gone by, the picture is as the video has it: the line fades after landing and stays gone at the end
        drawTrace(ctx, W, H, c.tr, mid ? at : Infinity, traceMap(c.w, c.vh, W, H, whole(c, k)), k, undefined, at);
      }
      // Set Score: once the moment has gone by, the board counts the hole and the result tag sits against it
      const ts = vid && c ? clipTime(vid) - it.a : 0, hit = it.set && ts >= it.set.at, bm = boardModel(r, it.h, k, it.shot, it.who, it, hit ? it.set.ids : it.settled);
      drawBoard(ctx, W, H, bm, k, ph);
      if (hit && it.set.tag && ts < it.set.at + SET_SECONDS) drawSetTag(ctx, W, H, boardRect(W, H, bm, k), it.set.tag, k, vid.paused ? 1 : ts - it.set.at, vid.paused ? 0 : SET_SECONDS);
    }
    if (it && it.k === 'clip' && !it.au && !it.card) drawMark(ctx, W, H, k, logoOf(k));
    if (it && it.replay) drawReplayTag(ctx, W, H, k);
    if (it && it.status) { const vid = document.getElementById('clipv'), ts = vid ? clipTime(vid) - it.a : 0, n = Math.min(STATUS_SECONDS, it.len - 0.3); if (!vid || vid.paused) drawStatus(ctx, W, H, it.status, k); else if (ts >= 0.3 && ts < 0.3 + n) drawStatus(ctx, W, H, it.status, k, ts - 0.3, n); }
    if (it && it.lower) { const vid = document.getElementById('clipv'), at = it.status ? 0.3 + Math.min(STATUS_SECONDS, it.len - 0.3) : 0.4, ts = vid ? clipTime(vid) - it.a : 0, n = Math.min(LOWER_SECONDS, it.len - at); if (!vid || vid.paused) { if (!it.status) drawLower(ctx, W, H, it.lower, k); } else if (n >= 1.2 && ts >= at && ts < at + n) drawLower(ctx, W, H, it.lower, k, ts - at, n); }
    if (it && it.count && !it.replay) { const vid = document.getElementById('clipv'), ts = vid ? clipTime(vid) - it.a : 0, n = Math.min(COUNT_SECONDS, it.len - 0.4); if (!vid || vid.paused) drawCount(ctx, W, H, it.count, k); else if (ts >= 0.4 && ts < 0.4 + n) drawCount(ctx, W, H, it.count, k, ts - 0.4, n); }
    if (it && it.pop && !it.pop.off) { const vid = document.getElementById('clipv'), ts = vid && !vid.paused ? clipTime(vid) - it.a : -1; if (ts >= it.len - POP_SECONDS) drawPop(ctx, W, H, it.pop, k, ts - (it.len - POP_SECONDS), POP_SECONDS); }
    if (it && it.meet && it.meet.length) { // players introduced over the filmed intro: the card for this moment, or the first one while the clip is still
      const vid = document.getElementById('clipv'), on = vid && !vid.paused, ts = vid ? clipTime(vid) - it.a : 0, e = it.meet.find((x) => ts >= x.at && ts < x.at + (x.dur || MEET_SECONDS));
      if (on && e) drawMeet(ctx, W, H, meetModel(r, e.pid), k, ph, ts - e.at, e.dur || MEET_SECONDS); else if (!on && !it.card) drawMeet(ctx, W, H, meetModel(r, (e || it.meet[0]).pid), k, ph);
    }
    if (it && it.k === 'clip' && k.captions) { // the words being said at this moment of the clip
      const c = r.clips[it.i], vid = document.getElementById('clipv');
      const carded = it.card === 'final' || (it.card === 'intro' && (it.au || !vid || vid.paused || clipTime(vid) - it.a < INTRO_SECONDS)); /* no captions over the opening card or the final scorecard */ if (!carded && c && c.cap && c.cap.length) drawCaption(ctx, W, H, captionAt(c, vid ? clipTime(vid) : c.a), k, it.x ? null : boardRect(W, H, boardModel(r, it.h, k, it.shot, it.who, it), k), it.card === 'intro' ? 0.7 : 0, !!(it.status && (!vid || vid.paused || clipTime(vid) - it.a < 0.3 + STATUS_SECONDS)));
    }
  }
}

/** The small pictures on the Layouts tab: each saved layout's scoreboard over the sample hole. */
function paintMinis() {
  document.querySelectorAll('canvas[data-mini]').forEach((cv) => {
    const t = S.templates.find((x) => x.id === cv.dataset.mini); if (!t) return;
    const k = fullLook(t.look), s = sampleFor(Object.assign(newRound({}), { look: k, photos: {} })), ctx = cv.getContext('2d');
    drawScene(ctx, cv.width, cv.height); drawBoard(ctx, cv.width, cv.height, boardModel(s, s.hole, k, 2, s.players[1].id), k, {});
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
function drawCam() {
  const cv = document.getElementById('camcv');
  if (!cv || !cam.cameraOpen() || !liveVideo.videoWidth) return;
  const ctx = cv.getContext('2d'), z = ui.hwZoom ? 1 : ui.zoom || 1;
  ctx.save();
  if (z > 1.01) { ctx.translate(cv.width / 2, cv.height / 2); ctx.scale(z, z); ctx.translate(-cv.width / 2, -cv.height / 2); } // zoom by cropping to the middle
  drawCover(ctx, { width: liveVideo.videoWidth, height: liveVideo.videoHeight, el: liveVideo }, cv.width, cv.height);
  ctx.restore();
}
function paintCamera() { camLoop = requestAnimationFrame(paintCamera); drawCam(); }
let clipUrl = '', clipFor = '', tick = 0;

function render() {
  if (view() === 'join' && where() !== 'join') { keepInvite(where()); if (!needLogin()) return go('join'); } // an invite link: kept through sign in, then shown
  if (needLogin() && view() !== 'login' && view() !== 'legal') return go('login');
  if (S.account && view() === 'login' && !ui.recover) return go('home');
  if (!needLogin() && needAgree() && !['agree', 'legal', 'login'].includes(view())) return go('agree');
  if (view() === 'agree' && !needAgree()) return go('home');
  if (view() !== 'join') stopScan();
  const v = view(), screens = { join: joinScreen, welcome, roster, login, legal, agree, home, new: newScreen, reel: reelScreen, layouts, studios, settings, players, look: lookScreen, layout: lookScreen, film, final: finalScreen, studio };
  if (v !== 'film') { stopCount(); if (cam.cameraOpen() && !cam.recording()) { cam.closeCamera(); stayAwake(false); } }
  const y = window.scrollY, html = (screens[v] || home)();
  if (view() !== v) return; // the screen sent us somewhere else
  const ov = document.getElementById('clipv'); if (ov && clipFor && ov.readyState) ui.vt = { id: clipFor, t: ov.currentTime }; // a redraw keeps the clip where it was
  keptVideo = ov && ov.dataset.clip && ov.readyState ? ov : null; // and the loaded video itself, so a tap in the Studio does not load the clip again
  if (v !== 'studio') ui.trx = null;
  if (ui.trx && ui.trx.kill) { ui.trx.kill(); ui.trx.kill = null; }
  app.className = v === 'studio' ? (ui.trx ? 'trace' : 'wide') : v === 'film' ? 'film' : screens[v] === lookScreen ? 'lookwide' : screens[v] === lookScreen || ['players', 'film', 'final', 'login', 'agree', 'legal', 'settings', 'new', 'reel', 'welcome', 'join'].includes(v) ? '' : 'tabbed';
  app.innerHTML = html + photoSheet() + cropper() + camSheet() + asker() + noter() + misser() + building() + tour() + tipsSheet();
  tidyTitles(app);
  paintCrop();
  if (v === 'film') {
    if (cam.cameraOpen() && liveVideo.paused) liveVideo.play().catch(() => {});
    drawCam(); // the new canvas gets its picture at once, so a tap never blinks the camera to black
    const fr = document.getElementById('frame'); if (fr) zoomGestures(fr);
    if (!camLoop) paintCamera();
  }
  if (v === 'studio') { if (ui.trx) openTracer(); else loadClipPreview(); } // nothing else starts on its own here: captions are written by Build the Video or Write Captions
  { const on = document.querySelector('.clubrow [aria-pressed=true]') || document.querySelector('.clubrow .tip'); if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.offsetLeft - (on.parentNode.clientWidth - on.offsetWidth) / 2; } // the chosen club stays in view when the page redraws
  { const tl = document.querySelector('.tl'), on = tl && tl.querySelector(`[data-sel="${ui.sel}"]`); if (on) { const a = tl.getBoundingClientRect(), b = on.getBoundingClientRect(); tl.scrollLeft += b.left - a.left - (a.width - b.width) / 2; } } // the Studio's strip stays on the part being worked on
  paint(); paintMinis();
  if (ui.job && ui.job.running) progress(ui.job.p, ui.job.label);
  window.scrollTo(0, ui.keepScroll ? y : 0); ui.keepScroll = false;
  flash();
  tagPro();
  reach(v);
}
/*
 * For people who use a screen reader or a keyboard. Every screen has a top heading, even where none is drawn. A pop-up
 * that has just opened takes the focus, so it is read out and Escape or Tab starts from it. A new message is spoken.
 */
const SCREEN_NAMES = { home: 'Rounds', film: 'Film', studio: 'Studio', final: 'Final Scores', layouts: 'Layouts', studios: 'Studio', join: 'Join a Group Round', login: 'Sign In', players: 'Players', look: 'Video Layout', layout: 'Video Layout', reel: 'Reel', roster: 'Players' };
let dlgKey = '', said = '';
function reach(v) {
  if (!app.querySelector('h1')) { const h = document.createElement('h1'); h.className = 'sr'; h.textContent = SCREEN_NAMES[v] || 'Round Reel'; app.prepend(h); }
  const dlg = [...app.querySelectorAll('[role=dialog],[role=alertdialog]')].pop(), key = dlg ? dlg.getAttribute('aria-label') || 'dialog' : '';
  if (dlg) { dlg.setAttribute('aria-modal', 'true'); dlg.tabIndex = -1; if (key !== dlgKey && !dlg.classList.contains('dark')) dlg.focus({ preventScroll: true }); }
  dlgKey = key;
  const box = document.getElementById('say'), now = ui.msg || (ui.auth && (ui.auth.msg || ui.auth.sent)) || '';
  if (box && now !== said) { said = now; box.textContent = now; }
}
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  const dlg = [...app.querySelectorAll('[role=dialog],[role=alertdialog]')].pop(); if (!dlg || dlg.classList.contains('dark')) return;
  const shut = [...dlg.querySelectorAll('[data-act]')].find((b) => /^(ask-no|miss-skip|note-ok)$|-(close|cancel|no)$/.test(b.dataset.act)) || dlg.closest('.modal[data-act]');
  if (shut) { ev.preventDefault(); shut.click(); }
});
const redraw = () => { ui.keepScroll = true; render(); };
const change = () => { save(); redraw(); };
/** True while a video is being built from this round: its clips must stay where they are until it is done. */
const buildingFrom = (r) => !!(r && ui.job && ui.job.running && ui.job.rid === r.id);
const wait4build = () => { ui.msg = 'A video is being built from this round. Wait for it to finish, then delete.'; redraw(); };

/** The clip's file as an address a <video> can play. One is kept at a time. */
async function clipSource(id) {
  if (clipFor !== id) {
    if (clipUrl) URL.revokeObjectURL(clipUrl);
    clipUrl = ''; clipFor = id;
    const blob = await getClip(id).catch(() => null);
    if (clipFor !== id) return '';
    if (blob) clipUrl = URL.createObjectURL(blob);
  }
  return clipUrl;
}
let shownAt = null; // the clip picture on screen in the Studio, and its moment
const clipTime = (vid) => (shownAt && shownAt.el === vid && Math.abs(shownAt.t - vid.currentTime) < 0.2 ? shownAt.t : vid.currentTime);

let voUrl = '', voFor = ''; // the voiceover of the part picked in the Studio, ready to be played back
async function loadVoice(r, it) {
  const a = document.getElementById('vo'), vo = a && it && (r.vo || {})[partKey(it)];
  if (!vo) return;
  if (voFor !== vo.id) { if (voUrl) URL.revokeObjectURL(voUrl); voUrl = ''; voFor = vo.id; const b = await getClip(vo.id).catch(() => null); if (voFor !== vo.id) return; if (b) voUrl = URL.createObjectURL(b); }
  const now = document.getElementById('vo'); if (now && voUrl && now.getAttribute('src') !== voUrl) now.src = voUrl;
}
/** Playing the clip in the Studio plays its voiceover with it, from the same moment. */
function voiceWith(v, c) {
  v.onplaying = () => { const a = document.getElementById('vo'); if (!a || !a.src || v.muted) return; const at = Math.max(0, v.currentTime - (c.a || 0)); if (a.duration && at >= a.duration) return; try { a.currentTime = at; a.play().catch(() => {}); } catch (e) { /* not ready yet */ } };
}
const VO_SECONDS = 90; // the longest one voiceover runs
let voTick = 0;
/** Ends a voiceover recording. It is kept against its part of the video, in place of one recorded there before. */
async function stopVoice(keep) {
  const job = ui.vo; if (!job) return; ui.vo = null; clearInterval(voTick);
  const full = cam.elapsed() >= VO_SECONDS, got = await cam.stopRecording().catch(() => null); cam.closeCamera();
  const v = document.getElementById('clipv'); if (v) { v.pause(); v.muted = false; }
  const r = S.rounds.find((x) => x.id === job.rid);
  if (keep && r && got && got.blob && got.seconds >= 0.5) {
    const id = 'vo-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), old = (r.vo || {})[job.key];
    try { await putClip(id, got.blob); r.vo = r.vo || {}; r.vo[job.key] = { id, dur: Math.round(got.seconds * 10) / 10 }; if (old) await deleteClip(old.id).catch(() => {}); save(); measureStorage(); ui.msg = full ? 'A voiceover stops at a minute and a half, so it was saved there.' : ''; }
    catch (e) { ui.msg = 'The voiceover could not be saved. The phone may be out of room.'; }
  }
  redraw();
}
async function loadClipPreview() {
  const r = round(), it = timeline(r, lookOf(r))[ui.sel], el = document.getElementById('clipv');
  loadVoice(r, it);
  if (!el || !it || it.k !== 'clip') { keptVideo = null; return; }
  if (keptVideo && keptVideo !== el && keptVideo.dataset.clip === it.id && clipFor === it.id && clipUrl) { // the same clip as before the redraw: its video is put back as it was
    const c = r.clips[it.i], kv = keptVideo; keptVideo = null;
    kv.setAttribute('style', el.getAttribute('style') || ''); el.replaceWith(kv);
    if (c && (kv.currentTime < c.a - 0.05 || kv.currentTime > c.b + 0.05)) kv.currentTime = c.a || 0.001; // the trim moved past where it stood
    paint(); return;
  }
  keptVideo = null;
  await clipSource(it.id);
  if (clipFor !== it.id) return;
  const now = document.getElementById('clipv');
  if (!now) return;
  if (!clipUrl) { ui.msg = 'This clip is missing from this device.'; return; }
  const c0 = r.clips[it.i], keep = ui.vt && ui.vt.id === it.id && c0 && ui.vt.t >= c0.a && ui.vt.t <= c0.b ? ui.vt.t : 0;
  now.dataset.clip = it.id; now.src = clipUrl + '#t=' + (keep || it.a || 0.001);
  // The line is drawn for the picture that is really on screen. A video's clock can run a picture ahead of what is shown,
  // which on a moving camera would put the line a little off the course, so each picture reports its own moment.
  now.onplay = () => {
    if (now.requestVideoFrameCallback) { const each = (n, meta) => { if (!now.isConnected) return; shownAt = { el: now, t: meta.mediaTime }; paint(); if (!now.paused) now.requestVideoFrameCallback(each); }; now.requestVideoFrameCallback(each); }
    else { const loop = () => { paint(); if (!now.paused && now.isConnected) requestAnimationFrame(loop); }; loop(); }
  };
  now.onpause = () => { paint(); const a = document.getElementById('vo'); if (a) a.pause(); };
  now.onseeked = () => paint();
  now.ontimeupdate = () => { const c = r.clips[it.i]; if (c && now.currentTime >= c.b) now.pause(); };
  if (c0) voiceWith(now, c0);
}

/* ---------- the tracer editor ---------- */
const TRIM_BEFORE = 3, TRIM_AFTER = 8; // seconds kept each side of the hit by Trim Around the Hit
const heard = {}; // the moment of the hit in each clip, found by its sound
function hearHit(c) {
  const key = c.id + ':' + c.a + ':' + c.b;
  if (!(key in heard)) heard[key] = (async () => {
    if (c.b - c.a > 150) return -1; // only the sound between the trim marks is read, and more than this is too long to be one shot
    const blob = await getClip(c.id).catch(() => null), pcm = blob && (await speechOf(blob, c.a, c.b)), at = pcm ? hitMoment(pcm, 16000) : -1;
    return at < 0 ? -1 : c.a + at;
  })().catch(() => -1);
  return heard[key];
}
/** Trims a clip to a few seconds before the hit and long enough after it for the ball to come down. False when the hit could not be heard. A tracer's own stretch of the clip is never cut into. */
async function tighten(c) {
  const at = await hearHit({ id: c.id, size: c.size, dur: c.dur, a: 0, b: c.dur });
  if (at < 0) return false;
  const hit = Math.min(Math.max(0, at), c.dur); // a hit heard past the end of the clip's own length is taken as its last moment
  let a = Math.max(0, hit - TRIM_BEFORE), b = Math.min(c.dur, hit + TRIM_AFTER); if (b - a < 1) a = Math.max(0, b - 1);
  if (c.tr) { a = Math.min(a, Math.max(0, (c.tr.t0 || 0) - 1)); b = Math.max(b, Math.min(c.dur, (c.tr.t0 || 0) + (c.tr.dur || 0) + 1.5)); }
  c.a = Math.round(a * 10) / 10; c.b = Math.min(c.dur, Math.round(b * 10) / 10); // rounding never pushes the end past the clip
  c.hit = Math.round(hit * 100) / 100; // kept, so a Short can start each shot just before it
  return true;
}
/** Leaving the tracer lands on the clip that was being traced, even when the tracer added or moved parts of the video. */
function backToClip(r, c) { const i = timeline(r, lookOf(r)).findIndex((x) => x.k === 'clip' && x.id === c.id); if (i >= 0) ui.sel = i; ui.keepScroll = true; }
async function openTracer() {
  const root = document.getElementById('trx'), r = round(), c = selClip(), t = ui.trx;
  if (!root || !c || !t) return;
  const [url, { tracerEditor }] = await Promise.all([clipSource(c.id), import('./trace-edit.js')]); // the tracer's own code is fetched the first time it is opened
  if (ui.trx !== t || !root.isConnected) return;
  if (!url) { ui.trx = null; ui.msg = 'This clip is missing from this device.'; return redraw(); }
  const k = lookOf(r), [W, H] = size(k);
  t.kill = tracerEditor(root, {
    url, clip: c, look: r.look, W, H, contain: whole(c, k), state: t.s, heard: c.tr ? null : hearHit(c),
    onDone(tr) { c.tr = tr; r.look.tracer = true; ui.trx = null; ui.msg = ''; backToClip(r, c); ui.vt = { id: c.id, t: Math.max(c.a, tr.t0 - 0.6) }; save(); render(); }, // back in the Studio, ready to play from just before the hit
    onCancel(changed) { if (changed) ask('Leave without saving?', 'The tracer you were working on will be lost.', async () => { ui.trx = null; backToClip(r, c); }, 'Leave'); else { ui.trx = null; backToClip(r, c); redraw(); } },
    onLook(change) { Object.assign(r.look, change); save(); },
  });
}

/* ---------- clips ---------- */
async function addClip(blob, seconds, filmed, rec = null) {
  const r = round(), { measure } = await import('./export.js');
  const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  // a filmed clip is already in storage in pieces, so only a note of which pieces is saved; anything else is stored whole
  if (rec && rec.parts) await putClip(id, { parts: rec.parts, type: rec.type }); else { await putClip(id, blob); if (rec && rec.drop) await rec.drop(); }
  measureStorage();
  const m = await measure(blob);
  const dur = Math.round((m.dur > 0 ? m.dur : seconds || 0) * 100) / 100;
  if (!dur) { await deleteClip(id); throw new Error('That recording could not be read.'); }
  const clip = { id, who: who(r), h: r.hole, a: 0, b: dur, dur, w: m.w, vh: m.h, fps: m.fps, size: blob.size };
  if (m.audio) clip.au = true; // a voice recording, with no picture
  if (ui.outro) { // the closing video: there is only one, so a new one replaces the old
    for (const old of r.clips.filter((c) => c.end)) await deleteClip(old.id).catch(() => {});
    r.clips = r.clips.filter((c) => !c.end); clip.h = r.holes; clip.x = true; clip.end = true; r.look.finalBg = 'clip';
  } else if (r.stage === 'intro') { // a filmed intro: for the round, or for one player, whose new take replaces the old
    clip.h = -1; clip.x = true;
    if (ui.pintro) { const pid = pintroWho(r); for (const old of r.clips.filter((c) => c.h < 0 && c.pid === pid)) await deleteClip(old.id).catch(() => {}); r.clips = r.clips.filter((c) => !(c.h < 0 && c.pid === pid)); clip.pid = pid; ui.pwho = pid; }
  }
  else if (r.stage === 'recap') { clip.x = true; clip.after = true; } // an extra after the hole's scorecard
  else if (r.extra) { // an extra goes right here, or to the opening when it is something that was missed earlier
    clip.x = true; const to = ui.xto || '', pid = to.startsWith('p:') ? to.slice(2) : '';
    if (pid && r.players.some((p) => p.id === pid)) { for (const old of r.clips.filter((c) => c.h < 0 && c.pid === pid)) await deleteClip(old.id).catch(() => {}); r.clips = r.clips.filter((c) => !(c.h < 0 && c.pid === pid)); clip.h = -1; clip.pid = pid; }
    else if (to === 'intro') clip.h = -1;
    ui.xto = ''; // one clip at a time: the next extra goes right here again
  }
  if (r.reel) { // a Reel is one recording, so a new take replaces the old one
    if (clip.au) { await deleteClip(id); throw new Error('A Reel needs a video, and that file has no picture.'); }
    for (const old of r.clips) await deleteClip(old.id).catch(() => {});
    r.clips = []; delete clip.x; if (r.tag && r.tag.club) clip.club = r.tag.club;
    ui.camShut = true; cam.closeCamera(); stayAwake(false); // the take is in: the camera view closes so the next step is on screen
  }
  if (filmed && !ui.hwZoom) { // zoomed by cropping, so the crop is applied wherever the clip is shown
    const k = ui.zk || [], first = k.length ? k[0][1] : ui.zoom || 1;
    if (k.some((x) => Math.abs(x[1] - first) > 0.01)) { clip.z = first; clip.zk = k; } // the zoom moved while it recorded
    else if (first > 1.01) clip.z = first;
  }
  if (filmed) { ui.zk = null; clip.t = Math.round(Date.now() - (seconds > 0 ? seconds : dur) * 1000); } // the moment it started: it is how clips from several phones are put in order
  if (!clip.x && sharedStrokes(at(r, clip.h))) { clip.s = nextShot(r, clip.h, clip.who); delete r.sOver; } // the stroke this hit counts as
  if (!clip.x && r.next) { // the distance and club noted for this shot go with it, then clear for the next
    if (r.next.club) clip.club = r.next.club;
    if (+r.next.yd > 0) { clip.yd = Math.round(+r.next.yd); if (r.next.ft) clip.ft = true; }
    delete r.next;
  }
  if (!clip.x && !clip.yd && clip.h >= 0 && +r.yards[clip.h] > 0 && !r.clips.some((c) => c.h === clip.h && !c.x && c.who === clip.who)) clip.yd = Math.round(+r.yards[clip.h]); // a tee shot is the hole's own distance from the pin
  r.clips.push(clip);
  ui.lastClip = { id }; ui.fixWho = false; ui.noteOpen = false;
  if (!m.ok) ui.msg = 'A clip was saved, but this browser may not be able to put it in the video: ' + (m.error || 'unknown format') + '.';
  save();
}
async function importFiles(files) {
  ui.busy = 'Adding ' + files.length + (files.length === 1 ? ' clip' : ' clips') + '…'; ui.msg = ''; redraw();
  const got = await takeCamClips(round(), files); if (got.msg) ui.msg = got.msg;
  for (const f of got.rest) { try { await addClip(f, 0); const r = round(), c = r && r.cam && r.clips[r.clips.length - 1]; if (c && !c.t) c.t = Math.round((f.lastModified || Date.now()) - c.dur * 1000); } catch (e) { ui.msg = String(e.message || e); } } // filmed with the phone's own camera: the file's time stands in
  save();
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
/**
 * Where a recording goes while it is being filmed: straight to storage, a second at a time, so that a long take does not
 * pile up in the phone's memory. A piece that cannot be written is kept in memory so nothing is lost. When the recording
 * stops, the clip is those pieces joined, which stay on disk.
 */
function recSink() {
  const rid = 'rec-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), held = new Map();
  let n = 0, chain = Promise.resolve();
  // a note of what is being filmed, so a take cut off by a closed tab or a reload can be saved the next time the app opens
  try { const r = round(); if (r && !ui.outro && !ui.pintro) localStorage.setItem(TAKE_KEY, JSON.stringify({ rid, round: r.id, t: Date.now() })); } catch (e) { /* no room for the note: the take is still recorded */ }
  return {
    add(blob) { const i = n++; chain = chain.then(() => putPart(rid, i, blob)).catch(() => { held.set(i, blob); }); },
    async finish(type) {
      await chain;
      if (held.size) { // storage refused some pieces: fall back to one whole clip made from what was written and what was kept
        const disk = await getParts(rid).catch(() => []), all = []; let d = 0;
        for (let i = 0; i < n; i++) all.push(held.has(i) ? held.get(i) : disk[d++]);
        return { blob: new Blob(all.filter(Boolean), { type }), drop: () => deleteParts(rid).catch(() => {}) };
      }
      const parts = await getParts(rid);
      return { blob: new Blob(parts, { type }), parts: rid, type };
    },
  };
}
const TAKE_KEY = 'round-reel-take';
const takeDone = () => { try { localStorage.removeItem(TAKE_KEY); } catch (e) { /* nothing was kept */ } };
/** A take that was still recording when the app closed: its pieces are already on the phone, so it is saved as a clip where it was being filmed. */
async function rescueTake() {
  let note = null; try { note = JSON.parse(localStorage.getItem(TAKE_KEY) || 'null'); } catch (e) { note = null; }
  takeDone();
  const r = note && S.rounds.find((x) => x.id === note.round);
  if (!r || S.current !== r.id || r.done || !/^rec-[a-z0-9]+$/.test(String(note.rid))) return;
  const parts = await getParts(note.rid); if (parts.length < 2) return; // under about two seconds: not worth keeping
  const type = (parts[0].type || 'video/mp4').split(';')[0];
  try { await addClip(new Blob(parts, { type }), parts.length, true, { parts: note.rid, type }); ui.msg = 'A take that was cut off when the app closed has been saved. Play it back before you film it again.'; }
  catch (e) { await deleteParts(note.rid).catch(() => {}); }
  if (view() === 'film' || view() === 'home') redraw();
}
const SHORTEST = 0.4; // seconds. Anything shorter is a double tap, not a take
const REEL_SECONDS = 120; // the longest a Reel records
function beginRecording() {
  import('./export.js').catch(() => {}); // the part that reads a finished clip is fetched while the first one records, so saving it does not wait
  const show = () => {
    const b = document.getElementById('badge'); if (b) b.querySelector('span').textContent = 'REC ' + time(cam.elapsed());
    if ((round() || {}).reel && cam.recording() && cam.elapsed() >= REEL_SECONDS && !ui.busy) { ui.msg = 'A Reel stops at two minutes, so the recording was saved there.'; toggleRecord(); }
  };
  ui.msg = '';
  try { cam.startRecording(recSink()); } catch (e) { ui.msg = 'Recording could not start: ' + (e.message || e); return redraw(); }
  ui.zk = [[0, ui.zoom || 1]];
  clearInterval(tick); tick = setInterval(show, 250);
  redraw();
}
let stopping = false;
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
  if (stopping) return; // a second tap while the recording is closing
  stopping = true; clearInterval(tick);
  ui.busy = 'Saving the clip…'; redraw(); // said at once: the phone takes a moment to close the recording
  let got1 = null; try { got1 = await cam.stopRecording(); } finally { stopping = false; }
  takeDone(); // the take closed properly, so there is nothing to rescue
  try {
    if (got1 && got1.seconds < SHORTEST) { if (got1.parts) await deleteParts(got1.parts).catch(() => {}); else if (got1.drop) await got1.drop(); ui.msg = 'That take was too short to keep. Tap once to start and once to stop.'; }
    else if (got1) await addClip(got1.blob, got1.seconds, true, got1); else ui.msg = 'Nothing was recorded.';
  } catch (e) { if (got1 && got1.parts) deleteParts(got1.parts).catch(() => {}); ui.msg = String(e.message || e); }
  takeDone();
  ui.busy = ''; redraw();
}

/* ---------- export ---------- */
function progress(p, label) {
  const bar = document.getElementById('progbar'), lab = document.getElementById('proglabel');
  if (bar) bar.style.width = Math.round((p || 0) * 100) + '%';
  if (lab && label) lab.textContent = label + ' · ' + Math.round((p || 0) * 100) + '%' + timeLeft(p);
}
// How long is left, from how long the part done so far took. Nothing is shown until enough is done for the sum to mean something.
function timeLeft(p) {
  const e = ui.job || ui.exp; if (!e || !e.t0 || !(p > 0.06)) return '';
  const left = ((Date.now() - e.t0) / 1000) * (1 - p) / p;
  return left < 8 ? ' · almost done' : left < 90 ? ' · about ' + Math.round(left / 5) * 5 + ' seconds left' : ' · about ' + Math.round(left / 60) + ' minutes left';
}
let exportLock = null; // the phone drops the keep-awake when the page is hidden, so it is asked for again on return
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && exportLock) exportLock(); else if (ui.job && ui.job.running) ui.job.hid = true; });
/** The words on the thumbnail: what you typed, or who won, or the course, or the format. */
const thumbTitle = (r) => (r.thumb != null ? r.thumb : r.done ? finalModel(r).title.toLowerCase().replace(/(^|\s|\()\S/g, (c) => c.toUpperCase()).replace('(e)', '(E)') : (lookOf(r).label || '').trim() || formatName(r));
async function makeThumb() {
  const r = round(), k = lookOf(r), tall = k.shape === 'tall', W = tall ? 1080 : 1280, H = tall ? 1920 : 720;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d'); await loadFonts([k.font]);
  const vid = document.getElementById('clipv'), frame = vid && vid.videoWidth ? { el: vid, w: vid.videoWidth, h: vid.videoHeight } : null;
  if (!frame) { ui.msg = 'Tap a clip first and pause on a good frame, then make the thumbnail.'; return; }
  const course = (r.course && r.course.name) || (k.label || '').trim();
  drawThumb(ctx, W, H, frame, { title: thumbTitle(r), sub: [formatName(r), course].filter(Boolean).join(' \u00b7 ') }, k, logoOf(k));
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.9));
  if (!blob) throw new Error('no picture');
  if (ui.thumb) URL.revokeObjectURL(ui.thumb.url);
  const name = 'round-reel-' + new Date(r.created).toISOString().slice(0, 10) + '-thumbnail.jpg';
  ui.thumb = { url: URL.createObjectURL(blob), name, file: new File([blob], name, { type: 'image/jpeg' }) };
}
/** Listens to the clips and writes their captions. Nothing but each clip's own recorded sound is heard: music is only added when the video is built. */
let capJob = null; // the captions being written right now, so a build can wait for them instead of starting without
function writeCaptions(missingOnly) {
  if (ui.cap && capJob) return capJob; // already listening
  capJob = writeCaptionsNow(missingOnly).finally(() => { capJob = null; });
  return capJob;
}
/** A wide screen: the Studio's tabs sit over the tools on the right. */
const wide = () => typeof matchMedia === 'function' && matchMedia('(min-width:900px)').matches;
/** A computer: a wide screen with a mouse. Nothing is filmed here. Videos are uploaded in the Studio and sorted there. RR_DESK is a switch for the tests. */
const desk = () => (window.RR_DESK != null ? !!window.RR_DESK : wide() && matchMedia('(pointer:fine)').matches && !navigator.webdriver);
/** Where a clip sits in the video, as one word: the round intro, a player's intro, a hole, or the closing. */
const placeOf = (r, c) => (c.end ? 'end' : c.h < 0 ? (c.pid ? 'p:' + c.pid : 'intro') : 'h:' + Math.min(c.h, r.holes - 1));
/** Moves a clip to another place in the video. A clip not sorted yet takes the unsorted clips after it along to the same hole, since they were uploaded in order. */
function placeClip(r, c, to) {
  const fresh = !!c.un, onHole = c.h >= 0 && !c.end && !c.un; // a shot or an extra already on a hole keeps being what it is when it changes hole
  delete c.pid; delete c.end; delete c.after; delete c.un; delete c.s;
  if (to === 'intro') { c.h = -1; c.x = true; }
  else if (to === 'end') { for (const o of r.clips) if (o.end && o !== c) { delete o.end; o.h = r.holes - 1; o.x = true; } c.h = r.holes; c.x = true; c.end = true; r.look.finalBg = 'clip'; }
  else if (to.startsWith('p:')) { const pid = to.slice(2); for (const o of r.clips) if (o !== c && o.h < 0 && o.pid === pid) delete o.pid; c.h = -1; c.x = true; c.pid = pid; }
  else { const h = Math.max(0, Math.min(r.holes - 1, +to.slice(2) || 0)); c.h = h; if (!onHole) c.x = false; if (!c.x && !r.players.some((p) => p.id === c.who)) c.who = r.players[0].id;
    if (fresh) { for (const o of r.clips.slice(r.clips.indexOf(c) + 1)) if (o.un) o.h = h; } }
  if (c.x) delete c.tr; // a tracer goes only on a shot played on a hole
  if (r.desk) r.hole = Math.max(0, ...r.clips.filter((o) => o.h >= 0 && !o.end).map((o) => Math.min(o.h, r.holes - 1)));
}
/** Videos uploaded in the Studio, oldest first, go after the last clip on its hole and wait to be sorted. */
async function importStudio(files) {
  const r = round(); if (!r || r.reel) return;
  { const got = await takeCamClips(r, files); files = got.rest; if (got.msg) { ui.msg = got.msg; if (!files.length) { save(); return render(); } } } // clips from another phone's camera sort themselves
  files = files.slice().sort((a, b) => (a.lastModified || 0) - (b.lastModified || 0) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  const lastOn = r.clips.filter((c) => c.h >= 0 && !c.end).pop(), h = lastOn ? Math.min(lastOn.h, r.holes - 1) : 0, keep = { stage: r.stage, hole: r.hole, extra: r.extra };
  let n = 0, firstId = '';
  for (const f of files) {
    ui.busy = 'Adding video ' + ++n + ' of ' + files.length + '\u2026'; ui.msg = ''; redraw();
    Object.assign(r, { stage: 'play', hole: h, extra: false }); ui.outro = false; ui.pintro = false; ui.xto = '';
    try { await addClip(f, 0); const c = r.clips[r.clips.length - 1]; if (c && !c.au) { c.un = true; firstId = firstId || c.id; } } catch (e) { ui.msg = String(e.message || e); }
    Object.assign(r, keep);
  }
  if (r.desk) r.hole = Math.max(0, ...r.clips.filter((o) => o.h >= 0 && !o.end).map((o) => Math.min(o.h, r.holes - 1)));
  ui.busy = ''; ui.stab = 'edit'; if (firstId) { const i = timeline(r, lookOf(r)).findIndex((x) => x.k === 'clip' && !x.replay && x.id === firstId); if (i >= 0) ui.sel = i; }
  save(); render();
}
try { matchMedia('(min-width:900px)').addEventListener('change', () => { if (view() === 'studio' && !ui.trx) redraw(); }); } catch (e) { /* an old browser: the layout is right after the next tap */ }
/** A tracer goes on a shot played on a hole (or a Reel's one shot): never on a round intro, a player intro, an extra, a clip after the hole or the closing video. */
const traceable = (r, c) => !!(r && c && !c.x && !c.au && !c.pid && !c.after && !c.end && (r.reel || (c.h >= 0 && c.h < r.holes)));
async function writeCaptionsNow(missingOnly) {
    const r = round(), again = !missingOnly && r.clips.length && r.clips.every((c) => c.cap), todo = r.clips.filter((c) => again || !c.cap);
    if (!todo.length) return; // nothing to do
    const tell = (label) => { if (!ui.cap || ui.cap.label !== label) ui.capAt = Date.now(); ui.cap = { label }; if (ui.capQuiet) return; if (ui.job && ui.job.running) { ui.job.label = label; return progress(0, label); } const el = document.getElementById('capmsg'); if (el) el.textContent = label; else redraw(); };
    tell('Getting the speech model ready…');
    try {
      const C = await import('./captions.js');
      // a model that downloads and then never starts is given up on after a minute of silence, so nothing waits on it for ever
      await Promise.race([C.loadSpeech((f) => tell(f >= 0.995 ? 'Starting the speech model. This can take a minute the first time.' : 'Downloading the speech model, ' + Math.round(f * 100) + '%. This only happens once.')),
        new Promise((ok, no) => { const iv = setInterval(() => { if (!ui.cap) clearInterval(iv); else if (Date.now() - (ui.capAt || 0) > 60000) { clearInterval(iv); C.speechStalled(); no(new Error('the speech model did not start on this phone. Close Round Reel, open it again, and it will try a second way')); } }, 2000); })]);
      let n = 0, heard = 0;
      for (const c of todo) {
        tell('Listening to clip ' + ++n + ' of ' + todo.length + '…');
        // A long clip is listened to a minute at a time, with a pause between, so the phone stays responsive and only a
        // minute of sound is ever held at once.
        const blob = await getClip(c.id).catch(() => null), cap = [], WIN = 60;
        for (let t = 0; blob && t < c.dur; t += WIN) {
          if (c.dur > WIN) tell('Listening to clip ' + n + ' of ' + todo.length + ', ' + Math.round((t / c.dur) * 100) + '%…');
          const pcm = await C.speechOf(blob, t, Math.min(c.dur, t + WIN));
          if (pcm && !C.quiet(pcm)) cap.push(...(await C.hear(pcm, t)));
          await new Promise((ok) => setTimeout(ok, 30));
          if (!round() || round().id !== r.id || !r.clips.includes(c)) break; // the round was left, or the clip deleted, while it was being listened to
        }
        c.cap = cap;
        if (c.cap.length) heard++; save();
      }
      ui.msg = heard ? 'Captions are written for ' + heard + (heard === 1 ? ' clip.' : ' clips.') + ' Tap a clip to read or fix them.' : 'No words were heard in ' + (todo.length === 1 ? 'that clip.' : 'those clips.');
    } catch (e) { ui.msg = navigator.onLine === false ? 'There is no signal. The speech model has to be downloaded once before captions can be written.' : 'Captions could not be written: ' + (e && e.message ? e.message : e); }
    // Redrawing the page while someone is typing would take the keyboard away, so the news waits until they leave the box.
    const done = () => { ui.cap = null; change(); }, el = document.activeElement;
    if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'range' && app.contains(el)) el.addEventListener('blur', () => setTimeout(done, 0), { once: true }); else done();
}
/** Brings back the video last built for this round, when there is one and nothing newer is on the page. */
function restoreBuilt(r) {
  if (!r || !r.vid || ui.exp || ui.vidLoad === r.id) return;
  ui.vidLoad = r.id;
  getClip('built-' + r.id).then((blob) => {
    ui.vidLoad = '';
    if (!blob || !blob.size) { delete r.vid; save(); return; }
    if (ui.exp || !round() || round().id !== r.id) return; // a build started, or the round was left, while it loaded
    const v = r.vid, typed = blob.type ? blob : new Blob([blob], { type: v.type || 'video/mp4' });
    ui.exp = { ...v, blob: typed, kept: true, url: URL.createObjectURL(typed), file: new File([typed], v.name, { type: typed.type }) };
    if (view() === 'studio') redraw();
  }).catch(() => { ui.vidLoad = ''; });
}
async function runExport(hl) {
  const r = round(), k = lookOf(r), short = hl === 'short';
  if (ui.job && ui.job.running) return; // one build at a time
  if (ui.exp && ui.exp.url) URL.revokeObjectURL(ui.exp.url);
  const job = (ui.job = ui.exp = { running: true, p: 0, label: 'Starting', t0: Date.now(), rid: r.id }); ui.built = null; redraw();
  // the round may be left while it builds, so the result is shown only if its Studio is still the page that is open
  const here = () => round() === r && view() === 'studio';
  // Captions are normally written already, when the Studio opened. Any still missing are finished first, and the
  // building screen says so, clip by clip, so it never looks stuck.
  let capNote = '';
  if (k.captions && (ui.cap || r.clips.some((c) => !c.cap))) {
    job.label = 'Writing captions'; ui.capAt = Date.now(); ui.capQuiet = false;
    // The speech model can stall on a phone after it downloads. The build never waits on it for long: when the captions
    // have said nothing new for 40 seconds, the video is built without the missing words.
    const words = Promise.resolve(writeCaptions(true)).catch(() => {});
    const stalled = await Promise.race([words.then(() => false), new Promise((ok) => { const iv = setInterval(() => { if (Date.now() - (ui.capAt || 0) > 40000) { clearInterval(iv); ok(true); } }, 1000); words.then(() => clearInterval(iv)); })]);
    if (stalled) { ui.capQuiet = true; capNote = 'The captions were not ready, so this video was built without them. Build it again later to add them.'; job.label = 'Building without captions'; progress(0, job.label); }
    job.t0 = Date.now();
  }
  let lock = null;
  const keepOn = async () => { try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* not supported */ } };
  await keepOn(); exportLock = keepOn;
  try {
    const { exportRound } = await import('./export.js');
    // a Short is upright and never larger than Full HD, which is all a phone screen shows
    const out = await exportRound(r, short ? shortLook(k) : k, {
      size: short ? Math.min(1080, sizeFor(r)) : sizeFor(r), getClip, putClip, photos: photosOf(r), logo: logoOf(k), items: short ? shortCut(r, k) : hl ? highlightReel(r, k) : null, music: await musicForExport(r, k),
      onProgress: (p, label) => { job.p = p; if (label) job.label = label; progress(p, job.label); },
    });
    if (capNote) out.note = [out.note, capNote].filter(Boolean).join(' ');
    const name = 'round-reel-' + new Date(r.created).toISOString().slice(0, 10) + (short ? '-short' : hl ? '-highlights' : '') + '.' + out.ext;
    job.running = false; ui.job = null;
    if (here() || ui.exp === job) ui.exp = { ...out, url: URL.createObjectURL(out.blob), name, file: new File([out.blob], name, { type: out.blob.type }) };
    if (!here()) ui.built = { rid: r.id };
    if (!hl && out.seconds > 3 && out.took > 0) S.rate = { ...(S.rate || {}), [sizeFor(r)]: Math.round((out.took / out.seconds) * 1000) / 1000 }; // how fast this phone builds, for the estimate on the Build tab
    if (!short) { // a Short is on the page to save, and does not take the place of the round's kept video
      r.built = Date.now();
      // The finished video is kept on the phone, one for each round, so it is there the next time the Studio is opened.
      // A new build takes the place of the old one. If the phone has no room for it, the video is still on the page to save.
      try { await putClip('built-' + r.id, out.blob); r.vid = { name, ext: out.ext, type: out.blob.type, w: out.w, h: out.h, seconds: out.seconds, size: out.size, took: out.took, note: out.note || '', mp4: !!out.mp4, at: r.built }; } catch (e) { delete r.vid; }
    if (ui.exp && ui.exp.blob === out.blob) ui.vidFor = r.id; }
    save(); measureStorage();
  } catch (e) {
    console.error(e);
    const hid = job.hid; job.running = false; ui.job = null; // the phone stops the work when the page is hidden, which is the usual reason a build fails
    const fail = { error: hid ? 'The build stopped because the screen went off or the app was left. Your clips are safe. Build it again and leave this page open.' : 'The video could not be built: ' + (e.message || e) + '. Your clips are safe.', retry: true };
    if (here() || ui.exp === job) ui.exp = fail; else ui.built = { rid: r.id, error: fail.error };
  }
  ui.capQuiet = false;
  if (lock) lock.release().catch(() => {});
  exportLock = null;
  redraw();
}

/* ---------- events ---------- */
const ACT = {
  create() { if (view() !== 'home') return go('new'); ui.pickNew = true; ui.keepScroll = true; redraw(); },
  'new-close'(d, el, e) { ui.pickNew = false; ui.keepScroll = true; redraw(); },
  'create-round'() {
    ui.pickNew = false;
    if (!S.draft) S.draft = newDraft(); // names start empty so the hints show; an unfinished setup is kept as it was
    save(); go('players');
  },
  'create-reel'() { ui.pickNew = false; if (!S.rdraft) S.rdraft = reelDraft(); save(); go('reel'); },
  'reel-start'() {
    const t = S.rdraft || reelDraft(), name = (t.name || '').trim().slice(0, 24);
    const r = newRound({ holes: 1, players: [{ id: 'p1', name: name || 'Player', team: 0 }], pars: [+t.par || 4] });
    Object.assign(r, { reel: true, tag: { name, course: (t.course || '').trim(), hole: t.hole || '', par: +t.par || 0, yards: t.yards || '', club: t.club || '' }, started: true, stage: 'play', me: 'p1', delay: S.lastDelay || 0, photos: {},
      look: { ...lastLook(), shape: t.shape === 'tall' ? 'tall' : 'wide', corner: 'tr', tracer: true, recap: false } });
    S.rounds.push(r); S.current = r.id; S.rdraft = null; ui.msg = ''; ui.side = false; ui.outro = false; ui.lastClip = null; ui.camShut = false; save(); keepStorage(); go('film');
  },
  'cam-shut'() { if (cam.recording()) return; stopCount(); cam.closeCamera(); stayAwake(false); ui.camShut = true; redraw(); },
  'cam-open'() { ui.camShut = false; ACT.camera(); },
  'reel-done'() {
    const r = round(), c = r && r.clips[0]; if (!c || cam.recording()) return;
    stopCount(); stayAwake(false); r.done = true; cam.closeCamera(); ui.sel = 0; ui.exp = null; ui.back = '';
    ui.trx = c.tr || c.au ? null : { id: c.id, s: {} }; // straight into the tracer the first time
    save(); go('studio');
  },
  'tpl-new'() { S.tdraft = Object.assign(newRound({}), { look: lastLook(), photos: {}, tplId: null, tplName: '' }); ui.preview = 'play'; save(); go('layout'); },
  'tpl-edit'(d) { const t = S.templates.find((x) => x.id === d.id); if (!t) return; S.tdraft = Object.assign(newRound({}), { look: fullLook(t.look), photos: {}, tplId: t.id, tplName: t.name }); ui.preview = 'play'; save(); go('layout'); },
  'pro-latest'() { const r = round(); if (!r) return; ask('Use the latest Pro Layout?', 'This round switches to the Pro Layout as it is today. Your music, captions, tracer, logo and video shape stay as they are. Build the video again to see it.', async () => { r.look = latestPro(r); ui.exp = null; change(); }, 'Use It'); },
  'tpl-save'() { const d = S.tdraft; if (!d) return; keepTpl(d.tplName, d.look, d.tplId); S.tdraft = null; save(); go('layouts'); },
  'tpl-keep'() { const t = keepTpl(ui.saveName, S.draft.look); ui.saveName = ''; ui.msg = 'Saved as “' + t.name + '”. It is on the Layouts tab.'; change(); },
  'tpl-del'(d) { const t = S.templates.find((x) => x.id === d.id); if (!t) return; ask('Delete this layout?', 'This deletes the saved layout “' + t.name + '”. Rounds and videos already made with it are not affected.', async () => { S.templates = S.templates.filter((x) => x.id !== d.id); save(); }); },
  'tpl-use'(d) { const t = S.templates.find((x) => x.id === d.id); if (!t) return; if (!S.draft) S.draft = newDraft(); S.draft.look = fullLook(t.look); S.draft.look.shape = 'wide'; S.draft.look.fit = 'fill'; if (ideaOf(S.draft)) Object.assign(S.draft.look, ideaOf(S.draft).look); if (t.pro) S.draft.look.tracer = !!t.look.tracer; save(); go('players'); },
  'tpl-pro-reset'(d) { const t = (d && BUILT[d.id] && tplById(d.id)) || proTpl(); if (t) { t.look = JSON.parse(JSON.stringify(proBase(t))); t.name = (BUILT[t.id] || BUILT.pro)[0]; ui.msg = t.name + ' is back to how it came.'; } change(); },
  'studio-open'(d) { S.current = d.id; ui.sel = 0; ui.exp = null; if (ui.built && ui.built.rid === d.id && !ui.built.error) ui.built = null; ui.back = 'studios'; save(); go('studio'); },
  open(d) { S.current = d.id; ui.sel = 0; ui.exp = null; if (ui.built && ui.built.rid === d.id && !ui.built.error) ui.built = null; ui.back = ''; ui.camShut = false; save(); const r = round(); go(r.cam ? 'film' : r.reel ? (r.clips.length ? 'studio' : 'film') : r.done ? 'final' : 'film'); },
  'del-round'(d) {
    const r = S.rounds.find((x) => x.id === d.id), n = r.clips.length;
    if (buildingFrom(r)) return void wait4build();
    ask('Delete this round?', `This permanently deletes the round, its scores and ${n === 1 ? 'its 1 clip' : 'all ' + n + ' of its clips'} from this phone. It cannot be undone. A video you already saved to your phone is not affected.`, async () => {
      for (const c of r.clips) await deleteClip(c.id).catch(() => {});
      for (const id of r.bgs || []) await deleteClip(id).catch(() => {});
      for (const v of Object.values(r.vo || {})) await deleteClip(v.id).catch(() => {});
      if (r.musicFile) await deleteClip(r.musicFile.id).catch(() => {});
      await deleteClip('built-' + r.id).catch(() => {});
      S.rounds = S.rounds.filter((x) => x.id !== d.id); if (S.current === d.id) S.current = null; save(); measureStorage();
    });
  },
  redo() {
    const c0 = lastClip(); if (!c0) return;
    ask('Delete this take?', 'The clip you just filmed is deleted for good, so you can film it again. It cannot be undone.', async () => {
      const r = round(), c = lastClip(); ui.lastClip = null; ui.fixWho = false; ui.noteOpen = false; if (!c) return;
      if (!c.x && (c.club || c.yd)) r.next = { club: c.club || '', yd: c.yd || '', ft: !!c.ft }; // the retake keeps the distance and club
      r.clips = r.clips.filter((x) => x.id !== c.id); await deleteClip(c.id).catch(() => {});
      ui.msg = 'That take was deleted. Tap record to film it again.'; save();
    });
  },
  'cd-steady'() { const c = selClip(); if (c) { if (c.steady) delete c.steady; else c.steady = true; } change(); },
  'steady-all'() { const r = round(); if (!r) return; const on = !r.clips.every((c) => c.steady); r.clips.forEach((c) => { if (on) c.steady = true; else delete c.steady; }); change(); },
  'set-score'() { const c = selClip(), vid = document.getElementById('clipv'); if (!c || !vid) return; const t = Math.round(clipTime(vid) * 100) / 100; if (!(t > c.a + 0.05 && t < c.b - 0.05)) { ui.msg = 'Play or drag to the moment the ball drops first, then tap Set Score Here.'; return redraw(); } c.sc = t; ui.msg = ''; change(); },
  'set-score-off'() { const c = selClip(); if (c) delete c.sc; change(); },
  'cd-star'() { const c = selClip(); if (c) { if (c.star) delete c.star; else c.star = true; } change(); },
  'lc-star'() { const c = lastClip(); if (c) { if (c.star) delete c.star; else c.star = true; } change(); },
  'lc-who'() { ui.fixWho = !ui.fixWho; ui.noteOpen = false; redraw(); },
  'lc-note'() { ui.noteOpen = !ui.noteOpen; ui.fixWho = false; redraw(); const el = app.querySelector('[data-clipnote]'); if (el) el.focus(); },
  stroke(d) { const r = round(), w = who(r); r.sOver = { h: r.hole, key: shotKey(at(r, r.hole), w), n: Math.max(1, nextShot(r, r.hole, w) + +d.d) }; change(); },
  cstroke(d) { const r = round(), it = timeline(r, lookOf(r))[ui.sel], c = it && r.clips[it.i]; if (c) c.s = Math.max(1, it.shot + +d.d); change(); },
  'hcp-on'() { const r = S.draft; r.hcp = { mode: 'start', ...(r.hcp || {}), on: !(r.hcp && r.hcp.on) }; change(); },
  async 'cap-on'() { const r = round(), k = r.look; k.captions = !k.captions; const write = k.captions && r.clips.some((c) => !c.cap) && !ui.cap; if (write) { ui.cap = { label: 'Getting the speech model ready\u2026' }; ui.capAt = Date.now(); } change(); if (write) await writeCaptions(true); }, // one redraw, with the progress line already in it // switching them on writes them, so there is no second button to find
  async 'cap-write'() { await writeCaptions(false); },
  'next-un'() { const r = round(), T = timeline(r, lookOf(r)), ok = (x) => x.k === 'clip' && !x.replay && (r.clips[x.i] || {}).un; let i = T.findIndex((x, n) => n > ui.sel && ok(x)); if (i < 0) i = T.findIndex(ok); if (i >= 0) { ui.sel = i; ui.vt = null; } ui.keepScroll = true; redraw(); },
  'trace-edit'() { const c = selClip(); if (!traceable(round(), c)) return; ui.trx = { id: c.id, s: {} }; render(); },
  'trace-next'() { const r = round(), T = timeline(r, lookOf(r)), i = T.findIndex((x, n) => n > ui.sel && x.k === 'clip' && !x.replay && traceable(r, r.clips[x.i]) && !r.clips[x.i].tr); if (i < 0) return; ui.sel = i; ui.trx = { id: T[i].id, s: {} }; render(); },
  'trace-del'() { const c = selClip(); if (!c || !c.tr) return; ask('Remove this tracer?', 'The line on this shot is deleted. The clip itself is not touched.', async () => { delete c.tr; save(); }, 'Remove'); },
  'trace-on'() { round().look.tracer = true; change(); },
  async 'home-search'() {
    const q = (profile().course || '').trim(), h = (ui.hc = { busy: true, err: '', results: null });
    if (q.length < 3) { h.busy = false; h.err = 'Type at least three letters of the course name.'; return redraw(); }
    redraw();
    try { h.results = await searchCourses(q); } catch (e) { h.err = navigator.onLine === false ? 'There is no signal. Try again when you are connected.' : e.message || 'The search did not work.'; }
    h.busy = false; if (where() === 'settings/profile') redraw();
  },
  'home-pick'(d) {
    const x = ((ui.hc || {}).results || []).find((c) => String(c.id) === String(d.id)), p = profile(); if (!x) return;
    p.course = x.name.slice(0, 40); p.courseId = x.id; p.courseWhere = [x.city, x.state].filter(Boolean).join(', '); ui.hc = null; ui.msg = 'Home course saved.'; change();
  },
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
      // picking a course puts it on the round at once: the tees and the starting hole are changed on the course's own card
      const r = S.draft;
      if (r) { applyCourse(r, det, ''); c.view = null; c.open = false; c.results = null; c.edit = false; c.q = ''; if (!r.look.label || r.look.label === r.courseLabel) r.look.label = r.courseLabel = shortCourse(det.name); save(); }
      else { c.view = det; c.viewTee = ''; c.open = true; }
    } catch (e) { c.err = navigator.onLine === false ? 'There is no signal. Try again when you are connected.' : e.message || 'The scorecard could not be loaded.'; }
    c.busy = ''; redraw();
    const h = [...app.querySelectorAll('h2')].find((x) => x.textContent === 'Course'); if (h && (c.view || (S.draft && S.draft.course))) h.scrollIntoView({ block: 'start' });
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
  'course-clear'() {
    const r = S.draft; if (!r.course) return;
    ask('Remove this course?', r.course.name + ' is taken off this round, and the pars, distances and hole handicaps it filled in are cleared.', async () => {
      if (r.look.label === r.courseLabel) r.look.label = ''; delete r.courseLabel; delete r.course; r.pars = Array(18).fill(4); r.yards = {}; r.si = {}; ui.course = {}; save();
    }, 'Remove');
  },
  async 'mic-find'() {
    try { ui.mics = await cam.listMics(); ui.msg = ''; }
    catch (e) { ui.msg = e && e.name === 'NotAllowedError' ? 'Microphone access was turned down. Allow the microphone for this site in your browser settings.' : 'Microphones could not be listed on this browser.'; }
    redraw();
  },
  'set-save'() { save(); ui.savedAt = Date.now(); go('settings'); },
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
  guest() { S.guest = true; ui.auth = null; save(); go('home'); },
  'del-account'() {
    ask('Delete your account?', 'This permanently deletes your Round Reel account and the name and email held with it. It cannot be undone. Your rounds and clips stay on this phone until you delete them.', async () => {
      try { await deleteAccount(); S.account = null; S.guest = false; save(); ui.auth = { mode: 'up', name: '', email: '', pw: '', msg: '', sent: 'Your account has been deleted.' }; go(cloudOn() ? 'login' : 'home'); }
      catch (e) { ui.msg = /offline|fetch|network|load failed|expired|signed out/i.test(String(e && e.message)) ? explain(e) : 'The account could not be deleted just now. Try again later.'; redraw(); }
    }, 'Delete Account');
  },
  async report() {
    const text = ['Round Reel problem report', 'Version ' + VNAME, 'Screen: ' + (lastOops.where || where()), 'Browser: ' + navigator.userAgent, 'Installed: ' + (installed() ? 'yes' : 'no'), 'Rounds on this phone: ' + S.rounds.length, 'Last error: ' + (lastOops.text || 'none seen'), '', 'What happened:', ''].join('\n');
    try {
      if (SUPPORT) { location.href = 'mailto:' + SUPPORT + '?subject=' + encodeURIComponent('Round Reel problem, Version ' + VNAME) + '&body=' + encodeURIComponent(text); return; }
      if (navigator.share) { await navigator.share({ title: 'Round Reel problem report', text }); return; }
      await navigator.clipboard.writeText(text); ui.msg = 'The report was copied. Paste it into a message to us and add what happened.';
    } catch (e) { if (e && e.name === 'AbortError') return; ui.msg = 'The report could not be shared from this browser.'; }
    redraw();
  },
  'agree-tick'() { ui.agreeOk = !ui.agreeOk; redraw(); },
  'agree-yes'() { if (!ui.agreeOk) return; S.agreed = { v: LEGAL_V, t: Date.now() }; ui.agreeOk = false; save(); if (S.account) noteAgreement(LEGAL_V, S.agreed.t); go('home'); },
  'agree-back'() { S.guest = false; save(); go('login'); },
  'a2hs-off'() { S.a2hsOff = Date.now(); save(); redraw(); },
  async install() { const ev = installEvent; if (!ev) return; installEvent = null; try { ev.prompt(); await ev.userChoice; } catch (e) { /* the phone declined to ask */ } redraw(); },
  'sign-out'() { ask('Sign out?', 'Your rounds and clips stay on this phone, where anyone who uses it can see them. You will need a signal to sign back in.', async () => { await signOut(); S.account = null; S.guest = false; save(); go(cloudOn() ? 'login' : 'home'); }, 'Sign Out'); },
  pcolor(d) { ui.pcolor = ui.pcolor === +d.i ? -1 : +d.i; redraw(); },
  outro() { ui.outro = true; go('film'); },
  async 'outro-done'() { if (cam.recording()) return; stopCount(); ui.outro = false; stayAwake(false); cam.closeCamera(); go('final'); },
  'note-ok'() { ui.note = null; redraw(); },
  // Group Round
  cams() { ui.cams = true; ui.camQR = ''; redraw(); drawInviteCode(); },
  'cams-close'() { ui.cams = false; redraw(); },
  async 'cam-link'() {
    const link = inviteLink(round());
    try { if (navigator.share) { await navigator.share({ title: 'Round Reel', text: 'Join my round as a camera', url: link }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(link); ui.camCopied = true; } catch (e) { ui.camCopied = false; ui.msg = 'The link could not be copied. Show the code instead.'; }
    redraw();
  },
  'join-go'() {
    const inv = pendingInvite(); if (!inv) return go('join');
    let r = S.rounds.find((x) => x.cam && x.cam.rid === inv.rid);
    if (!r) {
      r = newRound({ holes: inv.holes, players: inv.players, teams: !!inv.teams, teamDefs: inv.teams || undefined });
      Object.assign(r, { cam: { rid: inv.rid, owner: inv.owner, course: inv.course }, start: inv.start, started: true, stage: 'play', delay: 0, photos: {}, look: { ...lastLook(), shape: inv.shape } });
      S.rounds.push(r);
    }
    dropInvite(); stopScan(); S.current = r.id; ui.msg = ''; ui.side = false; ui.outro = false; ui.lastClip = null; ui.camShut = false; ui.camPack = null; save(); keepStorage(); go('film');
  },
  'join-drop'() { dropInvite(); redraw(); },
  'join-scan'() { startScan(); },
  'join-paste'() { const el = document.querySelector('[data-joincode]'), inv = readInvite(el && el.value); if (!inv) { ui.msg = 'That is not a Round Reel invite. Ask for the link or the code again.'; return redraw(); } ui.msg = ''; keepInvite(el.value); stopScan(); redraw(); },
  'cam-hole'(d) { const r = round(); if (!r || !r.cam || cam.recording()) return; stopCount(); r.hole = Math.max(0, Math.min(r.holes - 1, r.hole + (+d.d || 0))); change(); },
  async 'cam-send'() {
    const r = round(); if (!r || !r.cam || ui.busy) return;
    ui.busy = 'Getting your clips ready\u2026'; ui.msg = ''; redraw();
    try {
      const list = r.clips.filter((c) => !c.sent).slice(0, CAM_BATCH), files = await camFiles(r, list), pack = { rid: r.id, files, ids: list.map((c) => c.id) };
      if (navigator.canShare && navigator.canShare({ files })) ui.camPack = pack; // the next tap hands them to the phone's share sheet
      else { for (const f of files) saveFile(f); markSent(r, pack.ids); } // no share sheet here: they are saved as files instead
    } catch (e) { ui.msg = 'Those clips could not be read: ' + String(e.message || e); }
    ui.busy = ''; change();
  },
  'cam-share'() {
    const r = round(), pack = ui.camPack; if (!r || !pack || pack.rid !== r.id) return;
    navigator.share({ files: pack.files }).then(() => { markSent(r, pack.ids); ui.camPack = null; change(); if (r.clips.some((c) => !c.sent)) ACT['cam-send'](); })
      .catch((e) => { if (e && e.name === 'AbortError') return; ui.camPack = null; ui.msg = 'Sending did not start. Try again, or send fewer clips at a time.'; redraw(); });
  },
  'cam-resend'() { const r = round(); if (!r || !r.cam) return; r.clips.forEach((c) => { delete c.sent; }); ui.camPack = null; change(); },
  'ask-no'() { ui.ask = null; redraw(); },
  'miss-skip'() { ui.miss = null; ui.missOk = true; ACT.start(); },
  'miss-fix'() { const to = ui.miss && ui.miss[0] ? ui.miss[0].go : 'players'; ui.miss = null; if (to === 'players') { const r = S.draft, i = r.players.findIndex((p) => !(r.photos || {})[p.id] || !(p.nick || p.from || p.known || p.fun)); ui.pabout = lookOf(r).meet && i >= 0 ? i : null; } go(to); },
  async 'ask-yes'() { if (!ui.ask) return; const run = ui.ask.run; ui.ask = null; await run(); change(); },
  sample(d) { playSample(subject(), d.id); },
  'music-on'() { const k = subject().look, m = musicOf(k); k.music = { ...m, on: !m.on }; if (m.on) { preview(null); ui.playing = ''; } ui.musOpen = true; change(); },
  'clean-sound'() { const k = subject().look; k.clean = k.clean === false; change(); },
  'photo-menu'(d) { ui.pmenu = d.id; redraw(); },
  'photo-close'() { ui.pmenu = null; redraw(); },
  'photo-off'(d) { const r = subject(); ui.pmenu = null; if (r && r.photos) delete r.photos[d.id]; change(); },
  'club-del'(d) { delete profile().clubs[d.id]; change(); },
  'music-duck'() { const k = subject().look, m = musicOf(k); k.music = { ...m, duck: m.duck === false }; change(); },
  'music-lift'() { const k = subject().look, m = musicOf(k); k.music = { ...m, lift: !m.lift }; change(); },

  ccarry() { S.draft.custom.carry = S.draft.custom.carry === false; change(); },
  async 'prof-logo-rr'() { try { const b = await (await fetch('icons/icon-512.png')).blob(); profile().logo = await readLogo(b); save(); } catch (e) { ui.msg = 'The logo could not be loaded. Try again when you are online.'; } redraw(); },
  'prof-logo-del'() { delete profile().logo; save(); redraw(); },
  'del-logo'() { const r = subject(); if (r && r.look) r.look.logo = ''; save(); redraw(); },
  'del-bg'(d) { ask('Remove this photo?', 'The photo is taken out of the cards between holes and deleted from Round Reel. It stays in your phone\u2019s own photo library.', async () => { const r = S.draft; r.bgs = (r.bgs || []).filter((x) => x !== d.id); await deleteClip(d.id).catch(() => {}); save(); }, 'Remove'); },
  'crop-cancel'() { ui.crop = null; redraw(); },
  'crop-save'() { if (ui.crop.id === '@me') { profile().photo = saveCrop(); profile().rev = Date.now(); } else if (ui.crop.id.startsWith('@f:')) { const f = friends().find((x) => x.id === ui.crop.id.slice(3)); if (f) { f.photo = saveCrop(); f.rev = Date.now(); } } else { const r = subject(); r.photos = r.photos || {}; r.photos[ui.crop.id] = saveCrop(); } ui.crop = null; change(); },
  'prof-photo-del'() { delete profile().photo; profile().rev = Date.now(); change(); },
  'del-photo'(d) { const r = subject(), i = r.players.findIndex((p) => p.id === d.id); ask('Remove this photo?', 'The photo of ' + (i >= 0 ? pName(r.players[i], i) : 'this player') + ' is taken off this round. It stays in your phone\u2019s own photo library.', async () => { delete r.photos[d.id]; save(); }, 'Remove'); },
  'fr-add'() { ui.fback = ''; const f = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: '' }; friends().push(f); save(); go('settings/players/' + f.id); },
  'fr-edit'(d) { ui.fback = ''; go('settings/players/' + d.id); },
  'fr-done'() {
    const f = friends().find((x) => x.id === ui.fedit), back = !!f && ui.fback === f.id && !!S.draft; ui.fback = '';
    if (f && !f.name.trim() && !f.photo && !f.nick) S.friends = friends().filter((x) => x !== f);
    else if (back && f.name.trim()) seatIn(S.draft, f.id);
    save(); go(back ? 'players' : 'settings/players');
  },
  'fr-photo-del'() { const f = friends().find((x) => x.id === ui.fedit); if (f) { delete f.photo; f.rev = Date.now(); } change(); },
  'fr-del'() { const f = friends().find((x) => x.id === ui.fedit); if (!f) return; ask('Delete this player?', (f.name.trim() || 'This player') + ' is removed from your saved players. Rounds already made keep them.', async () => { S.friends = friends().filter((x) => x !== f); save(); go('settings/players'); }, 'Delete'); },
  'fr-keep'(d) { // a player typed in for one round, saved for the next
    const r = S.draft, p = r && r.players[+d.i]; if (!p || !p.name.trim()) return;
    const f = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: p.name.trim() }; for (const k of ['nick', 'from', 'known', 'fun']) if (p[k]) f[k] = p[k];
    if (p.hcpx != null) f.hcp = p.hcpx; else if (p.hcp != null) f.hcp = p.hcp; if (r.photos && r.photos[p.id]) f.photo = r.photos[p.id];
    friends().push(f); p.fid = f.id; ui.msg = f.name + ' is saved to your players.'; change();
  },
  'add-player'() { ui.padd = !ui.padd; redraw(); },
  'add-blank'() { const r = S.draft, n = r.players.length; ui.padd = false; r.players.push({ id: 'p' + Date.now().toString(36) + n, name: '', team: n % r.teamDefs.length }); change(); },
  // a new saved player made from a round's setup: their profile opens, and Save brings them back into the round
  'fr-new-in'() { const f = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: '' }; friends().push(f); ui.padd = false; ui.fback = f.id; save(); go('settings/players/' + f.id); },
  'del-player'(d) {
    const r = S.draft, i = +d.i, p = r.players[i]; if (!p) return;
    ask('Remove this player?', pName(p, i) + ' is taken out of this round' + (r.photos[p.id] ? ', along with their photo.' : '.'), async () => {
      const at = r.players.indexOf(p); if (at < 0 || r.players.length < 2) return;
      r.players.splice(at, 1); delete r.photos[p.id]; if (r.me === p.id) delete r.me; save();
    }, 'Remove');
  },
  'seg-step'(d) { // a hole moves between this stretch and the next one (the last stretch trades with the one before it)
    const r = S.draft; if (!r || r.format !== 'multi') return; fitSegs(r);
    const i = +d.i, j = i === r.segs.length - 1 ? i - 1 : i + 1, n = +d.d || 0, a = r.segs[i], b = r.segs[j];
    if (!a || !b || a.n + n < 1 || b.n - n < 1) return;
    a.n += n; b.n -= n; change();
  },
  'seg-add'() { // the longest stretch gives up its second half
    const r = S.draft; if (!r || r.format !== 'multi') return; fitSegs(r); if (r.segs.length >= MAX_STRETCHES) return;
    const i = r.segs.reduce((m, x, k) => (x.n > r.segs[m].n ? k : m), 0), x = r.segs[i]; if (x.n < 2) return;
    const half = Math.floor(x.n / 2); x.n -= half; r.segs.splice(i + 1, 0, { format: x.format === 'match' ? 'skins' : 'match', n: half }); fitMulti(r); change();
  },
  'seg-del'(d) { // its holes go to the stretch before it, or to the next one when it is the first
    const r = S.draft; if (!r || r.format !== 'multi') return; fitSegs(r); if (r.segs.length < 2) return;
    const i = +d.i, x = r.segs[i]; if (!x) return; r.segs[i ? i - 1 : 1].n += x.n; r.segs.splice(i, 1); fitMulti(r); change();
  },
  'add-team'() { const r = S.draft, free = ['Green', 'Orange', 'Purple', 'Teal'].find((c) => !r.teamDefs.some((t) => t.color === c)) || 'Gold'; r.teamDefs.push({ name: '', color: free }); change(); },
  'del-team'(d) {
    const r = S.draft, i = +d.i, t = r.teamDefs[i]; if (!t || r.teamDefs.length < 3) return;
    const n = r.players.filter((p) => p.team === i).length;
    ask('Remove this team?', tName(t) + ' is taken out of this round.' + (n ? ' Its ' + (n === 1 ? 'player moves' : n + ' players move') + ' to ' + tName(r.teamDefs[i ? 0 : 1]) + '.' : ''), async () => {
      const at = r.teamDefs.indexOf(t); if (at < 0) return;
      r.teamDefs.splice(at, 1); r.players.forEach((p) => { if (p.team === at) p.team = 0; else if (p.team > at) p.team--; }); save();
    }, 'Remove');
  },
  start() {
    const r = S.draft;
    if (r.teams && r.teamDefs.some((t, i) => !r.players.some((p) => p.team === i))) { ui.msg = 'Every team needs at least one player. Go back a step to fix the teams.'; return redraw(); }
    const gaps = ui.missOk || window.RR_NO_NOTES ? [] : missing(r); ui.missOk = false; // RR_NO_NOTES: the tests film without stopping here
    if (gaps.length) { ui.miss = gaps; return redraw(); } // switched on and not filled in: ask once, and let them skip
    named(r); r.delay = S.lastDelay || 0; r.started = true; r.created = Date.now(); r.look = { ...r.look, tracer: r.look.tracer }; S.rounds.push(r); S.current = r.id;
    delete r.lookPro; if (pro()) S.lastLook = { ...r.look, tracer: false }; // the tracer is off for every new round
    if (desk()) { r.desk = true; r.done = true; r.hole = 0; ui.sel = 0; ui.stab = 'build'; S.draft = null; ui.msg = ''; save(); keepStorage(); return go('studio'); } // nothing is filmed on a computer: videos are uploaded in the Studio
    S.draft = null; ui.msg = ''; save(); keepStorage(); go('film');
  },
  side() { ui.side = !ui.side; ui.pintro = false; if (!ui.side) stopCount(); redraw(); },
  pintro() { if (cam.recording()) return; ui.pintro = !ui.pintro; ui.side = false; ui.pwho = ''; stopCount(); if (ui.pintro && cam.micOnly()) cam.closeCamera(); redraw(); if (ui.pintro && !cam.cameraOpen()) ACT.camera(); },
  'holes-step'(d) { const r = S.draft; if (!r) return; r.holes = Math.max(1, Math.min(18, r.holes + (+d.d || 0))); if (r.contest && r.contest.h >= r.holes) r.contest.h = -1; change(); },
  reopen() { if (cam.recording()) return; stopCount(); const r = round(); r.stage = 'intro'; r.extra = false; ui.side = false; ui.pintro = false; ui.xto = ''; change(); },
  tee() { if (cam.recording()) return; stopCount(); ui.side = false; ui.pintro = false; if (cam.micOnly()) cam.closeCamera(); round().stage = 'play'; change(); },
  async camera() {
    const was = cam.cameraOpen() && !cam.micOnly();
    try { await cam.openCamera(liveVideo, ((round() || {}).look || {}).shape !== 'tall'); if (!was) { stopGlide(); ui.zoom = 1; ui.hwZoom = cam.zoomMax() > 0; } ui.msg = ''; stayAwake(true); } // every start is on the standard lens
    catch (e) { ui.msg = e && e.name === 'NotAllowedError' ? 'Camera access was turned down. Allow the camera for this site in your browser settings, or use Upload Video.' : 'The camera could not start: ' + (e.message || e); }
    redraw();
  },
  async mic() {
    try { await cam.openMic(); ui.msg = ''; stayAwake(true); }
    catch (e) { ui.msg = e && e.name === 'NotAllowedError' ? 'Microphone access was turned down. Allow the microphone for this site in your browser settings.' : 'The microphone could not start: ' + (e.message || e); }
    redraw();
  },
  rec() { toggleRecord(); },
  help(d) { const from = where(); go('settings/help/' + d.id); ui.helpBack = from; },
  'hole-done'() { const r = round(); if (cam.recording()) return; stopCount(); commitHole(r, r.hole); (r.ht = r.ht || {})[r.hole] = Date.now(); r.stage = 'recap'; save(); render(); paint(true); },
  replay() { paint(true); },
  next() { const r = round(); if (cam.recording()) return; stopCount(); ui.side = false; honors(r, r.hole); r.hole++; r.stage = 'play'; save(); render(); },
  finish() { const r = round(); if (cam.recording()) return; stopCount(); ui.side = false; stayAwake(false); r.done = true; save(); cam.closeCamera(); go('final'); },
  resume() { const r = round(); r.done = false; save(); go('film'); },
  'del-clip'(d) {
    if (buildingFrom(round())) return void wait4build();
    ask('Delete this clip?', 'This permanently deletes the clip from this phone and takes it out of the video. It cannot be undone.', async () => {
      const r = round(), vo = (r.vo || {})[d.id]; r.clips = r.clips.filter((c) => c.id !== d.id); await deleteClip(d.id).catch(() => {}); if (vo) { delete r.vo[d.id]; await deleteClip(vo.id).catch(() => {}); } save();
    });
  },

  // A voiceover: the microphone records while the picked clip plays without its sound, so the words can follow the picture.
  async 'vo-rec'() {
    const r = round(), it = r && timeline(r, lookOf(r))[ui.sel]; if (!it) return;
    if (ui.vo) return void stopVoice(true);
    if (buildingFrom(r)) return void wait4build();
    document.querySelectorAll('audio,video').forEach((m) => { try { m.pause(); } catch (e) { /* nothing playing */ } });
    try { await cam.openMic(); cam.startRecording(); } catch (e) { cam.closeCamera(); ui.msg = 'The microphone could not be used. Allow it for Round Reel in the phone\u2019s settings, then try again.'; return redraw(); }
    ui.vo = { rid: r.id, key: partKey(it) }; ui.msg = ''; redraw();
    const v = document.getElementById('clipv'), c = it.k === 'clip' ? r.clips[it.i] : null;
    if (v && c) { v.muted = true; try { v.currentTime = c.a || 0.001; v.play().catch(() => {}); } catch (e) { /* the picture is not ready: the recording carries on */ } }
    clearInterval(voTick); voTick = setInterval(() => {
      if (!ui.vo) return clearInterval(voTick);
      if (view() !== 'studio' || round() !== r) return void stopVoice(false); // left the Studio: the recording is dropped
      if (cam.elapsed() >= VO_SECONDS) return void stopVoice(true);
      const b = document.getElementById('vobtn'); if (b) b.textContent = 'Stop \u00b7 ' + time(cam.elapsed());
    }, 250);
  },
  'vo-del'() {
    const r = round(), it = r && timeline(r, lookOf(r))[ui.sel], key = it && partKey(it), vo = key && (r.vo || {})[key]; if (!vo) return;
    if (buildingFrom(r)) return void wait4build();
    ask('Remove this voiceover?', 'The recording is deleted from this phone. It cannot be undone.', async () => { delete r.vo[key]; await deleteClip(vo.id).catch(() => {}); save(); }, 'Remove');
  },
  export() { ui.hl = false; ui.stab = 'build'; runExport(); },
  async 'yt-copy'(d) {
    const el = document.getElementById('yt-' + d.id), text = el ? el.value : '';
    try { await navigator.clipboard.writeText(text); } catch (e) { try { el.focus(); el.select(); document.execCommand('copy'); } catch (e2) { ui.msg = 'Could not copy. Press and hold the text to copy it.'; return redraw(); } }
    ui.copied = d.id; redraw(); setTimeout(() => { if (ui.copied === d.id) { ui.copied = ''; redraw(); } }, 1800);
  },
  'build-min'() { if (ui.job) ui.job.min = true; redraw(); },
  'build-show'() { if (ui.job) ui.job.min = false; redraw(); },
  'build-open'() { const b = ui.built; ui.built = null; ui.stab = 'build'; if (!b) return redraw(); const r = S.rounds.find((x) => x.id === b.rid); if (!r) return redraw(); S.current = r.id; ui.sel = 0; ui.exp = b.error ? { error: b.error, retry: true } : null; save(); if (view() === 'studio') redraw(); else go('studio'); },
  roster(d) { ui.rosterBack = d.from === 'studio' ? 'studio' : 'film'; ui.pabout = null; ui.pcolor = -1; go('roster'); },
  pabout(d) { ui.pabout = ui.pabout === +d.i ? null : +d.i; ui.pcolor = null; redraw(); },
  'tour-next'() { tourTo(Math.min(TOUR.length - 1, ui.tour + 1)); },
  'tour-back'() { tourTo(Math.max(0, ui.tour - 1)); },
  'tour-done'() { ui.tour = null; const setup = ui.first && !profile().name; try { localStorage.setItem(TOUR_KEY, setup ? 'profile' : '1'); } catch (e) { /* private mode */ } ui.first = false; if (setup) return go('welcome'); if (view() !== 'home') go('home'); else redraw(); },
  'welcome-done'() { const p = profile(); if (!String(p.name || '').trim()) { ui.msg = 'Add your name to continue.'; return redraw(); } try { localStorage.setItem(TOUR_KEY, '1'); } catch (e) { /* private mode */ } ui.msg = ''; save(); go('home'); },
  'tour-start'() { go('home'); tourTo(0); },
  'tips-done'() { try { localStorage.setItem(TIPS_KEY, '1'); } catch (e) { /* private mode */ } redraw(); },
  'tips-more'() { try { localStorage.setItem(TIPS_KEY, '1'); } catch (e) { /* private mode */ } go('settings/tips'); },
  'export-hl'() { ui.hl = true; ui.stab = 'build'; runExport(true); },
  'export-short'() { ui.hl = 'short'; ui.stab = 'build'; runExport('short'); },
  async protect() { await keepStorage(); await measureStorage(); ui.msg = ui.store && ui.store.kept ? '' : 'The phone did not agree yet. On an iPhone, add Round Reel to the Home Screen and open it from there, then try again.'; change(); },
  // Every raw clip of this round, handed to the phone's own share sheet so it can go to Files, Photos or a computer.
  async backup() {
    const r = round(); if (!r || ui.backing) return; ui.backing = true; ui.msg = ''; redraw();
    try {
      const files = [], n = {};
      for (const c of r.clips) {
        const b = await getClip(c.id); if (!b) continue;
        const ext = /mp4/.test(b.type) ? (c.au ? 'm4a' : 'mp4') : /webm/.test(b.type) ? 'webm' : /quicktime/.test(b.type) ? 'mov' : 'mp4';
        const part = c.end ? 'closing' : c.h < 0 ? 'intro' : 'hole' + holeNo(r, c.h); n[part] = (n[part] || 0) + 1;
        files.push(new File([b], `round-reel-${new Date(r.created).toISOString().slice(0, 10)}-${part}-${n[part]}.${ext}`, { type: b.type || 'video/mp4' }));
      }
      if (!files.length) ui.msg = 'There are no clips to back up.';
      else if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files }); r.backed = Date.now(); save(); }
      else { for (const f of files) { const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); await new Promise((ok) => setTimeout(ok, 350)); } r.backed = Date.now(); save(); }
    } catch (e) { if (!e || e.name !== 'AbortError') ui.msg = 'The clips could not be shared from here. Try again, or build the video and save that.'; }
    ui.backing = false; redraw();
  },
  // The same trim for every golf shot in the round, one clip after another. The trims as they were are kept until the Studio is left, so one tap puts them back.
  async 'tight-all'() {
    const r = round(); if (!r || ui.tight && ui.tight.busy) return;
    const shots = r.clips.filter((c) => !c.x && !c.au && c.dur > 6), was = Object.fromEntries(shots.map((c) => [c.id, [c.a, c.b]])), job = (ui.tight = { busy: true, n: 0, of: shots.length, rid: r.id });
    redraw(); let done = 0, cut = 0;
    for (const c of shots) { const len = c.b - c.a; if (await tighten(c)) { done++; cut += Math.max(0, len - (c.b - c.a)); } job.n++; if (ui.tight === job) redraw(); }
    save(); if (ui.tight !== job) return;
    ui.tight = done ? { rid: r.id, was } : null;
    ui.msg = !shots.length ? 'There are no shots long enough to trim.' : !done ? 'The hit could not be heard in these clips. Trim them with the Start and End sliders.' : `Trimmed ${done} of ${shots.length} ${shots.length === 1 ? 'shot' : 'shots'} around the hit${cut >= 1 ? ', ' + time(cut) + ' shorter' : ''}.`;
    redraw();
  },
  'tight-undo'() { const r = round(), t = ui.tight; if (!r || !t || !t.was) return; r.clips.forEach((c) => { const w = t.was[c.id]; if (w) { c.a = w[0]; c.b = Math.min(c.dur, w[1]); } }); ui.tight = null; ui.msg = 'The trims are back as they were.'; change(); },
  async thumb() { try { await makeThumb(); } catch (e) { ui.msg = 'The thumbnail could not be made from this frame. Pick a clip and try again.'; } redraw(); },
  async 'thumb-save'() { try { await navigator.share({ files: [ui.thumb.file] }); } catch (e) { /* closed without saving */ } },
  // Auto trim: the hit is found by its sound in the whole clip, and the clip is cut to a few seconds before it and
  // long enough after it for the ball to come down. A tracer's own stretch of the clip is never cut into.
  async 'trim-hit'() {
    const c = selClip(); if (!c || ui.trimming) return;
    ui.trimming = true; redraw();
    const ok = await tighten(c);
    ui.trimming = false;
    ui.msg = ok ? 'Trimmed to ' + time(c.b - c.a) + ' around the hit. Move the sliders if it cut too much.' : 'The hit could not be heard in this clip. Use the Start and End sliders instead.';
    save(); redraw();
  },
  async share() { try { await navigator.share({ files: [ui.exp.file] }); } catch (e) { /* closed without saving */ } },
};
/** The clip picked in the Studio timeline. */
/** Set Score, in the Edit tab: mark the moment in this shot when the score was made, so the scoreboard changes right then. */
const scoreable = (r, c) => !!(r && c && !r.reel && !c.x && !c.au && !c.pid && !c.after && !c.end && c.h >= 0 && c.h < r.holes && r.scores[c.h]);
function setCard(r, c) {
  if (!scoreable(r, c)) return '';
  const U = units(at(r, c.h)), u = U.find((x) => x.id === shotKey(at(r, c.h), c.who)) || (U.length === 1 ? U[0] : null), n = u ? r.scores[c.h][u.id] : null, on = hasMoment(c);
  const made = n != null ? `${U.length > 1 ? esc(u.name) + ': ' : ''}${n} on hole ${holeNo(r, c.h)}, ${titleCase(resultWord(n, parOf(r, c.h)).toLowerCase())}` : '';
  return `<div class="card pad col"><h2>Set Score</h2>
    <p class="note">${on ? `The scoreboard changes ${(c.sc - c.a).toFixed(1)} seconds into this shot.` : 'Play to the moment the ball drops, pause, then tap Set Score Here.'}${made ? ' ' + made + '.' : ''}</p>
    <div class="row"><button class="btn ${on ? '' : 'primary'} grow" data-act="set-score">${on ? 'Move It Here' : 'Set Score Here'}</button>${on ? '<button class="btn ghost" data-act="set-score-off">Clear</button>' : ''}</div></div>`;
}
const selClip = () => { const r = round(), it = r && timeline(r, lookOf(r))[ui.sel]; return (it && it.k === 'clip' && r.clips[it.i]) || null; };
const lastLook = () => (!pro() ? { ...DEFAULT_LOOK, ...clone((tplById('quick') || { look: QUICK_MATCH_LOOK }).look) } : S.lastLook || window.RR_NO_NOTES ? { ...DEFAULT_LOOK, ...(S.lastLook || {}), tracer: false } : { ...DEFAULT_LOOK, ...clone(((pro() ? proTpl() : tplById('quick')) || { look: pro() ? PRO_MATCH_LOOK : QUICK_MATCH_LOOK }).look) }); // a first round starts on Pro Layout, with everything on; on the Free view, on Quick Start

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
  if (ui.pmenu && ev.target.classList && ev.target.classList.contains('low')) return ACT['photo-close']();
  if (ui.pickNew && ev.target.classList && ev.target.classList.contains('low')) return ACT['new-close'](); // a tap outside the sheet closes it
  const el = ev.target.closest('button,a,[data-go]'); if (!el || el.disabled) return;
  if (el.tagName === 'BUTTON') { tapped = tapKey(el); el.classList.add('lit'); setTimeout(flash, 0); }
  const d = el.dataset, r = subject(), k = r && r.look;
  { const what = proOnly(el, d); if (what) return proNote(what); }
  if (d.go) return go(d.go);
  if (d.act) return ACT[d.act] && ACT[d.act](d);
  if (d.rpar != null || d.rshape) { // the Reel's label, on its setup page or in the Studio
    const t = view() === 'reel' ? S.rdraft : (round() || {}).tag; if (!t) return;
    if (d.rshape) t.shape = d.rshape; else t.par = +d.rpar;
    return change();
  }
  if (d.idea && r === S.draft) { // a video idea sets the format, the sides and the cards in one tap. Tapping the chosen one lets go of it
    if (r.idea === d.idea) dropIdea(r); else { applyIdea(r, d.idea); ui.hcustom = false; fitPlayers(r, ideaOf(r).players, true); ui.padd = false; }
    return change();
  }
  if (d.segf && r.format === 'multi') { fitSegs(r); const x = r.segs[+d.i]; if (x) { x.format = d.segf; fitMulti(r); } return change(); }
  if (d.format) {
    delete r.idea; delete r.ideaWas; r.format = d.format; if (d.format === 'custom' && !r.custom) r.custom = newCustom();
    if (d.format === 'multi') { fitMulti(r); return change(); }
    // team games switch Sides to Teams; leaving one switches back, unless Teams was picked by hand
    if (TEAM_FORMATS.includes(d.format)) { if (!r.teams) { r.teams = true; r.autoTeams = true; r.players.forEach((p, i) => { if (p.team == null || p.team >= r.teamDefs.length) p.team = i % r.teamDefs.length; }); } }
    else if (r.autoTeams) { r.teams = false; r.autoTeams = false; }
    fitPlayers(r, NEEDS[d.format] || 1, true); // the players the game needs are there at once
    return change();
  }
  if (d.cscore) { r.custom.score = d.cscore; return change(); }
  if (d.ccount) { r.custom.count = d.ccount; return change(); }
  if (d.cpoint) { r.custom.points[d.cpoint] = Math.max(-10, Math.min(20, r.custom.points[d.cpoint] + +d.d)); return change(); }
  if (d.holes) { if (d.holes === 'custom') { ui.hcustom = true; if ([9, 18].includes(r.holes)) r.holes = 3; } else { ui.hcustom = false; r.holes = +d.holes; } if (r.contest && r.contest.h >= r.holes) r.contest.h = -1; return change(); }
  if (d.teams) { delete r.idea; delete r.ideaWas; r.teams = d.teams === '1'; r.autoTeams = false; if (r.teams) r.players.forEach((p, i) => { if (p.team == null || p.team >= r.teamDefs.length) p.team = i % r.teamDefs.length; }); return change(); }
  if (d.plan) { const was = pro(); S.plan = d.plan === 'free' ? 'free' : 'pro'; ui.ltab = 'ess';
    const dr = S.draft; // a round being set up moves to Quick Start on Free, and gets its own layout back on Pro
    if (dr && dr.look && was !== pro()) { if (!pro()) { dr.lookPro = dr.look; dr.look = { ...fullLook((tplById('quick') || { look: QUICK_MATCH_LOOK }).look), label: dr.look.label, shape: dr.look.shape, fit: dr.look.fit }; } else if (dr.lookPro) { dr.look = dr.lookPro; delete dr.lookPro; } }
    if (!pro()) S.tdraft = null; imgCache.delete(RR_MARK); save(); return redraw(); }
  if (d.ltab) { ui.ltab = d.ltab; ui.keepScroll = true; return redraw(); }
  if (d.stab) { // the Tracer tab always lands on a shot played on a hole: the next one from here, or the first
    if (d.stab === 'tracer') { const r = round(), T = r ? timeline(r, lookOf(r)) : [], ok = (x) => x.k === 'clip' && !x.replay && traceable(r, r.clips[x.i]); if (T.length && !ok(T[ui.sel] || {})) { let i = T.findIndex((x, n) => n > ui.sel && ok(x)); if (i < 0) i = T.findIndex(ok); if (i >= 0) ui.sel = i; } }
    ui.stab = d.stab; ui.keepScroll = true; return redraw(); }
  if (d.etab) { ui.etab = d.etab; ui.keepScroll = true; return redraw(); }
  if (d.preview) { ui.preview = d.preview; redraw(); if (d.preview === 'recap') paint(true); return; }
  if (d.between) { k.between = d.between; ui.preview = 'recap'; return change(); }
  if (d.fit) { k.fit = d.fit; return change(); }
  if (d.glass) { k.glass = d.glass === '1'; return change(); }
  if (d.capcolor) { k.capColor = d.capcolor; if (view() !== 'studio') ui.preview = 'caption'; return change(); }
  if (d.capcard) { k.capCard = d.capcard === '1'; if (view() !== 'studio') ui.preview = 'caption'; return change(); }
  if (d.meetside) { k.meetSide = d.meetside; ui.preview = 'meet'; return change(); }
  if (d.meetshape) { k.meetShape = d.meetshape; ui.preview = 'meet'; return change(); }
  if ('counter' in d) { k.counter = d.counter; ui.preview = k.counter ? 'count' : 'play'; return change(); }
  if (d.ctype) { r.contest = { h: -1, v: {}, ...(r.contest || {}), type: d.ctype }; ui.preview = 'x-contest'; return change(); }
  if (d.lookToggle && el.getAttribute('aria-disabled') === 'true') { ui.note = { title: 'This Needs an Opponent', text: 'It shows in a match: two players, or two teams. This round has one side.' }; return redraw(); }
  if (d.lookToggle) { k[d.lookToggle] = !(d.lookToggle === 'shotInfo' ? k.shotInfo !== false : d.lookToggle === 'meetPhoto' ? k.meetPhoto !== false : d.lookToggle === 'pops' ? k.pops !== false : k[d.lookToggle]); if (d.lookToggle === 'holeCards') ui.preview = k.holeCards ? 'hole' : 'play'; if (d.lookToggle === 'flyover') ui.preview = k.flyover || k.holeCards ? 'hole' : 'play'; if (['h2h', 'bag', 'stakes', 'contest', 'turn', 'potr', 'outro'].includes(d.lookToggle)) ui.preview = k[d.lookToggle] ? 'x-' + d.lookToggle : 'play'; if (d.lookToggle === 'lower') ui.preview = k.lower ? 'lower' : 'play'; if (d.lookToggle === 'pops') ui.preview = k.pops ? 'pop' : 'play'; if (d.lookToggle === 'status') ui.preview = k.status ? 'status' : 'play'; if (d.lookToggle === 'stats') ui.preview = k.stats ? 'stats' : 'final'; if (d.lookToggle === 'replay') ui.preview = k.replay ? 'replay' : 'play'; if (d.lookToggle === 'captions') ui.preview = k.captions ? 'caption' : 'play'; if (d.lookToggle === 'recap' && k.recap) ui.preview = 'recap'; if (d.lookToggle === 'meet' || d.lookToggle === 'meetPhoto') ui.preview = k.meet ? 'meet' : 'play';
    if (d.lookToggle === 'tracer' && k.tracer) ui.note = { title: 'Keep the Camera Steady', text: 'Put the phone on a tripod or prop it against your bag, behind the golfer and looking down the target line. The line follows the course if the phone moves or zooms, and a still phone gives the cleanest result.', more: 'You add each tracer in the Studio in five steps: impact, landing, apex, flight and speed.' };
    return change(); }
  if (d.lookCardbg) { k.cardBg = d.lookCardbg; ui.preview = 'intro'; return change(); } // shown on the opening card, which is the first plain card in the video
  for (const key of ['shape', 'style', 'card', 'corner', 'theme', 'accent', 'font', 'icon']) {
    const val = d['look' + key[0].toUpperCase() + key.slice(1)];
    if (val) { k[key] = val; if (key === 'font') loadFonts([val]).then(() => paint()); return change(); }
  }
  const pc = Object.keys(d).find((x) => x.startsWith('playerColor-'));
  if (pc) { r.players[+pc.split('-')[1]].color = d[pc]; ui.pcolor = -1; return change(); }
  const tc = Object.keys(d).find((x) => x.startsWith('teamColor-'));
  if (tc) { r.teamDefs[+tc.split('-')[1]].color = d[tc]; return change(); }
  if (d.track) { const m = musicOf(k); r.look.music = { ...m, track: d.track }; return change(); }
  if (d.authmode) { ui.auth.mode = d.authmode; ui.auth.msg = ''; ui.auth.sent = ''; if (ui.recover) ui.recover = null; return redraw(); }
  if (d.tee) { const k = r.course && r.course.card; if (k) applyCourse(r, { ...r.course, holes: k.holes, tees: k.tees }, d.tee, true); return change(); } // only the distances move, so corrected pars stay
  if ('mic' in d && view() === 'settings') { const p = profile(), m = (ui.mics || []).find((x) => x.id === d.mic); p.micId = m ? m.id : ''; p.micName = m ? m.name : ''; cam.setMic(p.micId); return change(); }
  if (d.themePick) { profile().theme = d.themePick; applyTheme(); return change(); }
  if (d.colorsPick) { profile().colors = d.colorsPick; applyTheme(); return change(); }
  if (d.profHoles) { profile().holes = +d.profHoles; return change(); }
  if (d.vtee) { ui.course.viewTee = d.vtee; return redraw(); }
  if (d.trcolor) { r.look.traceColor = d.trcolor; return change(); }
  if (d.trstyle) { r.look.traceStyle = d.trstyle; return change(); }
  if (d.trwidth) { r.look.traceWidth = +d.trwidth; return change(); }
  if (d.hcpmode) { r.hcp = { ...(r.hcp || {}), on: true, mode: d.hcpmode }; return change(); }
  if (d.useTpl === '@scratch') { r.look = fullLook(DEFAULT_LOOK); if (ideaOf(r)) Object.assign(r.look, ideaOf(r).look); loadFonts([r.look.font]).then(() => paint()); return change(); } // every choice back to its plain start, with nothing switched on
  if (d.useTpl) { const t = S.templates.find((x) => x.id === d.useTpl); if (t) { r.look = fullLook(t.look); if (ideaOf(r)) Object.assign(r.look, ideaOf(r).look); if (t.pro) r.look.tracer = !!t.look.tracer; loadFonts([r.look.font]).then(() => paint()); } return change(); }
  if (d.introBg) { k.introBg = d.introBg; ui.preview = 'intro'; return change(); }
  if (d.finalBg) { k.finalBg = d.finalBg; ui.preview = 'final'; return change(); }
  if (d.mlev) { const it = timeline(r, lookOf(r))[ui.sel]; if (it) { r.mlev = r.mlev || {}; r.mlev[partKey(it)] = +d.mlev; } return change(); }
  if (d.who) { r.extra = d.who === 'extra'; if (!r.extra) { r.who = d.who; ui.xto = ''; } return change(); }
  if (d.pwho) { if (cam.recording() || counting()) return; ui.pwho = d.pwho; ui.msg = ''; return redraw(); }
  if (d.lcwho) { const c = lastClip(); if (c && !c.x) { c.who = d.lcwho; r.who = d.lcwho; ui.msg = ''; } ui.fixWho = false; return change(); }
  if (d.tag) { const c = lastClip(); if (c) { const have = (c.note || '').split(', ').filter(Boolean), at = have.indexOf(d.tag); if (at >= 0) have.splice(at, 1); else have.push(d.tag); c.note = have.join(', ').slice(0, 80); if (!c.note) delete c.note; } return change(); }
  if (d.zoomset) { zoomTo(+d.zoomset); el.classList.add('lit'); setTimeout(() => el.classList.remove('lit'), 320); return; } // no redraw, so the picture never blinks
  if (d.nextclub) { const nx = (r.next = r.next || {}); nx.club = nx.club === d.nextclub ? '' : d.nextclub; if (nx.club === 'putter') nx.ft = true; else if (nx.club) nx.ft = false; return change(); } // a putt is measured in feet
  if (d.cdunit) { const c = selClip(); if (c) { if (d.cdunit === 'ft') c.ft = true; else delete c.ft; } return change(); }
  if (d.nextunit) { (r.next = r.next || {}).ft = d.nextunit === 'ft'; return change(); }
  if (d.delay) { r.delay = +d.delay; S.lastDelay = r.delay; return change(); }
  if (d.clipwho) { const it = timeline(r, lookOf(r))[ui.sel]; const c = it && r.clips[it.i]; if (c) { c.x = d.clipwho === 'extra'; delete c.un; if (!c.x) { c.who = d.clipwho; delete c.after; if (c.h < 0) c.h = 0; } else delete c.tr; const i = timeline(r, lookOf(r)).findIndex((x) => x.k === 'clip' && !x.replay && x.id === c.id); if (i >= 0) ui.sel = i; } return change(); }
  if (d.par) { r.pars[r.hole] = +d.par; return change(); }
  if (d.score) { setScore(r, +d.h, d.score, +d.d); return change(); }
  if (d.seat) { // a saved player, or the phone's owner, tapped into or out of the round being set up
    const r = S.draft; if (!r) return;
    const me = d.seat === '@me', src = me ? profile() : friends().find((x) => x.id === d.seat); if (!src) return;
    const at = r.players.findIndex((p) => (me ? p.id === r.me : p.fid === d.seat));
    ui.padd = false;
    if (at >= 0) return redraw(); // already in the round
    if (!seatIn(r, d.seat)) { ui.msg = 'A round holds 12 players.'; return redraw(); }
    return change();
  }
  if (d.sel) { ui.sel = +d.sel; return redraw(); }
});
app.addEventListener('input', (ev) => {
  const el = ev.target, d = el.dataset, r = subject();
  if (d.rtag) { // the Reel's label is redrawn as you type
    const t = view() === 'reel' ? S.rdraft : (round() || {}).tag; if (!t) return;
    const n = Math.round(+el.value) || 0;
    t[d.rtag] = d.rtag === 'hole' ? (n > 0 ? Math.min(18, n) : '') : d.rtag === 'yards' ? (n > 0 ? Math.min(700, n) : '') : el.value.slice(0, d.rtag === 'name' ? 24 : 44);
    if (d.rtag === 'name' && view() !== 'reel' && round().players[0]) round().players[0].name = t.name.trim() || 'Player';
    save(); paint();
  }
  else if (d.prof) { const p = profile(); p.rev = Date.now(); if (d.prof === 'name') p.named = true; if (d.prof === 'course' && el.value !== p.course) { delete p.courseId; delete p.courseWhere; } // typed over: no longer the course that was picked
    p[d.prof] = d.prof === 'hcp' ? (el.value === '' ? '' : Math.max(0, Math.min(54, Math.round(+el.value) || 0))) : el.value; save(); }
  else if (d.fr) { const f = friends().find((x) => x.id === ui.fedit); if (f) { f.rev = Date.now(); f[d.fr] = d.fr === 'hcp' ? (el.value === '' ? '' : Math.max(0, Math.min(54, Math.round(+el.value * 10) / 10 || 0))) : el.value; save(); } }
  else if (d.club) { const p = profile(), n = parseInt(el.value, 10); p.clubs[d.club] = n > 0 ? Math.min(400, n) : 0; save(); } // a club with no distance yet stays in the bag
  else if (d.playerName != null) { r.players[+d.playerName].name = el.value; save(); }
  else if (d.pknown != null) { r.players[+d.pknown].known = el.value; save(); }
  else if (d.pnick != null) { r.players[+d.pnick].nick = el.value; save(); }
  else if (d.pfrom != null) { r.players[+d.pfrom].from = el.value; save(); }
  else if (d.hcpx != null) { const p = r.players[+d.hcpx]; if (el.value === '') { delete p.hcpx; } else { const n = Math.max(0, Math.min(54, Math.round((+el.value || 0) * 10) / 10)); p.hcpx = n; p.hcp = Math.round(n); } save(); }
  else if (d.pfun != null) { r.players[+d.pfun].fun = el.value; save(); }
  else if (d.hcp != null) { const n = Math.max(0, Math.min(54, Math.round(+el.value || 0))); r.players[+d.hcp].hcp = n; save(); }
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
  else if ('thumb' in d) { r.thumb = el.value; save(); }
  else if ('lookLabel' in d) { r.look.label = el.value; save(); paint(); }
  else if (d.lookText) { r.look[d.lookText] = el.value.slice(0, 44); save(); paint(); }
  else if ('xto' in d) { ui.xto = el.value; redraw(); }
  else if (d.rx === 'stakes') { r.stakes = el.value.slice(0, 40); save(); paint(); }
  else if (d.rx === 'contestH') { r.contest = { type: 'ctp', v: {}, ...(r.contest || {}), h: +el.value, auto: false }; save(); if (view() === 'studio') redraw(); else paint(); }
  else if (d.cv) { const n = parseFloat(el.value), c = (r.contest = { type: 'ctp', h: -1, ...(r.contest || {}) }); c.v = c.v || {}; if (n > 0) c.v[d.cv] = Math.min(999, Math.round(n * 10) / 10); else delete c.v[d.cv]; save(); paint(); }
  else if ('hnote' in d) { r.hnotes = r.hnotes || {}; const v = el.value.slice(0, 44); if (v.trim()) r.hnotes[+d.hnote] = v; else delete r.hnotes[+d.hnote]; save(); paint(); }

  else if ('musvol' in d) { r.look.music = { ...musicOf(r.look), vol: +el.value }; save(); }
  else if ('camzoom' in d) { stopGlide(); setZoomNow(+el.value); }
  else if ('helpq' in d) { ui.helpQ = el.value; const list = document.getElementById('helplist'); if (list) list.innerHTML = helpList(); }
  else if ('zoom' in d) { ui.crop.zoom = +el.value; paintCrop(); }
  else if ('nextyd' in d) {
    const n = parseInt(el.value, 10), nx = (r.next = r.next || {}); if (n > 0) nx.yd = Math.min(700, n); else delete nx.yd; delete nx.ft; save(); paint();
    const t = clubTip(r), line = document.getElementById('tipline'); // the suggested club follows the number as it is typed
    app.querySelectorAll('[data-nextclub]').forEach((b) => b.classList.toggle('tip', !!t && t.id === b.dataset.nextclub));
    if (line) { line.textContent = t ? t.text : ''; line.hidden = !t; }
  }
  else if ('cdyd' in d) { const c = selClip(), n = parseInt(el.value, 10); if (c) { if (n > 0) c.yd = Math.min(700, n); else delete c.yd; delete c.ft; save(); paint(); } } // distances are in yards now, so an old one in feet becomes yards when it is retyped
  else if ('cdnote' in d) { const c = selClip(); if (c) { c.note = el.value.slice(0, 80); if (!c.note) delete c.note; save(); } }
  else if ('clipnote' in d) { const c = lastClip(); if (c) { c.note = el.value.slice(0, 80); if (!c.note) delete c.note; save(); } }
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
  if ('clubadd' in d) { if (el.value) { const id = el.value; profile().clubs[id] = 0; change(); const box = document.querySelector(`[data-club="${id}"]`); if (box) box.focus(); } return; } // a club joins the bag, and its distance is asked for next
  if ('cdclub' in d) { const c = selClip(); if (c) { if (el.value) c.club = el.value; else delete c.club; if (c.club === 'putter') c.ft = true; } return change(); }
  if ('start' in d) { // the course's numbers follow the new first hole
    r.start = +el.value || 0; const k = r.course && r.course.card; if (k) applyCourse(r, { ...r.course, holes: k.holes, tees: k.tees }, r.course.teeKey);
    return change();
  }
  if (d.photo && el.files[0]) { ui.pmenu = null; try { await openCrop(d.photo, el.files[0]); } catch (e) { ui.msg = 'That photo could not be read.'; } return redraw(); }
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
  if ('proflogo' in d && el.files[0]) { try { profile().logo = await readLogo(el.files[0]); save(); } catch (e) { ui.msg = 'That picture could not be read.'; } return redraw(); }
  if ('logo' in d && el.files[0]) { try { r.look.logo = await readLogo(el.files[0]); ui.preview = 'play'; save(); } catch (e) { ui.msg = 'That picture could not be read.'; } return change(); }
  if ('bgs' in d && el.files.length) { try { await addBgs(r, [...el.files]); } catch (e) { ui.msg = 'A photo could not be read.'; } return change(); }
  if ('camimport' in d && el.files.length) return importCams([...el.files]);
  if ('import' in d && el.files.length) return importFiles([...el.files]);
  if ('importStudio' in d && el.files.length) return importStudio([...el.files]);
  if ('place' in d && el.value) { const r2 = round(), it = r2 && timeline(r2, lookOf(r2))[ui.sel], c = it && it.k === 'clip' && r2.clips[it.i]; if (c) { placeClip(r2, c, el.value); const i = timeline(r2, lookOf(r2)).findIndex((x) => x.k === 'clip' && !x.replay && x.id === c.id); if (i >= 0) ui.sel = i; ui.vt = null; } return change(); }
  if (d.trim || 'si' in d) redraw();
  // A name is finished when its field is left. If that was a tap into another field, redrawing now would
  // throw away the keyboard, so the redraw waits for the next change.
  if (d.playerName != null || d.teamName != null || d.hcp != null || d.pknown != null || d.pfun != null || d.pnick != null || d.pfrom != null || d.hcpx != null || d.ch) setTimeout(() => { const f = document.activeElement; if (!(f && f.matches && f.matches('input[type=text],input[type=number]'))) redraw(); }, 0);
});
// a fold stays the way it was left, across redraws
app.addEventListener('toggle', (ev) => { const id = ev.target.dataset && ev.target.dataset.fold; if (id) ui.folds[id] = ev.target.open; }, true);
app.addEventListener('click', (ev) => { const lab = ev.target.closest && ev.target.closest('label'); if (!lab) return; const what = proOnly(lab, lab.dataset); if (what) { ev.preventDefault(); proNote(what); } }, true); // a file picker Free leaves out never opens
app.addEventListener('submit', (ev) => { if ('auth' in ev.target.dataset) { ev.preventDefault(); submitAuth(); } });
app.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.dataset && 'courseQ' in ev.target.dataset) { ev.preventDefault(); ev.target.blur(); ACT['course-search'](); } });
app.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'homeq') { ev.preventDefault(); profile().course = ev.target.value; ev.target.blur(); ACT['home-search'](); } });
// drag to move the photo in the cropper
let dragAt = null;
app.addEventListener('pointerdown', (ev) => { if (ev.target.id === 'cropcv') { dragAt = [ev.clientX, ev.clientY]; ev.target.setPointerCapture(ev.pointerId); } });
app.addEventListener('pointermove', (ev) => { if (!dragAt || !ui.crop) return; ui.crop.x += ev.clientX - dragAt[0]; ui.crop.y += ev.clientY - dragAt[1]; dragAt = [ev.clientX, ev.clientY]; paintCrop(); });
app.addEventListener('pointerup', () => { dragAt = null; });
app.addEventListener('pointercancel', () => { dragAt = null; });
// Two fingers on the camera picture zoom the camera, as in the phone's own camera app. The listeners
// sit on the picture itself, so the rest of the page scrolls without waiting on them, and a redraw in
// the middle of a pinch does not cut it off.
let pinch = null;
const spread = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
const canZoom = () => !!document.querySelector('.zooms');
function zoomGestures(frame) {
  frame.addEventListener('touchstart', (ev) => { pinch = ev.touches.length === 2 && canZoom() && [...ev.touches].every((t) => frame.contains(t.target)) ? { d: Math.max(20, spread(ev.touches)), z: ui.zoom || 1 } : null; if (pinch) stopGlide(); }, { passive: true });
  frame.addEventListener('touchmove', (ev) => { if (!pinch || ev.touches.length !== 2) return; if (ev.cancelable) ev.preventDefault(); setZoomNow((pinch.z * spread(ev.touches)) / pinch.d); }, { passive: false });
  for (const n of ['touchend', 'touchcancel']) frame.addEventListener(n, () => { pinch = null; });
  // on a computer, a trackpad pinch (or Ctrl and the wheel) over the picture does the same
  frame.addEventListener('wheel', (ev) => { if (!ev.ctrlKey || !canZoom()) return; ev.preventDefault(); stopGlide(); setZoomNow((ui.zoom || 1) * Math.exp(-ev.deltaY / 150)); }, { passive: false });
}
// The page itself does not zoom. Safari ignores the viewport setting for pinch, so the gesture is stopped here too.
['gesturestart', 'gesturechange'].forEach((n) => document.addEventListener(n, (ev) => ev.preventDefault(), { passive: false }));
window.addEventListener('hashchange', () => { ui.side = false; ui.pintro = false; if (!where().startsWith('settings/help')) { ui.helpQ = ''; ui.helpBack = ''; } if (view() !== 'film') ui.outro = false; ui.msg = ''; ui.ask = null; if (ui.playing) { preview(null); ui.playing = ''; } render(); if (view() === 'home') measureStorage(); if (!['studio', 'studios'].includes(view())) ui.back = ''; });
// the screen lock is dropped when the app goes to the background, so take it again on return
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && cam.cameraOpen()) stayAwake(true); });
window.addEventListener('pagehide', () => { if (!cam.recording()) cam.closeCamera(); });
/*
 * A safety net. If something breaks that nothing else caught, the tap would simply do nothing. A short note says so instead,
 * and the page is drawn again so it is never left half made. Ordinary refusals (a video the browser will not autoplay, a
 * request that was called off) are not faults and stay quiet.
 */
let oopsAt = 0;
const lastOops = { text: '', where: '' }; // the last fault seen, for Report a Problem. It never leaves the phone unless the person sends it
function oops(err) {
  const text = String((err && (err.name + ' ' + err.message)) || err || '');
  if (text) { lastOops.text = text.slice(0, 300); lastOops.where = where(); }
  if (!text || /AbortError|NotAllowedError|ResizeObserver|Script error|play\(\) request|Load failed|Failed to fetch|NetworkError/i.test(text)) return;
  if (Date.now() - oopsAt < 4000) return; oopsAt = Date.now();
  let el = document.getElementById('oops');
  if (!el) { el = document.createElement('div'); el.id = 'oops'; el.setAttribute('role', 'status'); el.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(88px + env(safe-area-inset-bottom));z-index:99;padding:12px 14px;border-radius:12px;background:#13231C;color:#fff;font:500 15px/1.35 Barlow,system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);text-align:center'; document.body.appendChild(el); }
  el.textContent = 'That did not work. Try it again, and if it keeps happening, close the app and open it again.'; el.hidden = false;
  clearTimeout(oops.t); oops.t = setTimeout(() => { el.hidden = true; }, 6000);
  if (!ui.job || !ui.job.running) { try { redraw(); } catch (e) { /* the note is up either way */ } }
}
window.addEventListener('error', (ev) => { if (ev.error) oops(ev.error); });
window.addEventListener('unhandledrejection', (ev) => oops(ev.reason));

loadFonts().then(() => paint());
frontDoor();
sceneReady.then(() => paint());
applyTheme();
cam.setMic(profile().micId);
if (view() === 'join' && where() !== 'join') keepInvite(where());
try { const seen = localStorage.getItem(TOUR_KEY); if (!seen) { ui.tour = 0; ui.first = true; } else if (seen === 'profile' && !profile().name) setTimeout(() => go('welcome'), 0); } catch (e) { /* private mode: no tour, nothing to remember it by */ }
if (S.mended && Date.now() - S.mended < 10000) ui.msg = 'Some saved data on this phone could not be read and was set aside. Everything else is here.';
{ const rec = cloudOn() ? readRecovery(location.hash) : null; // the link from a password reset email
  if (rec) { ui.recover = rec; ui.auth = { mode: rec.expired ? 'forgot' : 'in', name: '', email: '', pw: '', msg: rec.expired ? 'That link has expired. Ask for a new one.' : '' }; history.replaceState(null, '', location.pathname + '#login'); } }
// Round Reel open in two tabs: the tab that did not make the change loads it, so an older copy is never saved over a newer one.
window.addEventListener('storage', (ev) => {
  if (ev.key !== 'round-reel-v1' || ev.newValue == null) return;
  if (cam.recording() || (ui.job && ui.job.running)) { ui.msg = 'Round Reel is open in another tab. Close the other tab so nothing you do here is lost.'; return redraw(); }
  let last = 0; try { last = +sessionStorage.getItem('round-reel-synced') || 0; sessionStorage.setItem('round-reel-synced', String(Date.now())); } catch (e) { /* no session storage */ }
  if (Date.now() - last < 5000) { ui.msg = 'Round Reel is open in another tab. Close the other tab so nothing you do here is lost.'; return redraw(); } // never two tabs reloading each other in turn
  location.reload();
});
measureStorage();
rescueTake().catch(() => {}).then(() => sweepParts()).then((n) => { if (n) measureStorage(); }).catch(() => {}); // pieces of a recording that was cut off before it was saved
render();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
