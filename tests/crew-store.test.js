import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, blankEvent, sampleEvent, normalizeEvent } from '../crew/js/store.js';
import { segmentsOf } from '../crew/js/formats.js';
import { makeEntry } from '../crew/js/log.js';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, data };
}

test('events and entries survive a reload', () => {
  const storage = fakeStorage();
  const a = createStore(storage);
  const ev = sampleEvent(1000);
  a.saveEvent(ev);
  a.addEntry(makeEntry({ type: 'note', text: 'hi' }, { now: 5, eventId: ev.id, groupId: ev.groups[0].id, hole: 1, job: 'Notes', tz: 0 }));
  a.setSettings({ name: 'Sam' });
  const b = createStore(storage);
  assert.equal(b.events().length, 1);
  assert.equal(b.entries(ev.id).length, 1);
  assert.equal(b.entries(ev.id)[0].seq, 1);
  assert.equal(b.settings.name, 'Sam');
  assert.equal(b.settings.device, a.settings.device);
});

test('damaged storage starts clean and a full phone reports failure', () => {
  assert.equal(createStore(fakeStorage({ 'round-reel-crew-v1': '{not json' })).events().length, 0);
  const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
  assert.equal(createStore(full).saveEvent(blankEvent()), false);
});

test('deleting an event removes its log', () => {
  const s = createStore(fakeStorage());
  const ev = sampleEvent();
  s.saveEvent(ev);
  s.deleteEvent(ev.id);
  assert.equal(s.events().length, 0);
  assert.deepEqual(s.entries(ev.id), []);
});

test('sample event has four groups of four on two teams', () => {
  const ev = sampleEvent();
  assert.equal(ev.groups.length, 4);
  assert.equal(ev.players.length, 16);
  assert.equal(new Set(ev.players.map((p) => p.id)).size, 16);
  assert.equal(ev.holes.length, 18);
  assert.deepEqual(ev.holes[0], { n: 1, par: 4, yards: 320 });
  for (const g of ev.groups) assert.deepEqual(g.playerIds.map((id) => ev.players.find((p) => p.id === id).team), ['Blue', 'Blue', 'Red', 'Red']);
});

test('the sample plays three formats over eighteen holes', () => {
  const ev = sampleEvent();
  assert.deepEqual(segmentsOf(ev).map((s) => [s.format, s.from, s.to]), [['scramble', 1, 6], ['altshot', 7, 12], ['match', 13, 18]]);
  assert.equal(ev.crew.length, 4);
  assert.ok(ev.tasks.length > 5 && ev.tasks.every((t) => t.done === false));
});

test('an event saved by the first version still opens', () => {
  const old = { id: 'e1', name: 'Old', course: '', tees: '', createdAt: 1, holes: [{ n: 1, par: 4, yards: null }, { n: 2, par: 3, yards: null }],
    players: [{ id: 'a', name: 'A', team: 'Blue' }, { id: 'b', name: 'B', team: 'Red' }], groups: [{ id: 'g', name: 'Group 1', tee: '', playerIds: ['a', 'b'] }] };
  const storage = fakeStorage({ 'round-reel-crew-v1': JSON.stringify({ settings: { name: 'Sam' }, events: [old], entries: { e1: [] } }) });
  const s = createStore(storage);
  const ev = s.event('e1');
  assert.deepEqual(ev.teams, ['Blue', 'Red']);
  assert.deepEqual(segmentsOf(ev).map((x) => [x.format, x.from, x.to]), [['match', 1, 2]]);
  assert.deepEqual([ev.crew, ev.stakes.on, ev.play.count, s.people().length], [[], false, 2, 0]);
  assert.deepEqual(normalizeEvent(ev), ev, 'normalizing twice changes nothing');
});

test('people are saved once and reused', () => {
  const storage = fakeStorage();
  const s = createStore(storage);
  const p = s.savePerson({ name: '  Dana  ', type: 'Vendor', phone: '555 0100', email: 'dana@example.com', role: 'Carts' });
  s.savePerson({ name: 'Al', type: 'nonsense' });
  assert.deepEqual([p.name, p.type], ['Dana', 'Vendor']);
  const again = createStore(storage);
  assert.deepEqual(again.people().map((x) => [x.name, x.type]), [['Al', 'Player'], ['Dana', 'Vendor']]);
  again.savePerson({ ...p, phone: '555 0199' });
  assert.equal(again.people().length, 2);
  assert.equal(again.person(p.id).phone, '555 0199');
  again.deletePerson(p.id);
  assert.equal(again.people().length, 1);
});
