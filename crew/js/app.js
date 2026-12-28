// The Crew workspace of Round Reel: plan a golf shoot, then log it while you film.
// One page, no build step. Everything is saved on this phone first.
import { RESULTS, JOBS, liveEntries, holeState, scoreName, standing, eventPoints, unitsOf, describe, toCSV } from './scoring.js';
import { FORMATS, SCORE_KINDS, COUNT_KINDS, RULE_GROUPS, PERSON_TYPES, CREW_JOBS, TASK_PHASES, rulesFor, rulesOf, segmentsOf, segmentForHole, segmentName, playedHoles, holesLabel } from './formats.js';
import { makeEntry, makeVoid, newId } from './log.js';
import { createStore, blankEvent, sampleEvent } from './store.js';

const COURSE_API = 'https://api.opengolfapi.org/v1';
const STEPS = ['Basics', 'Players', 'Format', 'Teams', 'Crew', 'Rules'];
const store = createStore(window.localStorage);
const app = document.getElementById('crew');

const ui = {
  route: 'home', eventId: null, groupId: null, job: 'Scorer', hole: 1,
  unitId: null, hitBy: null, result: null, yards: '', note: '',
  cam: 'Camera A', spot: 'With Players',
  draft: null, step: 0, confirmDelete: false, toast: '', filterGroup: 'all', filterJob: 'all', cameFrom: 'home',
  course: { q: '', busy: false, results: null, holes: null, error: '' },
  peopleType: 'All', peopleQ: '', person: null, pickQ: '', quick: { name: '', phone: '', email: '' },
  newRule: '', newTask: { text: '', phase: 'Before', job: 'Event lead' },
};

