import test from 'node:test';
import assert from 'node:assert/strict';
import { liveEntries, holeState, scoreName, standing, matchStatus, eventPoints, unitsOf, describe, toCSV, pointsFor } from '../crew/js/scoring.js';
import { rulesFor, segmentsOf, segmentForHole, segmentName, rulesOf, playedHoles } from '../crew/js/formats.js';
import { makeEntry, makeVoid, newId } from '../crew/js/log.js';
import { normalizeEvent } from '../crew/js/store.js';

const base = (extra = {}) => normalizeEvent({
  id: 'ev', name: 'Test', holes: [1, 2, 3, 4, 5, 6].map((n) => ({ n, par: n === 2 ? 5 : n === 3 ? 3 : 4, yards: 300 })),
  players: [{ id: 's', name: 'Solomon', team: 'Blue' }, { id: 'j', name: 'John', team: 'Blue' }, { id: 'd', name: 'Daniel', team: 'Red' }, { id: 'm', name: 'Mike', team: 'Red' }],
  groups: [{ id: 'g1', name: 'Group 1', playerIds: ['s', 'j', 'd', 'm'] }],
  tasks: [], ...extra,
});
let clock = 1000;
const shot = (unit, hole, n, result, extra = {}) =>
  makeEntry({ type: 'shot', unit, playerId: unit.startsWith('team:') ? undefined : unit, shot: n, result, ...extra }, { now: (clock += 1000), eventId: 'ev', groupId: 'g1', hole, job: 'Scorer', tz: 360 });
const play = (unit, hole, results) => results.map((r, i) => shot(unit, hole, i + 1, r));
/** Plays a hole in a given number of strokes. */
const score = (unit, hole, n) => play(unit, hole, [...Array(n - 1).fill('Fairway'), 'Holed']);

test('ids are unique', () => {
  const ids = new Set();
  for (let i = 0; i < 5000; i += 1) ids.add(newId(42));
  assert.equal(ids.size, 5000);
});

test('hole state counts strokes, penalties and stops at holed', () => {
  const st = holeState(play('s', 1, ['Penalty', 'Green', 'Holed', 'Green']), 'g1', 1, ['s', 'j']);
  assert.deepEqual(st.s, { strokes: 4, last: 'Holed', score: 4 });
  assert.deepEqual(st.j, { strokes: 0, last: null, score: null });
});

test('entries saved before team balls existed still count', () => {
  const old = makeEntry({ type: 'shot', playerId: 's', shot: 1, result: 'Holed' }, { now: 5, eventId: 'ev', groupId: 'g1', hole: 1, job: 'Scorer', tz: 0 });
  assert.equal(holeState([old], 'g1', 1, ['s']).s.score, 1);
});

test('undo removes an entry without deleting it', () => {
  const entries = play('s', 1, ['Fairway', 'Green']);
  const all = [...entries, makeVoid(entries[1], { now: 9e6, eventId: 'ev', job: 'Scorer', tz: 0 })];
  assert.equal(all.length, 3);
  assert.equal(liveEntries(all).length, 1);
  assert.equal(holeState(all, 'g1', 1, ['s']).s.strokes, 1);
});

test('score names and points', () => {
  assert.deepEqual([scoreName(3, 4), scoreName(4, 4), scoreName(3, 5), scoreName(6, 4), scoreName(8, 4), scoreName(1, 3)], ['Birdie', 'Par', 'Eagle', 'Double bogey', '+4', 'Hole in one']);
  assert.deepEqual([pointsFor(3, 4), pointsFor(4, 4), pointsFor(7, 4), pointsFor(2, 5)], [3, 2, 0, 5]);
});

