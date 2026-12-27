// Everything is saved on the phone first, so the app keeps working with no signal.
import { newId } from './log.js';
import { DEFAULT_TASKS, PERSON_TYPES, newCustom } from './formats.js';

const KEY = 'round-reel-crew-v1'; // kept apart from the Phone workspace's own data

const DEFAULTS = () => ({
  settings: { name: '', device: newId() },
  people: [],
  events: [],
  entries: {},
});

export function createStore(storage) {
  let data = DEFAULTS();
  try {
    const raw = storage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      data = { ...DEFAULTS(), ...parsed, settings: { ...DEFAULTS().settings, ...(parsed.settings || {}) } };
      data.events = (data.events || []).map(normalizeEvent);
      data.people = (data.people || []).map(normalizePerson);
    }
  } catch (e) {
    data = DEFAULTS();
  }

  const save = () => {
    try {
      storage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  };

  return {
    get settings() { return data.settings; },
    setSettings(patch) { data.settings = { ...data.settings, ...patch }; return save(); },
    events() { return data.events; },
    event(id) { return data.events.find((e) => e.id === id) || null; },
    saveEvent(event) {
      const clean = normalizeEvent(event);
      const i = data.events.findIndex((e) => e.id === clean.id);
      if (i >= 0) data.events[i] = clean; else data.events.push(clean);
      if (!data.entries[event.id]) data.entries[event.id] = [];
      return save();
    },
    deleteEvent(id) {
      data.events = data.events.filter((e) => e.id !== id);
      delete data.entries[id];
      return save();
    },
    people() { return data.people.slice().sort((a, b) => a.name.localeCompare(b.name)); },
    person(id) { return data.people.find((p) => p.id === id) || null; },
    savePerson(person) {
      const clean = normalizePerson(person);
      const i = data.people.findIndex((p) => p.id === clean.id);
      if (i >= 0) data.people[i] = clean; else data.people.push(clean);
      return save() ? clean : null;
    },
    /** Removes someone from the list. Events they were already part of keep their name. */
    deletePerson(id) { data.people = data.people.filter((p) => p.id !== id); return save(); },
    entries(eventId) { return data.entries[eventId] || []; },
    addEntry(entry) {
      if (!data.entries[entry.eventId]) data.entries[entry.eventId] = [];
      const list = data.entries[entry.eventId];
      entry.seq = list.length + 1;
      list.push(entry);
      return save();
    },
    exportAll() { return JSON.parse(JSON.stringify(data)); },
  };
}

export function normalizePerson(p) {
  return {
    id: p.id || newId(),
    name: String(p.name || '').trim(),
    type: PERSON_TYPES.includes(p.type) ? p.type : 'Player',
    phone: String(p.phone || '').trim(),
    email: String(p.email || '').trim(),
    role: String(p.role || '').trim(),
    notes: String(p.notes || '').trim(),
    me: !!p.me,
  };
}

export function defaultTasks(now = Date.now()) {
  return DEFAULT_TASKS.map(([phase, text, job], i) => ({ id: newId(now + i), phase, text, job, done: false }));
}

/** Fills in anything an older saved event does not have yet, so every screen can rely on the same shape. */
export function normalizeEvent(ev) {
  const holes = ev.holes && ev.holes.length ? ev.holes : blankHoles();
  const out = {
    date: '', course: '', tees: '', name: '', createdAt: Date.now(),
    ...ev,
    holes,
    play: { start: 1, count: holes.length, ...(ev.play || {}) },
    players: (ev.players || []).map((p) => ({ personId: '', team: '', ...p })),
    groups: (ev.groups || []).map((g) => ({ tee: '', ...g, playerIds: g.playerIds || [] })),
    crew: ev.crew || [],
    segments: ev.segments && ev.segments.length ? ev.segments : [{ format: 'match', count: holes.length }],
    custom: { ...newCustom(), ...(ev.custom || {}) },
    stakes: { on: false, text: '', ...(ev.stakes || {}) },
    rules: ev.rules || {},
    customRules: ev.customRules || [],
    tasks: ev.tasks || defaultTasks(),
  };
  const named = [...new Set(out.players.map((p) => p.team).filter(Boolean))];
  out.teams = [...new Set([...(ev.teams || []), ...named])];
  return out;
}

function blankHoles() {
  const holes = [];
  for (let n = 1; n <= 18; n += 1) holes.push({ n, par: 4, yards: null });
  return holes;
}

export function blankEvent(now = Date.now()) {
  return normalizeEvent({ id: newId(now), name: '', date: '', course: '', tees: '', holes: blankHoles(), players: [], teams: ['Blue', 'Red'], groups: [], createdAt: now });
}

/** A ready-made event to try the app with. Hole data for 1 to 7 is Edgebrook's white tees. */
export function sampleEvent(now = Date.now()) {
  const ev = blankEvent(now);
  ev.name = 'Sample: Blue v Red';
  ev.course = 'Edgebrook Country Club, Sandwich, Illinois';
  ev.tees = 'White';
  const known = [[4, 320], [5, 475], [3, 175], [4, 330], [4, 419], [5, 475], [4, 335]];
  known.forEach(([par, yards], i) => { ev.holes[i] = { n: i + 1, par, yards }; });
  const names = [['Solomon', 'John', 'Daniel', 'Mike'], ['Aaron', 'Ben', 'Caleb', 'Drew'], ['Eli', 'Finn', 'Grant', 'Hank'], ['Isaac', 'Jake', 'Kyle', 'Luke']];
  const tees = ['8:00 AM', '8:10 AM', '8:20 AM', '8:30 AM'];
  names.forEach((four, g) => {
    const ids = four.map((name, i) => {
      const p = { id: newId(now + g * 10 + i), personId: '', name, team: i < 2 ? 'Blue' : 'Red' };
      ev.players.push(p);
      return p.id;
    });
    ev.groups.push({ id: newId(now + 100 + g), name: 'Group ' + (g + 1), tee: tees[g], playerIds: ids });
  });
  // Three formats in one round, Ryder Cup style.
  ev.segments = [{ format: 'scramble', count: 6, score: 'holes' }, { format: 'altshot', count: 6, score: 'holes' }, { format: 'match', count: 6 }];
  ev.stakes = { on: true, text: 'Losing team buys lunch' };
  [['Sam', 'Event lead', ''], ['Riley', 'Scorer', 0], ['Jordan', 'Camera', 0], ['Casey', 'Audio', 0]].forEach(([name, job, g], i) => {
    ev.crew.push({ id: newId(now + 200 + i), personId: '', name, job, groupId: g === '' ? '' : ev.groups[g].id });
  });
  return normalizeEvent(ev);
}