const esc = (v) => String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clockText = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
const TEAM_COLORS = ['blue', 'red', 'gold', 'violet', 'teal', 'gray'];
function teamClass(team, teams) {
  if (!team) return 'c-team-none';
  const known = { blue: 'blue', red: 'red', gold: 'gold', yellow: 'gold', purple: 'violet', green: 'teal' }[team.toLowerCase()];
  if (known) return 'c-team-' + known;
  const i = (teams || []).indexOf(team);
  return 'c-team-' + TEAM_COLORS[(i < 0 ? 5 : i) % TEAM_COLORS.length];
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
const dateText = (iso) => {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
};
const telHref = (phone) => phone.replace(/[^\d+]/g, '');

// Small building blocks, so every screen looks the same.
const check = (on, act, attrs, label, sub) => `<button class="c-check" role="checkbox" aria-checked="${!!on}" data-act="${act}" ${attrs || ''}><span class="c-box" aria-hidden="true"></span><span class="c-grow"><span class="c-check-label">${label}</span>${sub ? `<span class="c-muted c-small c-block">${sub}</span>` : ''}</span></button>`;
const select = (field, attrs, options, current, label) => `<select data-field="${field}" ${attrs || ''} aria-label="${esc(label || field)}">${options.map(([v, text]) => `<option value="${esc(v)}" ${String(v) === String(current) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
const picks = (act, options, current, cols) => `<div class="c-grid${cols || 2}">${options.map(([v, text]) => `<button class="c-pick" data-act="${act}" data-v="${esc(v)}" aria-pressed="${String(v) === String(current)}">${esc(text)}</button>`).join('')}</div>`;
const topBar = (back, title, right) => `<div class="c-bar c-noprint"><button class="c-btn c-quiet" data-act="${back}">Back</button><span class="c-title">${esc(title)}</span>${right || '<span style="width: 56px"></span>'}</div>`;

// Light, dark and the color set are the ones chosen in Round Reel, so both workspaces always match.
const RR_KEY = 'round-reel-v1';
const WS_KEY = 'round-reel-workspace';
const COLOR_SETS = ['green', 'blue', 'red', 'greenred', 'white', 'navy'];
function rrProfile() {
  try { return (JSON.parse(localStorage.getItem(RR_KEY) || 'null') || {}).profile || {}; } catch (e) { return {}; }
}
function setRRTheme(theme) {
  try {
    const state = JSON.parse(localStorage.getItem(RR_KEY) || 'null') || {};
    state.profile = { ...(state.profile || {}), theme };
    localStorage.setItem(RR_KEY, JSON.stringify(state));
  } catch (e) { /* private mode: the choice lasts until the page closes */ }
  ui.theme = theme;
}
const themePref = () => ui.theme || rrProfile().theme || 'auto';
function applyTheme() {
  const pref = themePref();
  const dark = pref === 'dark' || (pref === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const colors = rrProfile().colors;
  document.documentElement.dataset.colors = COLOR_SETS.includes(colors) ? colors : 'green';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0E1512' : '#FFFFFF');
}
/** The switch between the two workspaces. The choice is remembered, so the app opens where you left it. */
const workspaceSwitch = () => `<span class="c-ws" role="group" aria-label="Workspace"><a href="../" data-ws="phone">Phone</a><span aria-current="true">Crew</span></span>`;

function toast(text) {
  ui.toast = text;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { ui.toast = ''; render(); }, 2600);
}

function go(route, patch = {}) {
  Object.assign(ui, patch, { route, confirmDelete: false });
  render();
  window.scrollTo(0, 0);
}

const currentEvent = () => store.event(ui.eventId);
const currentGroup = (ev) => (ev ? ev.groups.find((g) => g.id === ui.groupId) || null : null);
const groupPlayers = (ev, group) => group.playerIds.map((id) => ev.players.find((p) => p.id === id)).filter(Boolean);
function currentHole(ev) {
  const holes = playedHoles(ev);
  return holes.find((h) => h.n === ui.hole) || holes[0];
}

function ctx(ev, job) {
  return { eventId: ev.id, groupId: ui.groupId, hole: ui.hole, job: job || ui.job, by: store.settings.name, device: store.settings.device };
}
function add(ev, fields, job) {
  const ok = store.addEntry(makeEntry(fields, ctx(ev, job)));
  if (!ok) toast('Could not save. This phone is out of storage.');
  return ok;
}
function remember() {
  store.setSettings({ last: { eventId: ui.eventId, groupId: ui.groupId, job: ui.job, hole: ui.hole } });
}
const formatLine = (ev) => {
  const segs = segmentsOf(ev);
  return segs.length === 1 ? segmentName(ev, segs[0]) : segs.map((s) => `${segmentName(ev, s)} (${s.from === s.to ? s.from : s.from + ' to ' + s.to})`).join(', ');
};

// ---------- home ----------

function homeView() {
  const events = store.events();
  const list = events.length
    ? events.map((ev) => `<button class="c-card c-tile" data-act="open" data-id="${ev.id}">
        <span class="c-tile-title">${esc(ev.name || 'Untitled event')}</span>
        <span class="c-muted c-small c-block">${esc([dateText(ev.date), ev.course].filter(Boolean).join('. ') || 'No date or course yet')}</span>
        <span class="c-muted c-small c-block">${plural(ev.players.length, 'player')}, ${plural(ev.groups.length, 'group')}. ${esc(formatLine(ev))}</span>
      </button>`).join('')
    : '<p class="c-muted">No events yet. Start a new one, or load the sample to look around.</p>';
  return `
    <div class="c-bar"><h1 class="c-brand">ROUND<b>REEL</b></h1>${workspaceSwitch()}<button class="c-gear" data-act="settings" aria-label="Settings"><svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg></button></div>
    <p class="c-muted">Plan the shoot, then log shots, notes, cameras and audio while you film. Everything saves on this phone, with or without signal.</p>
    <button class="c-btn c-primary c-big" data-act="new">New Event</button>
    <h2>Events</h2>
    ${list}
    <div class="c-grid2">
      <button class="c-btn" data-act="people">People (${store.people().length})</button>
      <button class="c-btn" data-act="sample">Load the Sample</button>
    </div>`;
}

// ---------- people ----------

function contactLinks(p) {
  const links = [];
  if (p.phone) links.push(`<a class="c-btn c-small-btn" href="tel:${esc(telHref(p.phone))}">Call</a>`, `<a class="c-btn c-small-btn" href="sms:${esc(telHref(p.phone))}">Text</a>`);
  if (p.email) links.push(`<a class="c-btn c-small-btn" href="mailto:${esc(p.email)}">Email</a>`);
  return links.join('');
}

function peopleView() {
  const all = store.people();
  const q = ui.peopleQ.trim().toLowerCase();
  const shown = all.filter((p) => (ui.peopleType === 'All' || p.type === ui.peopleType) && (!q || p.name.toLowerCase().includes(q)));
  const count = (t) => (t === 'All' ? all.length : all.filter((p) => p.type === t).length);
  return `
    ${topBar('home', 'People')}
    <p class="c-muted">Add someone once, then pull them into any event as a player or crew member.</p>
    <button class="c-btn c-primary" data-act="person-new">Add a Person</button>
    <div class="c-chips" role="group" aria-label="Show">${['All', ...PERSON_TYPES].map((t) => `<button class="c-chip" data-act="people-type" data-v="${t}" aria-pressed="${ui.peopleType === t}">${t === 'All' ? 'All' : t + 's'} ${count(t)}</button>`).join('')}</div>
    ${all.length > 8 ? `<input type="search" data-field="people-q" value="${esc(ui.peopleQ)}" placeholder="Search by name" aria-label="Search people">` : ''}
    <div class="c-stack" id="people-list">${peopleRows(shown, all.length)}</div>`;
}
function peopleRows(shown, total) {
  if (!shown.length) return `<p class="c-muted">${total ? 'Nobody matches.' : 'Nobody here yet. Add the people you film and play with.'}</p>`;
  return shown.map((p) => `<div class="c-card c-person">
      <div class="c-row"><span class="c-grow"><strong>${esc(p.name)}</strong>${p.me ? ' <span class="c-muted c-small">(you)</span>' : ''}<span class="c-muted c-small c-block">${esc([p.type, p.role].filter(Boolean).join(', '))}</span></span>
        <button class="c-btn c-quiet" data-act="person-edit" data-id="${p.id}">Edit</button></div>
      ${p.phone || p.email ? `<span class="c-muted c-small">${esc([p.phone, p.email].filter(Boolean).join('  \u00b7  '))}</span><div class="c-row c-wrap">${contactLinks(p)}</div>` : ''}
    </div>`).join('');
}

function personView() {
  const p = ui.person;
  const roleLabel = { Player: 'Handicap or home course', Crew: 'Usual job', Vendor: 'Company and what they provide', Other: 'Role' }[p.type];
  return `
    ${topBar('person-cancel', p.isNew ? 'Add a Person' : 'Edit Person')}
    <label class="c-field">Name<input type="text" data-field="p-name" value="${esc(p.name)}" autocapitalize="words" autocomplete="off"></label>
    <div class="c-stack"><span class="c-label">Type</span>${picks('p-type', PERSON_TYPES.map((t) => [t, t]), p.type, 4)}</div>
    <label class="c-field">Phone<input type="tel" inputmode="tel" data-field="p-phone" value="${esc(p.phone)}" autocomplete="off"></label>
    <label class="c-field">Email<input type="email" inputmode="email" data-field="p-email" value="${esc(p.email)}" autocapitalize="none" autocomplete="off"></label>
    <label class="c-field">${roleLabel}<input type="text" data-field="p-role" value="${esc(p.role)}"></label>
    <label class="c-field">Notes<textarea data-field="p-notes" style="min-height: 80px">${esc(p.notes)}</textarea></label>
    <button class="c-btn c-primary c-big" data-act="person-save">Save</button>
    ${p.isNew ? '' : `<button class="c-btn c-danger" data-act="person-delete">${ui.confirmDelete ? 'Tap Again to Remove Them' : 'Remove From My People'}</button>`}`;
}

// ---------- event setup ----------

function draftFrom(ev, isNew) {
  const copy = JSON.parse(JSON.stringify(ev));
  const groupIndex = (id) => copy.groups.findIndex((g) => g.playerIds.includes(id));
  const mode = copy.play.start === 1 && copy.play.count === copy.holes.length ? 'all' : copy.play.start === 1 && copy.play.count === 9 ? 'front' : copy.play.start === 10 && copy.play.count === 9 ? 'back' : 'custom';
  return {
    ...copy, isNew, mode,
    players: copy.players.map((p) => ({ ...p, g: groupIndex(p.id) })),
    teamsOn: isNew ? true : copy.players.some((p) => p.team),
    teams: copy.teams.length ? copy.teams : ['Blue', 'Red'],
    groups: copy.groups.map((g) => ({ id: g.id, name: g.name, tee: g.tee })),
    crew: copy.crew.map((c) => ({ ...c, g: copy.groups.findIndex((g) => g.id === c.groupId) })),
    multi: copy.segments.length > 1,
    perGroup: Math.max(2, Math.min(4, ...copy.groups.map((g) => g.playerIds.length).filter(Boolean), 4)),
  };
}

function draftAsEvent(d) {
  // Enough of an event for the format helpers to work on a draft.
  return { holes: d.holes, play: draftPlay(d), segments: d.multi ? d.segments : [{ ...d.segments[0], count: 99 }], custom: d.custom, rules: d.rules, customRules: d.customRules };
}
function draftPlay(d) {
  const len = d.holes.length;
  if (d.mode === 'all') return { start: 1, count: len };
  if (d.mode === 'front') return { start: 1, count: Math.min(9, len) };
  if (d.mode === 'back') return { start: Math.min(10, len), count: Math.min(9, len - Math.min(10, len) + 1) };
  const start = Math.min(len, Math.max(1, parseInt(d.play.start, 10) || 1));
  return { start, count: Math.min(len - start + 1, Math.max(1, parseInt(d.play.count, 10) || 1)) };
}

/** Puts a newly added player in the first group with room, on the team with fewest players in that group. */
function seat(d, player) {
  let g = d.groups.findIndex((_, i) => d.players.filter((p) => p.g === i).length < d.perGroup);
  if (g < 0) { d.groups.push({ id: null, name: 'Group ' + (d.groups.length + 1), tee: '' }); g = d.groups.length - 1; }
  player.g = g;
  if (d.teamsOn && d.teams.length) {
    const mates = d.players.filter((p) => p.g === g);
    player.team = d.teams.slice().sort((a, b) => mates.filter((p) => p.team === a).length - mates.filter((p) => p.team === b).length)[0];
  }
  d.players.push(player);
}
function fillGroups(d) {
  const need = Math.max(1, Math.ceil(d.players.length / d.perGroup));
  while (d.groups.length < need) d.groups.push({ id: null, name: 'Group ' + (d.groups.length + 1), tee: '' });
  d.players.forEach((p, i) => { p.g = Math.floor(i / d.perGroup); });
}
function fillTeams(d) {
  const teams = d.teams.filter((t) => t.trim());
  if (!teams.length) return;
  d.groups.forEach((_, g) => {
    const mates = d.players.filter((p) => p.g === g);
    mates.forEach((p, i) => { p.team = teams[Math.min(teams.length - 1, Math.floor((i * teams.length) / mates.length))]; });
  });
  d.players.filter((p) => p.g < 0).forEach((p, i) => { p.team = teams[i % teams.length]; });
}

function stepBasics(d) {
  const c = ui.course;
  let found = '';
  if (c.error) found = `<p class="c-small" style="color: var(--danger)">${esc(c.error)}</p>`;
  else if (c.busy) found = '<p class="c-muted c-small">Looking...</p>';
  else if (c.holes) found = `<p class="c-small">Pick the tees you are playing:</p><div class="c-row c-wrap">${c.holes.tees.map((t) => `<button class="c-btn" data-act="course-tees" data-tee="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  else if (c.results) {
    found = c.results.length
      ? c.results.map((r) => `<button class="c-btn c-block c-left" data-act="course-pick" data-id="${esc(r.id)}">${esc(r.name)}, ${esc(r.city)}, ${esc(r.state)}</button>`).join('')
      : '<p class="c-muted c-small">No course found with that name. You can type the details in yourself.</p>';
  }
  const play = draftPlay(d);
  const holes = d.holes.map((h, i) => `
    <span class="c-label">${h.n}</span>
    <input type="number" inputmode="numeric" min="3" max="6" aria-label="Hole ${h.n} par" data-field="hole-par" data-i="${i}" value="${esc(h.par)}">
    <input type="number" inputmode="numeric" min="1" aria-label="Hole ${h.n} yards" data-field="hole-yards" data-i="${i}" value="${esc(h.yards === null ? '' : h.yards)}" placeholder="yards">`).join('');
  return `
    <label class="c-field">Event name<input type="text" data-field="name" value="${esc(d.name)}" placeholder="Blue v Red at Edgebrook"></label>
    <label class="c-field">Date<input type="date" data-field="date" value="${esc(d.date)}"></label>
    <div class="c-card c-stack">
      <label class="c-field">Course<input type="text" data-field="course" value="${esc(d.course)}" placeholder="Course name"></label>
      <div class="c-row">
        <input type="search" class="c-grow" data-field="course-q" value="${esc(c.q)}" placeholder="Find a course to fill in pars and yards" aria-label="Find a course">
        <button class="c-btn" data-act="course-search">Find</button>
      </div>
      ${found}
      <label class="c-field">Tees<input type="text" data-field="tees" value="${esc(d.tees)}" placeholder="White"></label>
      <details><summary>Pars and yards, hole by hole</summary>
        <div class="c-holes-edit"><span class="c-label">Hole</span><span class="c-label">Par</span><span class="c-label">Yards</span>${holes}</div>
        <p class="c-muted c-small">Course data &copy; OpenStreetMap contributors (ODbL) via OpenGolfAPI.</p>
      </details>
    </div>
    <div class="c-stack"><span class="c-label">Holes you are playing</span>
      ${picks('play-mode', [['all', '18 Holes'], ['front', 'Front 9'], ['back', 'Back 9'], ['custom', 'Custom']], d.mode, 4)}
      ${d.mode === 'custom' ? `<div class="c-row">
        <label class="c-field c-grow">Start on hole<input type="number" inputmode="numeric" min="1" max="${d.holes.length}" data-field="play-start" value="${esc(d.play.start)}"></label>
        <label class="c-field c-grow">How many holes<input type="number" inputmode="numeric" min="1" max="${d.holes.length}" data-field="play-count" value="${esc(d.play.count)}"></label></div>` : ''}
      <p class="c-muted c-small" id="play-note">${plural(play.count, 'hole')}, ${play.count === 1 ? 'hole ' + play.start : 'holes ' + play.start + ' to ' + (play.start + play.count - 1)}.</p>
    </div>`;
}

function stepPlayers(d) {
  const q = ui.pickQ.trim().toLowerCase();
  const people = store.people().filter((p) => p.type === 'Player' || d.players.some((x) => x.personId === p.id));
  const shown = people.filter((p) => !q || p.name.toLowerCase().includes(q));
  const guests = d.players.filter((p) => !p.personId || !store.person(p.personId));
  return `
    <div class="c-count-line"><span class="c-count">${d.players.length}</span><span>${d.players.length === 1 ? 'player' : 'players'} in this event</span></div>
    <div class="c-stack"><span class="c-label">From your people</span>
      ${people.length > 8 ? `<input type="search" data-field="pick-q" value="${esc(ui.pickQ)}" placeholder="Search players" aria-label="Search players">` : ''}
      <div class="c-stack" id="pick-list">${shown.length ? shown.map((p) => check(d.players.some((x) => x.personId === p.id), 'toggle-player', `data-id="${p.id}"`, esc(p.name), esc(p.role))).join('') : `<p class="c-muted c-small">${people.length ? 'Nobody matches.' : 'No saved players yet. Add the first one below and they will be here next time.'}</p>`}</div>
    </div>
    ${guests.length ? `<div class="c-stack"><span class="c-label">Only in this event</span>${guests.map((p) => `<div class="c-row c-line"><span class="c-grow">${esc(p.name)}</span><button class="c-btn c-quiet" data-act="remove-player" data-id="${p.id}">Remove</button></div>`).join('')}</div>` : ''}
    ${quickAdd('player', 'Add a New Player', 'They are saved to your people, so next time it is one tap.')}`;
}

function quickAdd(kind, title, hint) {
  const k = ui.quick;
  return `<div class="c-card c-stack"><strong>${title}</strong>
      <input type="text" data-field="quick-name" value="${esc(k.name)}" placeholder="Name" aria-label="Name" autocapitalize="words" autocomplete="off" enterkeyhint="done">
      <div class="c-row"><input type="tel" inputmode="tel" class="c-grow" data-field="quick-phone" value="${esc(k.phone)}" placeholder="Phone (optional)" aria-label="Phone" autocomplete="off">
      <input type="email" inputmode="email" class="c-grow" data-field="quick-email" value="${esc(k.email)}" placeholder="Email (optional)" aria-label="Email" autocapitalize="none" autocomplete="off"></div>
      <button class="c-btn c-primary" data-act="quick-add" data-kind="${kind}">Add</button>
      <p class="c-muted c-small">${hint}</p></div>`;
}

function segmentCard(d, s, i, ev) {
  const base = FORMATS.find((f) => f.id === s.format) || FORMATS[1];
  const r = rulesFor(ev, s);
  const resolved = segmentsOf(ev)[i];
  const scoreOptions = [['', `Usual way (${SCORE_KINDS.find((k) => k.id === base.score).name.toLowerCase()})`], ...SCORE_KINDS.filter((k) => k.id !== base.score).map((k) => [k.id, k.name])];
  return `<div class="c-card c-stack">
      ${d.multi ? `<div class="c-row"><strong class="c-grow">${resolved ? holesLabel(resolved) : 'No holes left for this one'}</strong>${d.segments.length > 1 ? `<button class="c-btn c-quiet" data-act="seg-remove" data-i="${i}">Remove</button>` : ''}</div>` : ''}
      <label class="c-field">Format${select('seg-format', `data-i="${i}"`, FORMATS.map((f) => [f.id, f.name]), s.format, 'Format')}</label>
      <p class="c-muted c-small">${esc(r.note)}</p>
      ${base.id === 'custom' ? '' : `<label class="c-field">Scored by${select('seg-score', `data-i="${i}"`, scoreOptions, s.score || '', 'Scored by')}</label>`}
      ${d.multi && i < d.segments.length - 1 ? `<div class="c-row"><span class="c-grow"><span class="c-label">How many holes</span></span>
        <button class="c-step" data-act="seg-count" data-i="${i}" data-d="-1" aria-label="One hole fewer">-</button><span class="c-num">${resolved ? resolved.count : 0}</span>
        <button class="c-step" data-act="seg-count" data-i="${i}" data-d="1" aria-label="One hole more">+</button></div>` : ''}
      ${d.multi && i === d.segments.length - 1 && d.segments.length > 1 ? '<p class="c-muted c-small">The last format takes whatever holes are left.</p>' : ''}
    </div>`;
}

function stepFormat(d) {
  const ev = draftAsEvent(d);
  const list = d.multi ? d.segments : d.segments.slice(0, 1);
  const c = d.custom;
  const usesCustom = list.some((s) => s.format === 'custom');
  const pointRow = (key, label) => `<label class="c-field">${label}<input type="number" inputmode="numeric" data-field="custom-pts" data-k="${key}" value="${esc(c.points[key])}"></label>`;
  return `
    ${picks('multi', [['0', 'One Format'], ['1', 'Several Formats']], d.multi ? '1' : '0', 2)}
    ${d.multi ? '<p class="c-muted c-small">Ryder Cup style. Split the round into stretches of holes and give each its own format, such as a scramble for three holes, then alternate shot, then singles.</p>' : ''}
    ${list.map((s, i) => segmentCard(d, s, i, ev)).join('')}
    ${d.multi ? '<button class="c-btn" data-act="seg-add">Add Another Format</button>' : ''}
    ${usesCustom ? `<div class="c-card c-stack"><strong>Your Custom Game</strong>
      <label class="c-field">Name<input type="text" data-field="custom-name" value="${esc(c.name)}"></label>
      <div class="c-stack"><span class="c-label">How a hole is scored</span>${picks('custom-score', SCORE_KINDS.map((k) => [k.id, k.name]), c.score, 2)}<p class="c-muted c-small">${SCORE_KINDS.find((k) => k.id === c.score).note}</p></div>
      <div class="c-stack"><span class="c-label">How a team counts</span>${picks('custom-count', COUNT_KINDS.map((k) => [k.id, k.name]), c.count, 3)}<p class="c-muted c-small">${COUNT_KINDS.find((k) => k.id === c.count).note}</p></div>
      ${c.score === 'skins' ? check(c.carry !== false, 'custom-carry', '', 'Tied holes carry over', 'The skin moves to the next hole.') : ''}
      ${c.score === 'points' ? `<span class="c-label">Points for each score</span><div class="c-grid3">${pointRow('albatross', 'Albatross')}${pointRow('eagle', 'Eagle')}${pointRow('birdie', 'Birdie')}${pointRow('par', 'Par')}${pointRow('bogey', 'Bogey')}${pointRow('double', 'Double +')}</div>` : ''}
    </div>` : ''}
    <div class="c-card c-stack">
      ${check(d.stakes.on, 'stakes-on', '', 'Something is on the line', 'Money, lunch, bragging rights. It shows on the day overview.')}
      ${d.stakes.on ? `<input type="text" data-field="stakes-text" value="${esc(d.stakes.text)}" placeholder="Losers buy lunch, or $20 a man" aria-label="What is on the line">` : ''}
    </div>
    <p class="c-muted c-small">Advantages such as strokes, forward tees and mulligans are under Rules.</p>`;
}

function stepTeams(d) {
  const ev = draftAsEvent(d);
  const teamBall = (d.multi ? d.segments : d.segments.slice(0, 1)).some((s) => rulesFor(ev, s).ball === 'team');
  const teams = d.teams.filter((t) => t.trim());
  const groupOptions = [...d.groups.map((g, i) => [i, g.name || 'Group ' + (i + 1)]), [-1, 'Not placed']];
  const teamOptions = [...teams.map((t) => [t, t]), ['', 'No team']];
  if (!d.players.length) return '<p class="c-muted">Add players first, then come back to put them in teams and groups.</p>';
  return `
    ${picks('teams-on', [['1', 'Teams'], ['0', 'Everyone for Themselves']], d.teamsOn ? '1' : '0', 2)}
    ${teamBall && !d.teamsOn ? '<p class="c-note">The format you picked is played with one ball per team, so it needs teams.</p>' : ''}
    ${d.teamsOn ? `<div class="c-card c-stack"><strong>Teams</strong>
      ${d.teams.map((t, i) => `<div class="c-row"><span class="c-dot ${teamClass(t.trim() || 'x', teams)}" aria-hidden="true"></span><input type="text" class="c-grow" data-field="team-name" data-i="${i}" value="${esc(t)}" aria-label="Team ${i + 1} name">${d.teams.length > 2 ? `<button class="c-btn c-quiet" data-act="team-remove" data-i="${i}">Remove</button>` : ''}</div>`).join('')}
      <div class="c-row c-wrap"><button class="c-btn" data-act="team-add">Add a Team</button><button class="c-btn" data-act="teams-fill">Split Teams Evenly</button>
      ${d.groups.length > 1 ? '<button class="c-btn" data-act="teams-by-group">Each Group Is a Team</button>' : ''}</div></div>` : ''}
    <div class="c-card c-stack"><strong>Groups</strong>
      <div class="c-stack"><span class="c-label">Players in each group</span>${picks('per-group', [[2, '2'], [3, '3'], [4, '4']], d.perGroup, 3)}</div>
      <button class="c-btn" data-act="groups-fill">Fill Groups in Order</button>
      ${d.groups.map((g, i) => `<div class="c-row"><input type="text" class="c-grow" data-field="group-name" data-i="${i}" value="${esc(g.name)}" aria-label="Group ${i + 1} name">
        <input type="text" style="flex: 0 0 112px" data-field="group-tee" data-i="${i}" value="${esc(g.tee)}" placeholder="Tee time" aria-label="Group ${i + 1} tee time"></div>`).join('')}
      <button class="c-btn" data-act="add-group">Add a Group</button>
    </div>
    <div class="c-stack"><span class="c-label">Who is where</span>
      ${d.players.map((p) => `<div class="c-seat"><span class="c-grow"><span class="c-dot ${teamClass(d.teamsOn ? p.team : '', teams)}" aria-hidden="true"></span>${esc(p.name)}</span>
        ${d.teamsOn ? select('player-team', `data-id="${p.id}"`, teamOptions, teams.includes(p.team) ? p.team : '', p.name + ' team') : ''}
        ${d.groups.length > 1 || p.g < 0 ? select('player-group', `data-id="${p.id}"`, groupOptions, p.g, p.name + ' group') : ''}</div>`).join('')}
    </div>`;
}

function stepCrew(d) {
  const people = store.people().filter((p) => p.type !== 'Player' || d.crew.some((c) => c.personId === p.id));
  const groupOptions = [[-1, 'All groups'], ...d.groups.map((g, i) => [i, g.name || 'Group ' + (i + 1)])];
  return `
    <div class="c-count-line"><span class="c-count">${d.crew.length}</span><span>crew on this event</span></div>
    ${d.crew.length ? `<div class="c-stack">${d.crew.map((c) => `<div class="c-card c-stack"><div class="c-row"><strong class="c-grow">${esc(c.name)}</strong><button class="c-btn c-quiet" data-act="remove-crew" data-id="${c.id}">Remove</button></div>
      <div class="c-row">${select('crew-job', `data-id="${c.id}"`, CREW_JOBS.map((j) => [j, j]), c.job, c.name + ' job')}${d.groups.length > 1 ? select('crew-group', `data-id="${c.id}"`, groupOptions, c.g, c.name + ' group') : ''}</div></div>`).join('')}</div>` : ''}
    <div class="c-stack"><span class="c-label">From your people</span>
      ${people.length ? people.map((p) => check(d.crew.some((c) => c.personId === p.id), 'toggle-crew', `data-id="${p.id}"`, esc(p.name), esc([p.type, p.role].filter(Boolean).join(', ')))).join('') : '<p class="c-muted c-small">No saved crew or vendors yet. Add the first one below.</p>'}
    </div>
    ${quickAdd('crew', 'Add a New Crew Member', 'They are saved to your people as crew.')}`;
}

function stepRules(d) {
  const list = rulesOf(draftAsEvent(d));
  const group = (name) => {
    const mine = list.filter((r) => r.group === name);
    return mine.length ? `<div class="c-stack"><span class="c-label">${name}</span>${mine.map((r) => check(r.on, 'rule', `data-id="${r.id}"`, esc(r.text))).join('')}</div>` : '';
  };
  return `
    <p class="c-muted">These follow the format you picked. Standard rules start on, extras start off. Only the ones switched on appear on the day overview.</p>
    ${RULE_GROUPS.map(group).join('')}
    <div class="c-stack"><span class="c-label">Your rules</span>
      ${d.customRules.map((r) => `<div class="c-row">${check(r.on !== false, 'custom-rule', `data-id="${r.id}"`, esc(r.text))}<button class="c-btn c-quiet" data-act="custom-rule-remove" data-id="${r.id}">Remove</button></div>`).join('')}
      <div class="c-row"><input type="text" class="c-grow" data-field="new-rule" value="${esc(ui.newRule)}" placeholder="Write your own rule" aria-label="Write your own rule" enterkeyhint="done"><button class="c-btn c-primary" data-act="custom-rule-add">Add</button></div>
    </div>`;
}

function setupView() {
  const d = ui.draft;
  const body = [stepBasics, stepPlayers, stepFormat, stepTeams, stepCrew, stepRules][ui.step](d);
  const last = ui.step === STEPS.length - 1;
  return `
    ${topBar('setup-cancel', d.isNew ? 'New Event' : 'Edit Event', '<button class="c-btn c-quiet" data-act="save-event">Save</button>')}
    <div class="c-steps" role="group" aria-label="Setup steps">${STEPS.map((s, i) => `<button data-act="step" data-i="${i}" aria-pressed="${ui.step === i}"><span class="c-n">${i + 1}</span>${s}</button>`).join('')}</div>
    <h1>${['The Basics', 'Who Is Playing', 'The Game', 'Teams and Groups', 'The Crew', 'Rules'][ui.step]}</h1>
    ${body}
    <div class="c-row c-sticky-foot">
      ${ui.step > 0 ? `<button class="c-btn c-grow" data-act="step" data-i="${ui.step - 1}">Back</button>` : ''}
      <button class="c-btn c-primary c-grow" data-act="${last ? 'save-event' : 'step'}" data-i="${ui.step + 1}">${last ? 'Save Event' : 'Next: ' + STEPS[ui.step + 1]}</button>
    </div>
    ${d.isNew || !last ? '' : `<button class="c-btn c-danger" data-act="delete-event">${ui.confirmDelete ? 'Tap Again to Delete This Event and Its Log' : 'Delete This Event'}</button>`}`;
}

function saveDraft() {
  const d = ui.draft;
  const play = draftPlay(d);
  const teams = d.teamsOn ? [...new Set(d.teams.map((t) => t.trim()).filter(Boolean))] : [];
  const groups = d.groups.map((g, i) => ({ id: g.id || newId(), name: g.name.trim() || 'Group ' + (i + 1), tee: g.tee.trim(), playerIds: [], was: i }));
  if (d.players.length && !groups.length) groups.push({ id: newId(), name: 'Group 1', tee: '', playerIds: [], was: 0 });
  const players = d.players.map((p) => {
    const g = groups[p.g] || groups[0];
    g.playerIds.push(p.id);
    return { id: p.id, personId: p.personId || '', name: p.name, team: teams.includes(p.team) ? p.team : '' };
  });
  const kept = groups.filter((g) => g.playerIds.length || !d.players.length);
  const segments = (d.multi ? d.segments : [{ ...d.segments[0], count: play.count }]).map((s) => ({ format: s.format, count: s.count, ...(s.score ? { score: s.score } : {}) }));
  const ev = {
    id: d.id, name: d.name.trim() || 'Untitled event', date: d.date, course: d.course.trim(), tees: (d.tees || '').trim(), createdAt: d.createdAt,
    holes: d.holes.map((h) => ({ n: h.n, par: Math.min(6, Math.max(3, parseInt(h.par, 10) || 4)), yards: parseInt(h.yards, 10) > 0 ? parseInt(h.yards, 10) : null })),
    play, players, teams,
    groups: kept.map(({ was, ...g }) => g),
    crew: d.crew.map((c) => ({ id: c.id, personId: c.personId || '', name: c.name, job: c.job, groupId: (kept.find((g) => g.was === c.g) || {}).id || '' })),
    segments, custom: d.custom, stakes: { on: !!d.stakes.on, text: (d.stakes.text || '').trim() },
    rules: d.rules, customRules: d.customRules, tasks: d.tasks,
  };
  ev.segments = segmentsOf(ev).map((s) => ({ format: s.format, count: s.count, ...(s.score ? { score: s.score } : {}) }));
  if (!store.saveEvent(ev)) { toast('Could not save. This phone is out of storage.'); return; }
  toast('Event saved');
  go('hub', { draft: null, eventId: ev.id });
}

// ---------- event hub ----------

function hubView() {
  const ev = currentEvent();
  if (!ev) return homeView();
  const entries = store.entries(ev.id);
  const n = liveEntries(entries).length;
  const done = ev.tasks.filter((t) => t.done).length;
  const pts = eventPoints(ev, entries);
  const segs = segmentsOf(ev);
  const groups = ev.groups.map((g) => {
    const live = segs.map((s) => standing(ev, entries, g, s)).filter((s) => s.thru);
    const now = live[live.length - 1];
    return `<div class="c-row c-line"><span class="c-grow"><strong>${esc(g.name)}</strong>${g.tee ? `<span class="c-muted c-small"> ${esc(g.tee)}</span>` : ''}<span class="c-muted c-small c-block">${esc(groupPlayers(ev, g).map((p) => p.name).join(', ') || 'No players')}</span></span><span class="c-small c-right">${now ? esc(now.text) : 'Not started'}</span></div>`;
  }).join('');
  return `
    ${topBar('home', 'Event', `<button class="c-btn c-quiet" data-act="edit" data-id="${ev.id}">Edit</button>`)}
    <h1>${esc(ev.name)}</h1>
    <p class="c-muted">${esc([dateText(ev.date), ev.course, ev.tees ? ev.tees + ' tees' : ''].filter(Boolean).join('. ') || 'No date or course yet')}</p>
    <div class="c-card c-stack">
      <span class="c-label">The game</span>
      ${segs.map((s) => `<div><strong>${esc(segmentName(ev, s))}</strong>${segs.length > 1 ? `<span class="c-muted c-small">, ${holesLabel(s).toLowerCase()}</span>` : `<span class="c-muted c-small">, ${plural(s.count, 'hole')}</span>`}</div>`).join('')}
      ${ev.stakes.on && ev.stakes.text ? `<p class="c-small"><strong>On the line:</strong> ${esc(ev.stakes.text)}</p>` : ''}
      ${pts && pts.matches ? `<p class="c-small"><strong>Matches:</strong> ${esc(pts.text)}</p>` : ''}
    </div>
    ${ev.groups.length ? `<button class="c-btn c-primary c-big" data-act="start">${n ? 'Keep Logging' : 'Start Logging'}</button>` : `<p class="c-note">Add players before you can log.</p><button class="c-btn c-primary c-big" data-act="edit" data-id="${ev.id}">Finish Setting Up</button>`}
    <div class="c-stack">
      <button class="c-card c-tile" data-act="overview"><span class="c-tile-title">Day Overview</span><span class="c-muted c-small c-block">Format, rules, teams, groups and crew on one page. Print it or save it as a PDF to share.</span></button>
      <button class="c-card c-tile" data-act="tasks"><span class="c-tile-title">Crew Tasks</span><span class="c-muted c-small c-block">${done} of ${ev.tasks.length} done. Before, during and after the shoot.</span></button>
      <button class="c-card c-tile" data-act="timeline" data-id="${ev.id}"><span class="c-tile-title">Timeline</span><span class="c-muted c-small c-block">${plural(n, 'entry', 'entries')} logged on this phone. Save it as a spreadsheet.</span></button>
    </div>
    ${ev.groups.length ? `<div class="c-stack"><span class="c-label">Groups</span>${groups}</div>` : ''}`;
}

// ---------- tasks ----------

function tasksView() {
  const ev = currentEvent();
  if (!ev) return homeView();
  const t = ui.newTask;
  const phaseName = { Before: 'Before the round', During: 'During the round', After: 'After the round' };
  return `
    ${topBar('hub', 'Crew Tasks')}
    <h1>Crew Tasks</h1>
    <p class="c-muted">${ev.tasks.filter((x) => x.done).length} of ${ev.tasks.length} done.</p>
    ${TASK_PHASES.map((phase) => {
      const mine = ev.tasks.filter((x) => x.phase === phase);
      return `<div class="c-stack"><span class="c-label">${phaseName[phase]}</span>${mine.length ? mine.map((x) => `<div class="c-row">${check(x.done, 'task', `data-id="${x.id}"`, esc(x.text), esc(x.job))}<button class="c-btn c-quiet" data-act="task-remove" data-id="${x.id}" aria-label="Remove task: ${esc(x.text)}">Remove</button></div>`).join('') : '<p class="c-muted c-small">Nothing here.</p>'}</div>`;
    }).join('')}
    <div class="c-card c-stack"><strong>Add a Task</strong>
      <input type="text" data-field="task-text" value="${esc(t.text)}" placeholder="What needs doing" aria-label="What needs doing" enterkeyhint="done">
      <div class="c-row">${select('task-phase', '', TASK_PHASES.map((p) => [p, phaseName[p]]), t.phase, 'When')}${select('task-job', '', CREW_JOBS.map((j) => [j, j]), t.job, 'Who')}</div>
      <button class="c-btn c-primary" data-act="task-add">Add</button></div>`;
}

// ---------- day overview ----------

function overviewView() {
  const ev = currentEvent();
  if (!ev) return homeView();
  const segs = segmentsOf(ev);
  const rules = rulesOf(ev).filter((r) => r.on);
  const groupsOfRules = [...new Set(rules.map((r) => r.group))];
  const contact = (personId) => { const p = personId && store.person(personId); return p ? [p.phone, p.email].filter(Boolean).join(', ') : ''; };
  const teamList = ev.teams.map((t) => `<div><strong class="${teamClass(t, ev.teams)}">${esc(t)}</strong>: ${esc(ev.players.filter((p) => p.team === t).map((p) => p.name).join(', ') || 'nobody yet')}</div>`).join('');
  const play = playedHoles(ev);
  return `
    ${topBar('hub', 'Day Overview')}
    <div class="c-row c-wrap c-noprint"><button class="c-btn c-primary c-grow" data-act="print">Print or Save as PDF</button><button class="c-btn c-grow" data-act="share">Share as Text</button></div>
    <article class="c-sheet">
      <header><h1>${esc(ev.name)}</h1>
        <p>${esc([dateText(ev.date), ev.course, ev.tees ? ev.tees + ' tees' : ''].filter(Boolean).join('. '))}</p>
        <p>${plural(ev.players.length, 'player')}, ${plural(ev.groups.length, 'group')}, ${plural(play.length, 'hole')}${play.length ? ' (' + play[0].n + ' to ' + play[play.length - 1].n + ')' : ''}.</p></header>
      <section><h2>Format</h2>
        ${segs.map((s) => `<p><strong>${segs.length > 1 ? holesLabel(s) + ': ' : ''}${esc(segmentName(ev, s))}.</strong> ${esc(rulesFor(ev, s).note)}</p>`).join('')}
        ${segs.length > 1 ? '<p>Each stretch is its own match in every group. The side ahead takes a point, and a tied match splits it.</p>' : ''}
        ${ev.stakes.on && ev.stakes.text ? `<p><strong>On the line:</strong> ${esc(ev.stakes.text)}</p>` : ''}</section>
      ${ev.teams.length ? `<section><h2>Teams</h2>${teamList}</section>` : ''}
      <section><h2>Groups</h2>
        ${ev.groups.map((g) => `<div class="c-block-gap"><strong>${esc(g.name)}${g.tee ? ', ' + esc(g.tee) : ''}</strong>
          <div>${groupPlayers(ev, g).map((p) => esc(p.name) + (p.team ? ` <span class="${teamClass(p.team, ev.teams)}">(${esc(p.team)})</span>` : '')).join(', ') || 'No players yet'}</div>
          ${ev.crew.some((c) => c.groupId === g.id) ? `<div class="c-muted">Crew: ${ev.crew.filter((c) => c.groupId === g.id).map((c) => `${esc(c.name)} (${esc(c.job.toLowerCase())})`).join(', ')}</div>` : ''}</div>`).join('') || '<p>No groups yet.</p>'}</section>
      ${ev.crew.length ? `<section><h2>Crew</h2><table><tbody>${ev.crew.map((c) => `<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.job)}${c.groupId ? ', ' + esc((ev.groups.find((g) => g.id === c.groupId) || {}).name || '') : ''}</td><td>${esc(contact(c.personId))}</td></tr>`).join('')}</tbody></table></section>` : ''}
      <section><h2>Rules</h2>
        ${groupsOfRules.map((g) => `<h3>${esc(g)}</h3><ul>${rules.filter((r) => r.group === g).map((r) => `<li>${esc(r.text)}</li>`).join('')}</ul>`).join('') || '<p>No rules switched on.</p>'}</section>
      <footer class="c-muted">Made with Round Reel Crew</footer>
    </article>`;
}

function overviewText(ev) {
  const segs = segmentsOf(ev);
  const lines = [ev.name, [dateText(ev.date), ev.course, ev.tees ? ev.tees + ' tees' : ''].filter(Boolean).join('. '), '', 'FORMAT'];
  segs.forEach((s) => lines.push(`${segs.length > 1 ? holesLabel(s) + ': ' : ''}${segmentName(ev, s)}. ${rulesFor(ev, s).note}`));
  if (ev.stakes.on && ev.stakes.text) lines.push('On the line: ' + ev.stakes.text);
  if (ev.teams.length) { lines.push('', 'TEAMS'); ev.teams.forEach((t) => lines.push(`${t}: ${ev.players.filter((p) => p.team === t).map((p) => p.name).join(', ')}`)); }
  lines.push('', 'GROUPS');
  ev.groups.forEach((g) => lines.push(`${g.name}${g.tee ? ', ' + g.tee : ''}: ${groupPlayers(ev, g).map((p) => p.name).join(', ')}`));
  if (ev.crew.length) { lines.push('', 'CREW'); ev.crew.forEach((c) => lines.push(`${c.name}: ${c.job}`)); }
  lines.push('', 'RULES');
  rulesOf(ev).filter((r) => r.on).forEach((r) => lines.push('- ' + r.text));
  return lines.join('\n');
}

// ---------- on the course ----------

function scorerBody(ev, group, hole, entries, seg) {
  const R = rulesFor(ev, seg);
  const units = unitsOf(ev, group, R);
  if (!units.length) return '<p class="c-muted">This group has no players yet. Add them under Edit on the event page.</p>';
  const st = holeState(entries, group.id, hole.n, units.map((u) => u.id));
  if (!units.some((u) => u.id === ui.unitId)) { ui.unitId = units[0].id; ui.hitBy = null; }
  const sel = units.find((u) => u.id === ui.unitId);
  const s = st[sel.id];
  const done = s.score !== null;
  const ready = !done && ui.result;
  const head = done ? `${esc(sel.name)}: ${scoreName(s.score, hole.par)} with a ${s.score}` : `Shot ${s.strokes + 1} for ${esc(sel.name)}: where did it end up`;
  const members = sel.isTeam ? sel.playerIds.map((id) => ev.players.find((p) => p.id === id)).filter(Boolean) : [];
  return `
    <div class="c-stack"><span class="c-label">${R.ball === 'team' ? 'Which team is hitting' : 'Who is hitting'}</span>
      <div class="c-grid2">${units.map((u) => {
        const us = st[u.id];
        const status = us.score !== null ? `${scoreName(us.score, hole.par)} ${us.score}` : `Shot ${us.strokes + 1}`;
        const sub = u.isTeam ? u.playerIds.map((id) => (ev.players.find((p) => p.id === id) || {}).name).filter(Boolean).join(', ') : u.team ? u.team + ' team' : '';
        return `<button class="c-player" data-act="unit" data-id="${esc(u.id)}" aria-pressed="${u.id === sel.id}">
          <span class="c-grow"><span class="c-name">${esc(u.name)}</span><span class="c-team ${teamClass(u.team, ev.teams)}">${esc(sub)}</span></span>
          <span class="c-status ${us.score !== null ? 'c-done' : ''}">${status}</span></button>`;
      }).join('')}</div>
    </div>
    ${members.length > 1 && !done ? `<div class="c-stack"><span class="c-label">${esc(R.hit || 'Hit by')} (optional)</span><div class="c-chips">${members.map((p) => `<button class="c-chip" data-act="hit-by" data-id="${p.id}" aria-pressed="${ui.hitBy === p.id}">${esc(p.name)}</button>`).join('')}</div></div>` : ''}
    <div class="c-row c-yards" ${done ? 'hidden' : ''}>
      <span class="c-grow"><span class="c-label">Yards to pin</span><br><span class="c-muted c-small">Optional</span></span>
      <button class="c-step" data-act="yards" data-d="-1" aria-label="One yard less">-</button>
      <input type="number" inputmode="numeric" min="0" data-field="yards" value="${esc(ui.yards)}" aria-label="Yards to the pin">
      <button class="c-step" data-act="yards" data-d="1" aria-label="One yard more">+</button>
    </div>
    <div class="c-stack"><span class="c-label">${head}</span>
      <div class="c-grid3">${RESULTS.map((r) => `<button class="c-pick" data-act="result" data-r="${r}" aria-pressed="${ui.result === r}" ${done ? 'disabled' : ''}>${r}</button>`).join('')}</div>
    </div>
    <button class="c-btn c-job c-big" data-act="save-shot" ${ready ? '' : 'disabled'}>${done ? (R.ball === 'team' ? 'Pick the Next Team' : 'Pick the Next Player') : ready ? 'Save Shot' : 'Pick Where It Ended Up'}</button>
    <div class="c-grid2">
      <button class="c-btn" data-act="undo">Undo My Last Entry</button>
      <button class="c-btn" data-act="finish-hole">${nextHole(ev) ? 'Finish Hole, Go to ' + nextHole(ev) : 'Finish the Last Hole'}</button>
    </div>`;
}

function nextHole(ev) {
  const holes = playedHoles(ev);
  const i = holes.findIndex((h) => h.n === ui.hole);
  return i >= 0 && i < holes.length - 1 ? holes[i + 1].n : null;
}
function prevHole(ev) {
  const holes = playedHoles(ev);
  const i = holes.findIndex((h) => h.n === ui.hole);
  return i > 0 ? holes[i - 1].n : null;
}

function notesBody() {
  const quick = ['Great Reaction', 'Funny Line', 'Bet Made', 'Trash Talk', 'Use for the Intro', 'Needs a Retake'];
  return `
    <button class="c-btn c-job c-big" data-act="highlight" style="min-height: 84px">Mark a Highlight</button>
    <div class="c-stack"><span class="c-label">Quick notes, one tap each</span>
      <div class="c-grid2">${quick.map((q) => `<button class="c-btn" data-act="quick" data-text="${esc(q)}">${q}</button>`).join('')}</div>
    </div>
    <div class="c-row">
      <input type="text" class="c-grow" data-field="note" value="${esc(ui.note)}" placeholder="Type a note" aria-label="Type a note" enterkeyhint="send">
      <button class="c-btn c-job" data-act="note">Add</button>
    </div>
    <p class="c-muted c-small">Every mark is saved at this exact second, so the editor can jump straight to it on every camera.</p>`;
}

function cameraBody() {
  const cams = ['Camera A', 'Camera B', 'Cart camera', 'Drone'];
  const spots = ['With Players', 'At Landing', 'At Green'];
  return `
    <div class="c-stack"><span class="c-label">I am running</span>${picks('cam', cams.map((c) => [c, c]), ui.cam, 2)}</div>
    <div class="c-stack"><span class="c-label">I am standing</span>${picks('spot', spots.map((c) => [c, c]), ui.spot, 3)}</div>
    <button class="c-btn c-job c-big" data-act="take">Keep This Take</button>
    <button class="c-btn" data-act="card">New Card or Battery</button>
    <p class="c-muted c-small">No need to log when recording starts and stops. That is read from the files later. Say which camera, where, and what was worth keeping.</p>`;
}

function micStates(entries, group) {
  const bad = {};
  for (const e of liveEntries(entries)) if (e.type === 'mic' && e.groupId === group.id) bad[e.playerId] = e.state === 'down';
  return bad;
}

function audioBody(ev, group, entries) {
  const bad = micStates(entries, group);
  const players = groupPlayers(ev, group);
  if (!players.length) return '<p class="c-muted">This group has no players yet.</p>';
  return `
    <div class="c-stack"><span class="c-label">Who is wearing which mic</span>
      ${players.map((p, i) => `<div class="c-mic ${bad[p.id] ? 'c-bad' : ''}">
        <span><strong>Mic ${i + 1}</strong><br><span class="c-muted c-small">${esc(p.name)}</span></span>
        <button class="c-btn ${bad[p.id] ? 'c-danger' : ''}" data-act="mic" data-id="${p.id}" data-n="${i + 1}">${bad[p.id] ? 'Problem. Tap When Fixed' : 'Working. Tap if It Drops'}</button>
      </div>`).join('')}
    </div>
    <p class="c-muted c-small">Tap a mic when it drops out, and again when it is fixed. The editor sees exactly which stretch of that voice to replace.</p>`;
}

function entryRow(e, ev, withUndo) {
  return `<div class="c-entry"><span class="c-t">${clockText(e.at)}</span><span class="c-j c-job-${esc(e.job)}">${esc(e.job)}</span><span class="c-x">${esc(describe(e, ev))}</span>${withUndo ? `<button class="c-btn c-quiet c-small" data-act="void" data-id="${e.id}" style="min-height: 44px">Undo</button>` : ''}</div>`;
}

function crewView() {
  const ev = currentEvent();
  if (!ev || !ev.groups.length) return hubView();
  let group = currentGroup(ev);
  if (!group) { group = ev.groups[0]; ui.groupId = group.id; }
  const hole = currentHole(ev);
  ui.hole = hole.n;
  const seg = segmentForHole(ev, hole.n);
  const segs = segmentsOf(ev);
  const entries = store.entries(ev.id);
  const body = ui.job === 'Scorer' ? scorerBody(ev, group, hole, entries, seg) : ui.job === 'Notes' ? notesBody() : ui.job === 'Camera' ? cameraBody() : audioBody(ev, group, entries);
  const mine = liveEntries(entries).filter((e) => e.groupId === group.id);
  const stand = standing(ev, entries, group, seg);
  const recent = mine.slice(-6).reverse();
  return `
    <div class="c-bar">
      <button class="c-btn c-quiet" data-act="hub">Event</button>
      ${ev.groups.length > 1 ? select('group', 'style="width: auto; min-width: 0; flex: 0 1 180px"', ev.groups.map((g) => [g.id, g.name]), group.id, 'Group') : `<span class="c-title">${esc(ev.name)}</span>`}
      <span class="c-clock" id="clock">${clockText(Date.now())}</span>
    </div>
    <div class="c-tabs" role="group" aria-label="Your job">${JOBS.map((j) => `<button data-act="job" data-v="${j}" data-job="${j}" aria-pressed="${ui.job === j}">${j}</button>`).join('')}</div>
    <div class="c-hole">
      <button class="c-step" data-act="hole" data-d="-1" aria-label="Previous hole" ${prevHole(ev) ? '' : 'disabled'}>&lsaquo;</button>
      <div style="text-align: center"><h1>Hole ${hole.n}</h1><span class="c-muted c-small">Par ${hole.par}${hole.yards ? ', ' + hole.yards + ' yds' : ''}</span></div>
      <button class="c-step" data-act="hole" data-d="1" aria-label="Next hole" ${nextHole(ev) ? '' : 'disabled'}>&rsaquo;</button>
    </div>
    <div class="c-game"><strong>${esc(segmentName(ev, seg))}</strong>${segs.length > 1 ? `<span class="c-muted">, ${holesLabel(seg).toLowerCase()}</span>` : ''}<span class="c-block">${esc(stand.text)}</span></div>
    ${body}
    <div class="c-log">
      <div class="c-row"><span class="c-label c-grow">${esc(group.name)} timeline, all jobs: ${mine.length}</span><button class="c-btn c-quiet c-small" data-act="timeline" data-id="${ev.id}" style="min-height: 44px">See All</button></div>
      ${recent.length ? recent.map((e) => entryRow(e, ev, false)).join('') : '<p class="c-muted c-small">Nothing logged for this group yet.</p>'}
    </div>`;
}

function timelineView() {
  const ev = currentEvent();
  if (!ev) return homeView();
  let list = liveEntries(store.entries(ev.id));
  const total = list.length;
  if (ui.filterGroup !== 'all') list = list.filter((e) => e.groupId === ui.filterGroup);
  if (ui.filterJob !== 'all') list = list.filter((e) => e.job === ui.filterJob);
  const groupName = (id) => (ev.groups.find((g) => g.id === id) || {}).name || '';
  return `
    ${topBar('back-from-timeline', ev.name || 'Event')}
    <h1>Timeline</h1>
    <p class="c-muted">${plural(total, 'entry', 'entries')} saved on this phone. Newest first.</p>
    <div class="c-row">
      ${select('filter-group', '', [['all', 'All groups'], ...ev.groups.map((g) => [g.id, g.name])], ui.filterGroup, 'Show group')}
      ${select('filter-job', '', [['all', 'All jobs'], ...JOBS.map((j) => [j, j])], ui.filterJob, 'Show job')}
    </div>
    <div class="c-stack">${list.length ? list.slice().reverse().map((e) => `<div class="c-card c-stack" style="padding: 10px 12px; gap: 2px"><span class="c-muted c-small">${esc(groupName(e.groupId))}, hole ${e.hole}${e.by ? ', by ' + esc(e.by) : ''}</span>${entryRow(e, ev, true)}</div>`).join('') : '<p class="c-muted">Nothing here yet.</p>'}</div>
    <h2>Take the Log With You</h2>
    <p class="c-muted c-small">The spreadsheet opens in Excel or Numbers. The full file keeps everything, including undone entries.</p>
    <div class="c-row c-wrap">
      <button class="c-btn c-grow" data-act="export-csv" ${total ? '' : 'disabled'}>Save as a Spreadsheet</button>
      <button class="c-btn c-grow" data-act="export-json" ${total ? '' : 'disabled'}>Save the Full File</button>
    </div>`;
}

function settingsView() {
  const s = store.settings;
  const me = store.people().find((p) => p.me) || { phone: '', email: '' };
  return `
    ${topBar('home', 'Settings')}
    <div class="c-stack"><span class="c-label">Appearance</span>
      ${picks('appearance', [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match Phone']], themePref(), 3)}
      <p class="c-muted c-small">Light is easiest to read in sunlight. This is the same setting as in the Phone workspace.</p></div>
    <div class="c-card c-stack"><strong>You</strong>
      <label class="c-field">Your name<span class="c-hint">Saved with every entry you log, and added to your people as crew.</span>
        <input type="text" data-field="my-name" value="${esc(s.name)}" autocapitalize="words" placeholder="Your name"></label>
      <label class="c-field">Phone<input type="tel" inputmode="tel" data-field="my-phone" value="${esc(me.phone)}"></label>
      <label class="c-field">Email<input type="email" inputmode="email" data-field="my-email" value="${esc(me.email)}" autocapitalize="none"></label>
    </div>
    <div class="c-card c-stack">
      <strong>Where Everything Lives</strong>
      <p class="c-small">Your people, events and logs are saved on this phone only. Nothing is sent anywhere. Accounts and sharing an event across several phones come in a later version.</p>
    </div>
    `;
}

function render() {
  const view = { home: homeView, people: peopleView, person: personView, setup: setupView, hub: hubView, tasks: tasksView, overview: overviewView, crew: crewView, timeline: timelineView, settings: settingsView }[ui.route] || homeView;
  const html = view();
  app.dataset.job = ui.route === 'crew' ? ui.job : '';
  app.dataset.route = ui.route;
  app.innerHTML = html + (ui.toast ? `<div class="c-toast c-noprint" role="status">${esc(ui.toast)}</div>` : '');
  const step = app.querySelector('.c-steps [aria-pressed="true"]');
  if (step) step.parentElement.scrollLeft = Math.max(0, step.offsetLeft - step.parentElement.offsetLeft - 60);
}

// ---------- course lookup ----------

async function courseSearch() {
  const c = ui.course;
  const q = c.q.trim();
  if (q.length < 3) { c.error = 'Type at least three letters of the course name.'; render(); return; }
  Object.assign(c, { busy: true, error: '', results: null, holes: null });
  render();
  try {
    const res = await fetch(`${COURSE_API}/courses/search?q=${encodeURIComponent(q)}`);
    if (!res.ok) throw new Error('bad status');
    const data = await res.json();
    c.results = (data.courses || []).slice(0, 8).map((r) => ({ id: r.id, name: r.name || r.course_name, city: r.city || '', state: r.state || '' }));
  } catch (e) {
    c.error = 'Course lookup is not reachable right now. You can type the pars and yards in below.';
  }
  c.busy = false;
  render();
}

async function coursePick(id) {
  const c = ui.course;
  const picked = (c.results || []).find((r) => r.id === id);
  Object.assign(c, { busy: true, error: '' });
  render();
  try {
    const res = await fetch(`${COURSE_API}/courses/${encodeURIComponent(id)}/holes`);
    if (!res.ok) throw new Error('bad status');
    const data = await res.json();
    const holes = (data.holes || []).filter((h) => h.number >= 1 && h.number <= 18);
    if (!holes.length) throw new Error('no holes');
    const tees = [...new Set(holes.flatMap((h) => Object.keys(h.yardages || {})))];
    c.holes = { list: holes, tees };
    if (picked) ui.draft.course = [picked.name, picked.city, picked.state].filter(Boolean).join(', ');
    if (!tees.length) applyCourse(null);
  } catch (e) {
    c.error = 'That course has no hole details available. You can type the pars and yards in below.';
  }
  c.busy = false;
  render();
}

function applyCourse(tee) {
  const c = ui.course;
  for (const h of c.holes.list) {
    const slot = ui.draft.holes.find((x) => x.n === h.number);
    if (!slot) continue;
    if (h.par) slot.par = h.par;
    const yd = tee && h.yardages ? h.yardages[tee] : null;
    slot.yards = yd || null;
  }
  ui.draft.tees = tee ? tee[0].toUpperCase() + tee.slice(1) : '';
  Object.assign(c, { results: null, holes: null, q: '' });
  toast('Pars and yards filled in. Check them against the scorecard.');
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const fileSafe = (s) => (s || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event';

// ---------- actions ----------

const freshCourse = () => ({ q: '', busy: false, results: null, holes: null, error: '' });
const blankQuick = () => ({ name: '', phone: '', email: '' });
function updateEvent(fn) {
  const ev = JSON.parse(JSON.stringify(currentEvent()));
  fn(ev);
  if (!store.saveEvent(ev)) toast('Could not save. This phone is out of storage.');
}

const actions = {
  home: () => go('home'),
  settings: () => go('settings'),
  hub: () => go('hub'),
  people: () => go('people'),
  new: () => { ui.course = freshCourse(); ui.quick = blankQuick(); go('setup', { draft: draftFrom(blankEvent(), true), step: 0 }); },
  sample: () => { const ev = sampleEvent(); store.saveEvent(ev); toast('Sample event added'); go('hub', { eventId: ev.id }); },
  edit: (el) => { ui.course = freshCourse(); ui.quick = blankQuick(); go('setup', { draft: draftFrom(store.event(el.dataset.id), false), step: 0, eventId: el.dataset.id }); },
  'setup-cancel': () => go(ui.draft && !ui.draft.isNew ? 'hub' : 'home', { draft: null }),
  step: (el) => { ui.step = Math.min(STEPS.length - 1, Math.max(0, Number(el.dataset.i))); ui.confirmDelete = false; render(); window.scrollTo(0, 0); },
  open: (el) => go('hub', { eventId: el.dataset.id }),
  start: () => {
    const ev = currentEvent();
    const last = store.settings.last;
    const same = last && last.eventId === ev.id && ev.groups.some((g) => g.id === last.groupId);
    Object.assign(ui, { groupId: same ? last.groupId : ev.groups[0].id, job: same ? last.job : 'Scorer', hole: same ? last.hole : playedHoles(ev)[0].n, result: null, yards: '', unitId: null, hitBy: null });
    ui.hole = currentHole(ev).n;
    primeYards();
    go('crew');
  },
  overview: () => go('overview'),
  tasks: () => go('tasks'),
  timeline: (el) => go('timeline', { eventId: el.dataset.id, cameFrom: ui.route }),
  'back-from-timeline': () => go(ui.cameFrom === 'crew' ? 'crew' : 'hub'),
  print: () => window.print(),
  share: async () => {
    const ev = currentEvent();
    const text = overviewText(ev);
    try {
      if (navigator.share) await navigator.share({ title: ev.name, text });
      else { await navigator.clipboard.writeText(text); toast('Copied. Paste it into a message.'); render(); }
    } catch (e) { /* the share sheet was closed */ }
  },

  // people
  'people-type': (el) => { ui.peopleType = el.dataset.v; render(); },
  'person-new': () => go('person', { person: { id: newId(), isNew: true, name: '', type: ui.peopleType === 'All' ? 'Player' : ui.peopleType, phone: '', email: '', role: '', notes: '' } }),
  'person-edit': (el) => go('person', { person: { ...store.person(el.dataset.id), isNew: false } }),
  'person-cancel': () => go('people', { person: null }),
  'p-type': (el) => { ui.person.type = el.dataset.v; render(); },
  'person-save': () => {
    const p = ui.person;
    if (!p.name.trim()) { toast('Add a name first'); render(); return; }
    store.savePerson(p);
    toast('Saved');
    go('people', { person: null });
  },
  'person-delete': () => {
    if (!ui.confirmDelete) { ui.confirmDelete = true; render(); return; }
    store.deletePerson(ui.person.id); toast('Removed'); go('people', { person: null });
  },

  // setup: players and crew
  'toggle-player': (el) => {
    const d = ui.draft; const person = store.person(el.dataset.id);
    const i = d.players.findIndex((p) => p.personId === person.id);
    if (i >= 0) d.players.splice(i, 1); else seat(d, { id: newId(), personId: person.id, name: person.name, team: '', g: -1 });
    render();
  },
  'remove-player': (el) => { ui.draft.players = ui.draft.players.filter((p) => p.id !== el.dataset.id); render(); },
  'toggle-crew': (el) => {
    const d = ui.draft; const person = store.person(el.dataset.id);
    const i = d.crew.findIndex((c) => c.personId === person.id);
    if (i >= 0) d.crew.splice(i, 1); else d.crew.push({ id: newId(), personId: person.id, name: person.name, job: CREW_JOBS.includes(person.role) ? person.role : 'Camera', g: -1 });
    render();
  },
  'remove-crew': (el) => { ui.draft.crew = ui.draft.crew.filter((c) => c.id !== el.dataset.id); render(); },
  'quick-add': (el) => {
    const k = ui.quick; const d = ui.draft;
    const name = k.name.trim();
    if (!name) { toast('Add a name first'); render(); return; }
    const crew = el.dataset.kind === 'crew';
    const person = store.savePerson({ id: newId(), name, type: crew ? 'Crew' : 'Player', phone: k.phone, email: k.email });
    if (!person) { toast('Could not save. This phone is out of storage.'); render(); return; }
    if (crew) d.crew.push({ id: newId(), personId: person.id, name, job: 'Camera', g: -1 });
    else seat(d, { id: newId(), personId: person.id, name, team: '', g: -1 });
    ui.quick = blankQuick();
    render();
  },

  // setup: format
  'play-mode': (el) => { const d = ui.draft; if (el.dataset.v === 'custom' && d.mode !== 'custom') d.play = draftPlay(d); d.mode = el.dataset.v; render(); },
  multi: (el) => {
    const d = ui.draft; d.multi = el.dataset.v === '1';
    if (d.multi && d.segments.length < 2) {
      const total = draftPlay(d).count; const each = Math.max(1, Math.floor(total / 3));
      d.segments = [{ ...d.segments[0], count: each }, { format: 'altshot', count: each }, { format: 'match', count: total - each * 2 }];
    }
    render();
  },
  'seg-add': () => {
    const d = ui.draft; const total = draftPlay(d).count;
    const lastSeg = d.segments[d.segments.length - 1];
    const resolved = segmentsOf(draftAsEvent(d));
    const room = resolved.length === d.segments.length ? resolved[resolved.length - 1].count : 0;
    if (room < 2) { toast('No holes left to split. Shorten another format first.'); render(); return; }
    lastSeg.count = Math.ceil(room / 2);
    d.segments.push({ format: 'match', count: total });
    render();
  },
  'seg-remove': (el) => { ui.draft.segments.splice(Number(el.dataset.i), 1); render(); },
  'seg-count': (el) => {
    const d = ui.draft; const i = Number(el.dataset.i);
    const resolved = segmentsOf(draftAsEvent(d));
    const now = resolved[i] ? resolved[i].count : 0;
    const before = resolved.slice(0, i).reduce((a, s) => a + s.count, 0);
    const max = draftPlay(d).count - before - (d.segments.length - 1 - i);
    d.segments[i].count = Math.min(Math.max(1, max), Math.max(1, now + Number(el.dataset.d)));
    render();
  },
  'custom-score': (el) => { ui.draft.custom.score = el.dataset.v; render(); },
  'custom-count': (el) => { ui.draft.custom.count = el.dataset.v; render(); },
  'custom-carry': () => { ui.draft.custom.carry = ui.draft.custom.carry === false; render(); },
  'stakes-on': () => { ui.draft.stakes.on = !ui.draft.stakes.on; render(); },

  // setup: teams and groups
  'teams-on': (el) => { const d = ui.draft; d.teamsOn = el.dataset.v === '1'; if (d.teamsOn && !d.players.some((p) => p.team)) fillTeams(d); render(); },
  'team-add': () => { const d = ui.draft; d.teams.push(['Blue', 'Red', 'Gold', 'Purple', 'Green', 'Gray'].find((t) => !d.teams.includes(t)) || 'Team ' + (d.teams.length + 1)); render(); },
  'team-remove': (el) => { const d = ui.draft; const [gone] = d.teams.splice(Number(el.dataset.i), 1); d.players.forEach((p) => { if (p.team === gone) p.team = ''; }); render(); },
  'teams-fill': () => { fillTeams(ui.draft); render(); },
  'teams-by-group': () => {
    const d = ui.draft;
    d.teams = d.groups.map((g, i) => 'Team ' + (i + 1));
    d.players.forEach((p) => { p.team = p.g >= 0 ? d.teams[p.g] : ''; });
    render();
  },
  'per-group': (el) => { ui.draft.perGroup = Number(el.dataset.v); render(); },
  'groups-fill': () => { const d = ui.draft; fillGroups(d); if (d.teamsOn) fillTeams(d); render(); },
  'add-group': () => { ui.draft.groups.push({ id: null, name: 'Group ' + (ui.draft.groups.length + 1), tee: '' }); render(); },

  // setup: rules
  rule: (el) => {
    const d = ui.draft; const r = rulesOf(draftAsEvent(d)).find((x) => x.id === el.dataset.id);
    d.rules = { ...d.rules, [r.id]: !r.on };
    render();
  },
  'custom-rule': (el) => { const r = ui.draft.customRules.find((x) => x.id === el.dataset.id); r.on = r.on === false; render(); },
  'custom-rule-remove': (el) => { ui.draft.customRules = ui.draft.customRules.filter((x) => x.id !== el.dataset.id); render(); },
  'custom-rule-add': () => { const t = ui.newRule.trim(); if (!t) return; ui.draft.customRules.push({ id: newId(), text: t, on: true }); ui.newRule = ''; render(); },
  'save-event': saveDraft,
  'delete-event': () => {
    if (!ui.confirmDelete) { ui.confirmDelete = true; render(); return; }
    store.deleteEvent(ui.draft.id); toast('Event deleted'); go('home', { draft: null, eventId: null });
  },
  'course-search': courseSearch,
  'course-pick': (el) => coursePick(el.dataset.id),
  'course-tees': (el) => { applyCourse(el.dataset.tee); render(); },

  // tasks
  task: (el) => { updateEvent((ev) => { const t = ev.tasks.find((x) => x.id === el.dataset.id); t.done = !t.done; }); render(); },
  'task-remove': (el) => { updateEvent((ev) => { ev.tasks = ev.tasks.filter((x) => x.id !== el.dataset.id); }); render(); },
  'task-add': () => {
    const t = ui.newTask; const text = t.text.trim();
    if (!text) return;
    updateEvent((ev) => { ev.tasks.push({ id: newId(), phase: t.phase, text, job: t.job, done: false }); });
    t.text = ''; render();
  },

  // on the course
  job: (el) => { ui.job = el.dataset.v; remember(); render(); },
  hole: (el) => { const ev = currentEvent(); const n = Number(el.dataset.d) > 0 ? nextHole(ev) : prevHole(ev); if (n) setHole(n); render(); },
  unit: (el) => { ui.unitId = el.dataset.id; ui.result = null; ui.hitBy = null; primeYards(); render(); },
  'hit-by': (el) => { ui.hitBy = ui.hitBy === el.dataset.id ? null : el.dataset.id; render(); },
  result: (el) => { ui.result = el.dataset.r; render(); },
  yards: (el) => { const v = Math.max(0, (parseInt(ui.yards, 10) || 0) + Number(el.dataset.d)); ui.yards = v ? String(v) : ''; render(); },
  'save-shot': () => {
    const ev = currentEvent(); const group = currentGroup(ev); const hole = currentHole(ev);
    const unit = unitsOf(ev, group, rulesFor(ev, segmentForHole(ev, hole.n))).find((u) => u.id === ui.unitId);
    const st = unit && holeState(store.entries(ev.id), group.id, hole.n, [unit.id])[unit.id];
    if (!ui.result || !st || st.score !== null) return;
    const yards = parseInt(ui.yards, 10) > 0 ? parseInt(ui.yards, 10) : null;
    const playerId = unit.isTeam ? ui.hitBy || undefined : unit.id;
    if (add(ev, { type: 'shot', unit: unit.id, playerId, shot: st.strokes + 1, yards, result: ui.result }, 'Scorer')) { ui.result = null; ui.yards = ''; ui.hitBy = null; }
    render();
  },
  undo: () => {
    const ev = currentEvent();
    const mine = liveEntries(store.entries(ev.id)).filter((e) => e.device === store.settings.device && e.groupId === ui.groupId);
    const last = mine[mine.length - 1];
    if (!last) { toast('Nothing of yours to undo in this group'); render(); return; }
    store.addEntry(makeVoid(last, ctx(ev)));
    toast('Undone: ' + describe(last, ev)); ui.result = null; primeYards(); render();
  },
  void: (el) => {
    const ev = currentEvent();
    const e = store.entries(ev.id).find((x) => x.id === el.dataset.id);
    if (e) { store.addEntry(makeVoid(e, ctx(ev))); toast('Undone: ' + describe(e, ev)); }
    render();
  },
  'finish-hole': () => {
    const ev = currentEvent();
    add(ev, { type: 'hole-done' }, 'Scorer');
    const n = nextHole(ev);
    if (n) setHole(n); else toast('Last hole finished');
    render();
  },
  highlight: () => { const ev = currentEvent(); if (add(ev, { type: 'highlight', text: 'Highlight, hole ' + ui.hole }, 'Notes')) toast('Highlight marked'); render(); },
  quick: (el) => { add(currentEvent(), { type: 'note', text: el.dataset.text }, 'Notes'); render(); },
  note: () => { const t = ui.note.trim(); if (!t) return; if (add(currentEvent(), { type: 'note', text: t }, 'Notes')) ui.note = ''; render(); },
  cam: (el) => { if (ui.cam !== el.dataset.v) { ui.cam = el.dataset.v; add(currentEvent(), { type: 'camera', text: 'Now running ' + ui.cam, camera: ui.cam, spot: ui.spot }, 'Camera'); } render(); },
  spot: (el) => { if (ui.spot !== el.dataset.v) { ui.spot = el.dataset.v; add(currentEvent(), { type: 'camera', text: `${ui.cam} moved: ${ui.spot.toLowerCase()}`, camera: ui.cam, spot: ui.spot }, 'Camera'); } render(); },
  take: () => { if (add(currentEvent(), { type: 'take', text: 'Keep this take, ' + ui.cam, camera: ui.cam, spot: ui.spot }, 'Camera')) toast('Take marked'); render(); },
  card: () => { add(currentEvent(), { type: 'camera', text: ui.cam + ': new card or battery', camera: ui.cam }, 'Camera'); render(); },
  mic: (el) => {
    const ev = currentEvent(); const group = currentGroup(ev);
    const bad = micStates(store.entries(ev.id), group)[el.dataset.id];
    const p = ev.players.find((x) => x.id === el.dataset.id);
    add(ev, { type: 'mic', playerId: p.id, state: bad ? 'ok' : 'down', text: `Mic ${el.dataset.n} (${p.name}) ${bad ? 'fixed' : 'dropped out'}` }, 'Audio');
    render();
  },
  appearance: (el) => { setRRTheme(el.dataset.v); applyTheme(); render(); },
  'export-csv': () => { const ev = currentEvent(); download(fileSafe(ev.name) + '-log.csv', toCSV(ev, store.entries(ev.id)), 'text/csv'); },
  'export-json': () => { const ev = currentEvent(); download(fileSafe(ev.name) + '-log.json', JSON.stringify({ app: 'round-reel-crew', event: ev, entries: store.entries(ev.id) }, null, 2), 'application/json'); },
};

function setHole(n) {
  ui.hole = n;
  ui.result = null; ui.hitBy = null;
  primeYards(); remember();
}

/** On the tee the yardage is the hole's length. After that it is left for the scorer to enter. */
function primeYards() {
  const ev = currentEvent(); const group = currentGroup(ev);
  if (!ev || !group) return;
  const hole = currentHole(ev);
  const units = unitsOf(ev, group, rulesFor(ev, segmentForHole(ev, hole.n)));
  const unit = units.find((u) => u.id === ui.unitId) || units[0];
  if (!unit) return;
  const st = holeState(store.entries(ev.id), group.id, hole.n, [unit.id])[unit.id];
  ui.yards = st.strokes === 0 && hole.yards ? String(hole.yards) : '';
}

app.addEventListener('click', (event) => {
  const ws = event.target.closest('[data-ws]');
  if (ws) { try { localStorage.setItem(WS_KEY, ws.dataset.ws); } catch (e) { /* the link still works */ } return; }
  const el = event.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) fn(el);
});

app.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  const f = event.target.dataset.field;
  if (f === 'note') actions.note();
  if (f === 'course-q') { event.preventDefault(); courseSearch(); }
  if (f === 'new-rule') actions['custom-rule-add']();
  if (f === 'task-text') actions['task-add']();
});