test('match play uses the best ball on each side', () => {
  const ev = base();
  const g = ev.groups[0];
  assert.equal(matchStatus(ev, [], g).text, 'Not started');
  const entries = [...score('s', 1, 3), ...score('j', 1, 5), ...score('d', 1, 4), ...score('m', 1, 6)];
  assert.equal(matchStatus(ev, entries, g).text, 'Blue 1 up thru 1');
  entries.push(...score('s', 2, 6), ...score('d', 2, 5));
  assert.equal(matchStatus(ev, entries, g).text, 'All square thru 2');
  assert.equal(matchStatus(ev, score('s', 1, 3), g).text, 'Not started', 'a hole one side has not finished does not count');
});

test('a scramble is scored with one ball per team', () => {
  const ev = base({ segments: [{ format: 'scramble', count: 6 }] });
  const g = ev.groups[0];
  const R = rulesFor(ev, segmentsOf(ev)[0]);
  assert.deepEqual(unitsOf(ev, g, R).map((u) => [u.id, u.name, u.playerIds.length]), [['team:Blue', 'Blue team', 2], ['team:Red', 'Red team', 2]]);
  const entries = [...score('team:Blue', 1, 3), ...score('team:Red', 1, 4), ...score('team:Blue', 2, 5), ...score('team:Red', 2, 4)];
  assert.equal(standing(ev, entries, g, segmentsOf(ev)[0]).text, 'Blue -1, Red -1 thru 2');
  assert.equal(describe(shot('team:Blue', 1, 2, 'Green', { playerId: 'j', yards: 150 }), ev), 'Blue team, shot 2 (John), 150 yds, green');
});

test('a format can be scored another way, such as a scramble as match play', () => {
  const ev = base({ segments: [{ format: 'scramble', count: 6, score: 'holes' }] });
  const seg = segmentsOf(ev)[0];
  assert.equal(segmentName(ev, seg), 'Scramble, holes won');
  const entries = [...score('team:Blue', 1, 3), ...score('team:Red', 1, 4)];
  assert.equal(standing(ev, entries, ev.groups[0], seg).text, 'Blue 1 up thru 1');
});

test('stroke play adds up every ball, stableford gives points, skins carry', () => {
  const entries = [...score('s', 1, 4), ...score('j', 1, 5), ...score('d', 1, 4), ...score('m', 1, 4), ...score('s', 2, 4), ...score('j', 2, 5), ...score('d', 2, 6), ...score('m', 2, 6)];
  const one = (format) => { const ev = base({ segments: [{ format, count: 6 }] }); return standing(ev, entries, ev.groups[0], segmentsOf(ev)[0]).text; };
  assert.equal(one('stroke'), 'Blue E, Red +2 thru 2');
  assert.equal(one('bestball'), 'Blue -1, Red +1 thru 2');
  assert.equal(one('stableford'), 'Blue 5, Red 3 pts thru 2');
  assert.equal(one('skins'), 'Blue 2, Red 0 skins thru 2', 'hole 1 was tied, so hole 2 is worth two');
});

test('a custom game follows its own choices', () => {
  const ev = base({ segments: [{ format: 'custom', count: 6 }], custom: { name: 'Wolf Lite', score: 'points', count: 'total', points: { birdie: 10 } } });
  const seg = segmentsOf(ev)[0];
  const R = rulesFor(ev, seg);
  assert.deepEqual([R.name, R.score, R.count, R.ball, R.points.birdie, R.points.par], ['Wolf Lite', 'points', 'total', 'own', 10, 2]);
  const entries = [...score('s', 1, 3), ...score('j', 1, 4), ...score('d', 1, 4), ...score('m', 1, 4)];
  assert.equal(standing(ev, entries, ev.groups[0], seg).text, 'Blue 12, Red 4 pts thru 1');
});

test('several formats in one round, each over its own holes', () => {
  const ev = base({ segments: [{ format: 'scramble', count: 2, score: 'holes' }, { format: 'altshot', count: 2, score: 'holes' }, { format: 'match', count: 9 }] });
  const segs = segmentsOf(ev);
  assert.deepEqual(segs.map((s) => [s.format, s.from, s.to]), [['scramble', 1, 2], ['altshot', 3, 4], ['match', 5, 6]]);
  assert.equal(segmentForHole(ev, 4).format, 'altshot');
  assert.equal(rulesFor(ev, segmentForHole(ev, 5)).ball, 'own');
  const entries = [
    ...score('team:Blue', 1, 3), ...score('team:Red', 1, 4), ...score('team:Blue', 2, 5), ...score('team:Red', 2, 5),
    ...score('team:Blue', 3, 4), ...score('team:Red', 3, 3),
    ...score('s', 5, 4), ...score('d', 5, 4),
  ];
  assert.equal(standing(ev, entries, ev.groups[0], segs[0]).text, 'Blue 1 up thru 2');
  assert.equal(standing(ev, entries, ev.groups[0], segs[1]).text, 'Red 1 up thru 1');
  assert.equal(matchStatus(ev, entries, ev.groups[0], 6).text, 'All square thru 1');
  const pts = eventPoints(ev, entries);
  assert.deepEqual(pts.teams, { Blue: 1.5, Red: 1.5 });
  assert.equal(pts.text, 'Blue 1\u00bd, Red 1\u00bd');
});

test('playing nine holes from the tenth', () => {
  const holes = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, yards: null }));
  const ev = base({ holes, play: { start: 10, count: 9 }, segments: [{ format: 'match', count: 4 }, { format: 'skins', count: 99 }] });
  assert.deepEqual(playedHoles(ev).map((h) => h.n), [10, 11, 12, 13, 14, 15, 16, 17, 18]);
  assert.deepEqual(segmentsOf(ev).map((s) => [s.from, s.to]), [[10, 13], [14, 18]]);
});

test('players without teams play as themselves', () => {
  const ev = base({ players: [{ id: 's', name: 'Solomon' }, { id: 'j', name: 'John' }], groups: [{ id: 'g1', name: 'G', playerIds: ['s', 'j'] }] });
  assert.equal(matchStatus(ev, [...score('s', 1, 4), ...score('j', 1, 5)], ev.groups[0]).text, 'Solomon 1 up thru 1');
  assert.equal(eventPoints(ev, []), null);
  const solo = base({ players: [{ id: 's', name: 'Solomon' }], groups: [{ id: 'g1', name: 'G', playerIds: ['s'] }] });
  assert.equal(matchStatus(solo, score('s', 1, 5), solo.groups[0]).text, 'Solomon +1 thru 1', 'one player alone is scored to par');
});

test('rules follow the format and remember what was switched', () => {
  const ev = base({ segments: [{ format: 'scramble', count: 6 }] });
  const ids = rulesOf(ev).map((r) => r.id);
  assert.ok(ids.includes('scramble-pick') && !ids.includes('alt-order') && !ids.includes('match-concede'));
  assert.equal(rulesOf(ev).find((r) => r.id === 'mulligans').on, false);
  const changed = { ...ev, rules: { mulligans: true, 'scramble-pick': false }, customRules: [{ id: 'c1', text: 'Winner picks the music', on: true }, { id: 'c2', text: '  ' }] };
  const list = rulesOf(changed);
  assert.equal(list.find((r) => r.id === 'mulligans').on, true);
  assert.equal(list.find((r) => r.id === 'scramble-pick').on, false);
  assert.deepEqual(list.filter((r) => r.custom).map((r) => r.text), ['Winner picks the music']);
});

test('spreadsheet export', () => {
  const ev = base();
  const e = shot('s', 1, 2, 'Green', { yards: 152 });
  const note = makeEntry({ type: 'note', text: 'He said "wow", twice' }, { now: 5000, eventId: 'ev', groupId: 'g1', hole: 1, job: 'Notes', by: 'Sam', tz: 0 });
  const lines = toCSV(ev, [e, note, makeVoid(note, { now: 6000, eventId: 'ev', job: 'Notes', tz: 0 })]).trim().split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('time_iso,time_ms,group,hole,job'));
  assert.ok(lines[1].includes('Solomon') && lines[1].includes('152'));
});