function saveMe() {
  const s = store.settings;
  const me = store.people().find((p) => p.me);
  if (!s.name && !me) return;
  store.savePerson({ ...(me || { id: newId(), type: 'Crew', me: true }), name: s.name || (me && me.name) || '', phone: ui.myPhone !== undefined ? ui.myPhone : me ? me.phone : '', email: ui.myEmail !== undefined ? ui.myEmail : me ? me.email : '' });
}

// Typing never redraws the page, so the keyboard stays up and the cursor stays put.
function onField(event) {
  const el = event.target; const f = el.dataset.field;
  if (!f) return;
  const i = Number(el.dataset.i);
  const d = ui.draft;
  switch (f) {
    case 'yards': ui.yards = el.value; break;
    case 'note': ui.note = el.value; break;
    case 'name': d.name = el.value; break;
    case 'date': d.date = el.value; break;
    case 'course': d.course = el.value; break;
    case 'tees': d.tees = el.value; break;
    case 'course-q': ui.course.q = el.value; break;
    case 'play-start': d.play.start = el.value; break;
    case 'play-count': d.play.count = el.value; break;
    case 'group-name': d.groups[i].name = el.value; break;
    case 'group-tee': d.groups[i].tee = el.value; break;
    case 'hole-par': d.holes[i].par = el.value; break;
    case 'hole-yards': d.holes[i].yards = el.value; break;
    case 'quick-name': ui.quick.name = el.value; break;
    case 'quick-phone': ui.quick.phone = el.value; break;
    case 'quick-email': ui.quick.email = el.value; break;
    case 'custom-name': d.custom.name = el.value; break;
    case 'custom-pts': d.custom.points[el.dataset.k] = parseInt(el.value, 10) || 0; break;
    case 'stakes-text': d.stakes.text = el.value; break;
    case 'new-rule': ui.newRule = el.value; break;
    case 'task-text': ui.newTask.text = el.value; break;
    case 'p-name': ui.person.name = el.value; break;
    case 'p-phone': ui.person.phone = el.value; break;
    case 'p-email': ui.person.email = el.value; break;
    case 'p-role': ui.person.role = el.value; break;
    case 'p-notes': ui.person.notes = el.value; break;
    case 'people-q': {
      ui.peopleQ = el.value;
      const all = store.people(); const q = el.value.trim().toLowerCase();
      document.getElementById('people-list').innerHTML = peopleRows(all.filter((p) => (ui.peopleType === 'All' || p.type === ui.peopleType) && (!q || p.name.toLowerCase().includes(q))), all.length);
      break;
    }
    case 'my-name': store.setSettings({ name: el.value.trim() }); saveMe(); break;
    case 'my-phone': ui.myPhone = el.value; saveMe(); break;
    case 'my-email': ui.myEmail = el.value; saveMe(); break;
    default: break;
  }
}
app.addEventListener('input', onField);
app.addEventListener('change', (event) => {
  const el = event.target; const f = el.dataset.field; const d = ui.draft;
  const redraw = () => render();
  if (f === 'group') { ui.groupId = el.value; ui.unitId = null; ui.result = null; ui.hitBy = null; primeYards(); remember(); redraw(); }
  if (f === 'filter-group') { ui.filterGroup = el.value; redraw(); }
  if (f === 'filter-job') { ui.filterJob = el.value; redraw(); }
  if (f === 'seg-format') { const s = d.segments[Number(el.dataset.i)]; s.format = el.value; delete s.score; redraw(); }
  if (f === 'seg-score') { const s = d.segments[Number(el.dataset.i)]; if (el.value) s.score = el.value; else delete s.score; redraw(); }
  if (f === 'team-name') {
    const i = Number(el.dataset.i); const old = d.teams[i]; const name = el.value.trim();
    d.players.forEach((p) => { if (p.team === old) p.team = name; });
    d.teams[i] = name; redraw();
  }
  if (f === 'player-team') { d.players.find((p) => p.id === el.dataset.id).team = el.value; redraw(); }
  if (f === 'player-group') { d.players.find((p) => p.id === el.dataset.id).g = Number(el.value); redraw(); }
  if (f === 'crew-job') d.crew.find((c) => c.id === el.dataset.id).job = el.value;
  if (f === 'crew-group') d.crew.find((c) => c.id === el.dataset.id).g = Number(el.value);
  if (f === 'task-phase') ui.newTask.phase = el.value;
  if (f === 'task-job') ui.newTask.job = el.value;
  if (f === 'play-start' || f === 'play-count' || f === 'pick-q') redraw();
});
app.addEventListener('input', (event) => { if (event.target.dataset.field === 'pick-q') ui.pickQ = event.target.value; });

setInterval(() => { const c = document.getElementById('clock'); if (c) c.textContent = clockText(Date.now()); }, 1000);
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

try { localStorage.setItem(WS_KEY, 'crew'); } catch (e) { /* private mode */ }
if (!store.settings.name && rrProfile().name) { store.setSettings({ name: rrProfile().name }); saveMe(); }
applyTheme();
render();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('../sw.js').catch(() => {});
}
