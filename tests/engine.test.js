import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';

function round(format, teams, scores, pars) {
  const r = E.newRound({
    format, teams, holes: 18, pars,
    players: [{ id: 'p1', name: 'Solomon', team: 0 }, { id: 'p2', name: 'John', team: 0 }, { id: 'p3', name: 'Nathaniel', team: 1 }, { id: 'p4', name: 'Ben', team: 1 }],
  });
  scores.forEach((row, h) => { r.scores[h] = { p1: row[0], p2: row[1], p3: row[2], p4: row[3], T0: row[0], T1: row[2] }; });
  r.started = true; r.hole = scores.length;
  return r;
}
const show = (r, upTo) => { const { S } = E.calc(r, upTo); return S.map((s) => E.display(r, S, s)); };

test('best ball takes the lower score of each team', () => {
  const r = round('bestball', true, [[4, 5, 4, 4], [3, 4, 5, 4], [4, 6, 4, 6]]);
  assert.deepEqual(show(r, 3), ['\u22121', 'E']);
});

test('stroke play without teams ranks every player to par', () => {
  const r = round('stroke', false, [[3, 4, 5, 6]]);
  assert.deepEqual(show(r, 1), ['\u22121', 'E', '+1', '+2']);
  const { S } = E.calc(r, 1);
  assert.equal(E.ranked(r, S)[0].name, 'Solomon');
  assert.equal(E.leadLine(r, S), 'Solomon leads');
});

test('match play shows holes up, and all square when level', () => {
  const r = round('match', true, [[3, 4, 4, 4], [4, 4, 5, 5], [5, 5, 4, 4]]);
  assert.deepEqual(show(r, 2), ['2 UP', '']);
  assert.deepEqual(show(r, 1), ['1 UP', '']);
  const level = round('match', true, [[3, 4, 4, 4], [5, 5, 4, 4]]);
  assert.deepEqual(show(level, 2), ['AS', 'AS']);
  assert.equal(E.leadLine(level, E.calc(level, 2).S), 'All square');
});

test('skins carry over when a hole is tied', () => {
  const r = round('skins', false, [[4, 4, 5, 5], [4, 4, 4, 4], [3, 4, 4, 4]]);
  const { S, carry } = E.calc(r, 3);
  assert.equal(S[0].skins, 3);
  assert.equal(carry, 0);
  assert.equal(E.calc(r, 2).carry, 2);
  assert.equal(E.boardModel(r, 2, E.DEFAULT_LOOK, 0).footer, '3 SKINS ON THIS HOLE');
});

test('stableford points: eagle 4, birdie 3, par 2, bogey 1, worse 0', () => {
  const r = round('stableford', false, [[2, 3, 4, 5], [4, 4, 4, 7]]);
  assert.deepEqual(show(r, 2), ['6 PTS', '5 PTS', '4 PTS', '1 PTS']);
});

test('a scramble is entered and scored once per team', () => {
  const r = round('scramble', true, [[3, 9, 4, 9]]);
  assert.deepEqual(E.units(r).map((u) => u.id), ['T0', 'T1']);
  assert.deepEqual(show(r, 1), ['\u22121', 'E']);
});

test('pars set per hole change the score to par', () => {
  const pars = Array(18).fill(4); pars[0] = 3; pars[1] = 5;
  const r = round('stroke', false, [[3, 3, 3, 3], [4, 5, 6, 7]], pars);
  assert.deepEqual(show(r, 2), ['\u22121', 'E', '+1', '+2']);
});

test('the board for a hole shows standings through the holes before it', () => {
  const r = round('bestball', true, [[3, 4, 4, 4], [4, 4, 4, 4]]);
  r.yards[2] = 385;
  const m = E.boardModel(r, 2, E.DEFAULT_LOOK, 3);
  assert.equal(m.hole, 3);
  assert.deepEqual(m.meta, ['PAR 4', '385 YDS']);
  assert.equal(m.now, 'SHOT 3');
  assert.deepEqual(m.rows.map((x) => [x.name, x.score, x.lead]), [['TEAM BLUE', '\u22121', true], ['TEAM RED', 'E', false]]);
  assert.equal(m.rows[0].sub, 'SOLOMON \u00b7 JOHN');
  assert.deepEqual(E.boardModel(r, 0, E.DEFAULT_LOOK, 0).rows.map((x) => x.lead), [false, false]);
});

test('the full card marks the hole winner and fills cells up to that hole', () => {
  const r = round('bestball', true, [[3, 4, 4, 4], [4, 4, 5, 4], [5, 5, 4, 6]]);
  const m = E.fullModel(r, 1);
  assert.equal(m.head, 'THROUGH 2 HOLES');
  assert.equal(m.lead, 'TEAM BLUE LEADS BY 1');
  assert.equal(m.totLabel, 'TO PAR');
  assert.equal(m.cols.length, 9);
  assert.deepEqual(m.rows[0].cells.slice(0, 3), [{ v: 3, d: -1 }, { v: 4, d: 0 }, null]);
  assert.equal(E.fullModel(r, 2).lead, 'ALL TIED');
  const mp = round('match', true, [[3, 4, 4, 4], [4, 4, 4, 4]]);
  assert.equal(E.fullModel(mp, 0).head, 'TEAM BLUE WINS THE HOLE');
  assert.equal(E.fullModel(mp, 1).head, 'HOLE HALVED');
  assert.equal(E.fullModel(mp, 1).lead, 'TEAM BLUE 1 UP');
  const sk = round('skins', false, [[4, 4, 4, 4], [3, 4, 4, 4]]);
  assert.equal(E.fullModel(sk, 0).head, 'NO WINNER, THE SKIN CARRIES OVER');
  assert.equal(E.fullModel(sk, 1).head, 'SOLOMON WINS 2 SKINS');
  assert.equal(E.fullModel(round('stroke', false, Array(12).fill([4, 4, 4, 4])), 10).cols[0].n, 10);
});

test('the timeline runs intro, clips by hole, recaps, then the final card', () => {
  const r = round('bestball', true, [[3, 4, 4, 4], [4, 4, 4, 4]]);
  r.clips = [{ id: 'a', h: 0, a: 0, b: 10 }, { id: 'b', h: 1, a: 2, b: 9 }, { id: 'c', h: 0, a: 0, b: 5 }];
  r.hole = 2; r.stage = 'play';
  let t = E.timeline(r, E.DEFAULT_LOOK);
  assert.deepEqual(t.map((x) => x.k + (x.id || '')), ['intro', 'clipa', 'clipc', 'recap', 'clipb', 'recap']);
  assert.deepEqual(t.filter((x) => x.k === 'clip').map((x) => x.shot), [1, 2, 1]);
  assert.equal(t[4].len, 7);
  r.done = true;
  t = E.timeline(r, { ...E.DEFAULT_LOOK, recap: false });
  assert.deepEqual(t.map((x) => x.k), ['intro', 'clip', 'clip', 'clip', 'final', 'winner']);
  assert.deepEqual(E.timeline(E.newRound(), E.DEFAULT_LOOK), []);
});

test('stats and awards count birdies, pars and bogeys per player', () => {
  const r = round('stroke', false, [[3, 4, 5, 4], [4, 4, 4, 6], [3, 4, 4, 4]]);
  const st = E.stats(r);
  assert.deepEqual([st[0].b, st[0].p, st[0].bo, st[0].toPar], [2, 1, 0, -2]);
  const a = E.awards(r);
  assert.equal(a[0].n, 'Solomon');
  assert.equal(a[2].n, 'John');
  assert.deepEqual(E.awards(E.newRound()), []);
});

test('setScore fills the hole with pars first and stays within 1 to 15', () => {
  const r = round('stroke', false, []);
  E.setScore(r, 0, 'p1', -1);
  assert.deepEqual(r.scores[0], { p1: 3, p2: 4, p3: 4, p4: 4 });
  for (let i = 0; i < 9; i++) E.setScore(r, 0, 'p1', -1);
  assert.equal(r.scores[0].p1, 1);
});

test('an empty team is left off the board', () => {
  const r = round('bestball', true, [[4, 4, 4, 4]]);
  r.players.forEach((p) => { p.team = 0; });
  assert.equal(E.sides(r).length, 1);
  assert.equal(E.fullModel(r, 0).head, 'THROUGH 1 HOLE');
  assert.equal(E.fullModel(r, 0).lead, '');
});

test('alternate shot is one score per team', () => {
  const r = round('altshot', true, [[4, 0, 5, 0]]);
  assert.equal(E.teamEntry(r), true);
  assert.deepEqual(E.units(r).map((u) => u.id), ['T0', 'T1']);
  assert.equal(E.calc(r, 1).S[1].toPar, 1);
});

test('modified stableford can go negative', () => {
  const r = round('modified', false, [[3, 6, 4, 5]]);
  assert.deepEqual(E.calc(r, 1).S.map((s) => s.pts), [2, -3, 0, -1]);
});

test('custom: every ball counts, strokes to par', () => {
  const r = round('custom', true, [[4, 5, 3, 4]]);
  r.custom = { name: 'Aggregate', score: 'par', count: 'total', carry: true, points: {} };
  const { S } = E.calc(r, 1);
  assert.equal(E.formatName(r), 'Aggregate');
  assert.deepEqual(S.map((s) => s.strokes), [9, 7]);
  assert.deepEqual(S.map((s) => s.toPar), [1, -1]);
});

test('custom: points with your own table, most points takes the hole', () => {
  const r = round('custom', false, [[3, 4, 5, 4]]);
  r.custom = { name: 'Birdie hunt', score: 'points', count: 'best', points: { albatross: 10, eagle: 6, birdie: 3, par: 1, bogey: 0, double: -1 } };
  const { S } = E.calc(r, 1);
  assert.deepEqual(S.map((s) => s.pts), [3, 1, 0, 1]);
  assert.equal(E.fullModel(r, 0).head, 'THROUGH 1 HOLE');
  assert.equal(E.fullModel(r, 0).lead, 'SOLOMON LEADS BY 2 PTS');
  assert.equal(E.display(r, S, S[0]), '3 PTS');
});

test('custom: skins without carry lose a tied hole', () => {
  const r = round('custom', false, [[4, 4, 5, 5], [3, 4, 4, 4]]);
  r.custom = { name: 'No carry', score: 'skins', count: 'best', carry: false, points: {} };
  assert.equal(E.calc(r, 2).S[0].skins, 1);
  r.custom.carry = true;
  assert.equal(E.calc(r, 2).S[0].skins, 2);
});

test('shots are counted per player on each hole', () => {
  const r = round('stroke', false, [[4, 4, 4, 4]]);
  r.hole = 0;
  r.clips = [{ id: 'a', h: 0, who: 'p1', a: 0, b: 2 }, { id: 'b', h: 0, who: 'p2', a: 0, b: 2 }, { id: 'c', h: 0, who: 'p1', a: 0, b: 2 }, { id: 'd', h: 1, who: 'p1', a: 0, b: 2 }];
  const clips = E.timeline(r, E.DEFAULT_LOOK).filter((x) => x.k === 'clip');
  assert.deepEqual(clips.map((x) => x.who + ':' + x.shot), ['p1:1', 'p2:1', 'p1:2']);
  assert.equal(E.nextShot(r, 0, 'p1'), 3);
  assert.equal(E.nextShot(r, 0, 'p3'), 1);
  assert.equal(E.boardModel(r, 0, E.DEFAULT_LOOK, 2, 'p1').now, 'SOLOMON \u00b7 SHOT 2');
});

test('a team ball counts shots per team', () => {
  const r = round('altshot', true, [[4, 0, 5, 0]]);
  r.clips = [{ id: 'a', h: 0, who: 'p1', a: 0, b: 2 }, { id: 'b', h: 0, who: 'p2', a: 0, b: 2 }];
  assert.equal(E.nextShot(r, 0, 'p1'), 3);
  assert.equal(E.nextShot(r, 0, 'p3'), 1);
});

test('intro clips and extras have no shot number and sit in the right place', () => {
  const r = round('stroke', false, [[4, 4, 4, 4]]);
  r.hole = 1; r.stage = 'play';
  r.clips = [
    { id: 'i', h: -1, x: true, a: 0, b: 2 }, { id: 'a', h: 0, who: 'p1', a: 0, b: 2 }, { id: 'x', h: 0, who: 'p1', x: true, a: 0, b: 2 },
    { id: 'b', h: 0, who: 'p1', a: 0, b: 2 }, { id: 'z', h: 0, who: 'p1', x: true, after: true, a: 0, b: 2 },
  ];
  const T = E.timeline(r, E.DEFAULT_LOOK);
  assert.deepEqual(T.map((x) => (x.k === 'clip' ? x.id + (x.x ? '' : x.shot) : x.k)), ['intro', 'i', 'a1', 'x', 'b2', 'recap', 'z']);
  assert.equal(E.nextShot(r, 0, 'p1'), 3);
});

test('the opening card can ride on the intro clip, and the final scorecard on a closing video', () => {
  const r = round('stroke', false, [[4, 5, 4, 6]]);
  r.holes = 1; r.hole = 0; r.stage = 'recap'; r.done = true;
  r.clips = [{ id: 'i', h: -1, x: true, a: 0, b: 8 }, { id: 'a', h: 0, who: 'p1', a: 0, b: 2 }, { id: 'e', h: 1, x: true, end: true, a: 0, b: 3 }];
  const keys = (look) => E.timeline(r, look).map((x) => (x.k === 'clip' ? x.id + (x.card ? ':' + x.card : '') : x.k));
  assert.deepEqual(keys(E.DEFAULT_LOOK), ['intro', 'i', 'a', 'recap', 'final', 'winner']);
  assert.deepEqual(keys({ ...E.DEFAULT_LOOK, introBg: 'clip', finalBg: 'clip' }), ['i:intro', 'a', 'recap', 'e:final']);
  // a short closing video is held long enough to read the scorecard
  assert.equal(E.timeline(r, { ...E.DEFAULT_LOOK, finalBg: 'clip' }).pop().len, E.FINAL_SECONDS + E.WINNER_SECONDS);
  // with nothing filmed, both fall back to the plain versions
  r.clips = [r.clips[1]];
  assert.deepEqual(keys({ ...E.DEFAULT_LOOK, introBg: 'clip', finalBg: 'clip' }), ['intro', 'a', 'recap', 'final', 'winner']);
});

test('the closing scorecard lists every hole and marks the winner', () => {
  const r = round('stroke', false, [[3, 5, 4, 6], [4, 4, 4, 4]]);
  r.holes = 9; r.done = true;
  const m = E.finalCardModel(r);
  assert.equal(m.cols.length, 9); assert.equal(m.head, 'SOLOMON WINS');
  assert.deepEqual(m.rows.map((x) => x.win), [true, false, false, false]);
  assert.deepEqual(m.rows[0].cells.slice(0, 3).map((c) => c && c.v), [3, 4, null]);
});

test('team stroke play adds up every ball on the team', () => {
  const r = round('stroke', true, [[4, 5, 4, 4], [3, 4, 5, 4]]);
  const { S } = E.calc(r, 2);
  assert.deepEqual(S.map((s) => s.strokes), [16, 17]);
  assert.deepEqual(show(r, 2), ['E', '+1']);
});

test('a shamble counts the best ball on the team', () => {
  const r = round('shamble', true, [[5, 3, 4, 6]]);
  assert.deepEqual(show(r, 1), ['\u22121', 'E']);
  assert.equal(E.teamEntry(r), false);
});

test('team stableford, skins and match play all use the best ball', () => {
  assert.deepEqual(show(round('stableford', true, [[6, 3, 4, 5]]), 1), ['3 PTS', '2 PTS']);
  assert.deepEqual(show(round('modified', true, [[6, 3, 5, 7]]), 1), ['2 PTS', '-1 PTS']);
  assert.deepEqual(show(round('skins', true, [[4, 6, 4, 5], [6, 3, 4, 4]]), 2), ['2', '0']);
  assert.deepEqual(show(round('match', true, [[6, 3, 4, 4]]), 1), ['1 UP', '']);
});

test('a match ends once a side is up by more than the holes left', () => {
  const r = round('match', true, [[3, 4, 4, 4], [3, 4, 4, 4], [4, 4, 4, 4]]); r.holes = 3;
  assert.deepEqual(E.matchResult(r).text, '2 & 1');
  assert.equal(E.leadLine(r, E.calc(r, 3).S, true), 'Team Blue wins 2 & 1');
  const full = round('match', true, [[3, 4, 4, 4], [4, 4, 3, 4], [3, 4, 4, 4]]); full.holes = 3;
  assert.equal(E.matchResult(full).text, '1 UP');
  const early = round('match', true, [[3, 4, 4, 4]]);
  assert.equal(E.matchResult(early), null);
});

test('in a scramble teammates share a stroke, and it moves on when a player hits again', () => {
  const r = round('scramble', true, []);
  const hit = (who) => { const s = E.nextShot(r, 0, who); r.clips.push({ id: 'c' + r.clips.length, h: 0, who, s, a: 0, b: 5 }); delete r.sOver; return s; };
  // Blue: one player hits the drive, then holes out. Two hits, two strokes.
  assert.deepEqual([hit('p1'), hit('p1')], [1, 2]);
  // Red: both players hit every stroke, then one putt drops. Seven hits, four strokes.
  assert.deepEqual(['p3', 'p4', 'p3', 'p4', 'p4', 'p3', 'p3'].map(hit), [1, 1, 2, 2, 3, 3, 4]);
  // the filmer can correct the next clip: p2 sat out stroke 2, so their next hit is stroke 3
  assert.equal(E.nextShot(r, 0, 'p2'), 2);
  r.sOver = { h: 0, key: E.shotKey(r, 'p2'), n: 3 };
  assert.equal(hit('p2'), 3);
  const shots = E.timeline(r, E.DEFAULT_LOOK).filter((x) => x.k === 'clip').map((x) => x.shot);
  assert.deepEqual(shots, [1, 2, 1, 1, 2, 2, 3, 3, 4, 3]);
  // alternate shot is one ball and one hit per stroke, so every clip still counts
  const alt = round('altshot', true, []); alt.clips = [{ id: 'a', h: 0, who: 'p1' }, { id: 'b', h: 0, who: 'p2' }];
  assert.equal(E.nextShot(alt, 0, 'p1'), 3);
});

test('handicap head start: a 10 playing a 5 starts five under', () => {
  const r = round('stroke', false, [[4, 4, 4, 4]]);
  r.players[0].hcp = 10; r.players[1].hcp = 5; r.players[2].hcp = 5; r.players[3].hcp = 8; r.hcp = { on: true, mode: 'start' };
  assert.equal(E.hcpMode(r), 'start');
  assert.deepEqual(show(r, 0), ['\u22125', 'E', 'E', '\u22123']);
  assert.deepEqual(show(r, 1), ['\u22125', 'E', 'E', '\u22123']);
  r.holes = 9; assert.equal(E.strokesGiven(r, 'p1'), 3); // half of 5, rounded
  assert.equal(E.formatName(r), 'Stroke Play (Net)');
});

test('handicap stroke holes: a stroke comes off on the hardest holes', () => {
  const r = round('match', false, [[5, 4, 4, 4], [5, 4, 4, 4]]); r.players = r.players.slice(0, 2);
  r.players[0].hcp = 3; r.players[1].hcp = 2; r.hcp = { on: true, mode: 'start' }; // match play cannot use a head start
  assert.equal(E.hcpMode(r), 'holes');
  r.si = { 0: 7, 1: 1 }; // hole 2 is the hardest on the card
  assert.equal(E.strokesOnHole(r, 'p1', 0), 0); assert.equal(E.strokesOnHole(r, 'p1', 1), 1);
  assert.equal(E.net(r, 1, 'p1'), 4);
  assert.deepEqual(show(r, 2), ['', '1 UP']); // lost hole 1, halved hole 2 with the stroke
  r.players[0].hcp = 22; assert.equal(E.strokesOnHole(r, 'p1', 1), 2); // 20 strokes over 18 holes: two on the hardest two
});

test('handicaps: best ball uses net scores, and a team ball game has none', () => {
  const r = round('bestball', true, [[5, 6, 4, 4]]);
  r.players[0].hcp = 18; r.hcp = { on: true, mode: 'start' };
  assert.equal(E.hcpMode(r), 'holes');
  assert.deepEqual(show(r, 1), ['E', 'E']);
  const s = round('scramble', true, [[4, 0, 4, 0]]); s.players[0].hcp = 18; s.hcp = { on: true, mode: 'holes' };
  assert.equal(E.hcpMode(s), ''); assert.deepEqual(show(s, 1), ['E', 'E']);
});

test('a tracer mark keeps its place when a clip is fitted into a frame of another shape', async () => {
  const G = await import('../js/graphics.js').catch(() => null); if (!G) return; // graphics needs a browser for fonts in some setups
  for (const contain of [false, true]) {
    const m = G.traceMap(1920, 1080, 720, 1280, contain), back = m.from(...m.to(0.3, 0.4));
    assert.ok(Math.abs(back[0] - 0.3) < 1e-9 && Math.abs(back[1] - 0.4) < 1e-9); assert.equal(m.upright, false);
  }
  assert.deepEqual(G.traceMap(1920, 1080, 1280, 720, false).to(0.5, 1), [640, 720]); assert.equal(G.traceMap(1080, 1920, 1280, 720, true).upright, true);
});

test('a course fills in pars, yardages and hole handicaps for the chosen tees', async () => {
  const C = await import('../js/courses.js');
  const data = { id: 'x', course_name: 'Test Links', city: 'Austin', state: 'TX', par: 72, holes: 18,
    holes_data: Array.from({ length: 18 }, (_, i) => ({ number: i + 1, par: [4, 5, 3][i % 3], handicap_index: ((i * 7) % 18) + 1, yardages: { blue: 400 + i, 'forward-red': 300 + i } })).reverse() };
  const c = C.shapeCourse(data);
  assert.deepEqual(c.tees.map((t) => t.name), ['Blue', 'Forward Red']);
  const r = C.applyCourse(E.newRound({ holes: 18 }), c, 'forward-red');
  assert.deepEqual([r.pars[0], r.pars[1], r.pars[2], r.yards[0], r.yards[17], r.si[1]], [4, 5, 3, 300, 317, 8]);
  assert.equal(r.course.tee, 'Forward Red');
  // on a 9 hole round the nine hole handicaps are ranked among themselves
  r.holes = 9; const ranks = Array.from({ length: 9 }, (_, h) => E.strokeIndex(r, h));
  assert.deepEqual([...ranks].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(ranks[0], 1); // hole 1 has the lowest number of the nine
});

test('a course keeps its address, rates each tee, and lets a tee change move only the distances', async () => {
  const C = await import('../js/courses.js');
  const c = C.shapeCourse({ id: 'x', course_name: 'Test Links', city: 'Austin', state: 'TX', type: 'Resort/Public', address: '1 Fairway Dr',
    tees: [{ tee_key: 'blue-male', gender: 'Male', course_rating: 72.4, slope: 131 }, { tee_key: 'blue-female', gender: 'Female', course_rating: 77, slope: 140 }],
    holes_data: Array.from({ length: 18 }, (_, i) => ({ number: i + 1, par: 4, handicap_index: i + 1, yardages: { web: 400 + i, blue: 400 + i, red: 300 + i } })) });
  assert.equal(c.address, '1 Fairway Dr'); assert.equal(c.kind, 'Resort / Public');
  assert.deepEqual(c.tees.map((t) => t.key), ['blue', 'red']); // "web" is the blue tees listed a second time
  assert.deepEqual([c.tees[0].men, c.tees[0].women, c.tees[1].men], [{ rating: 72.4, slope: 131 }, { rating: 77, slope: 140 }, undefined]);
  const r = C.applyCourse(E.newRound({ holes: 18 }), c, 'blue');
  assert.equal(C.courseEdits(r), 0);
  r.pars[0] = 5; r.yards[1] = 123; r.si[2] = 9; assert.equal(C.courseEdits(r), 3);
  C.applyCourse(r, { ...r.course, holes: r.course.card.holes, tees: r.course.card.tees }, 'red', true);
  assert.deepEqual([r.course.tee, r.pars[0], r.yards[1], r.si[2]], ['Red', 5, 301, 9]); assert.equal(C.courseEdits(r), 2);
});

test('a round can start on any hole, and the course numbers follow', async () => {
  const C = await import('../js/courses.js');
  const c = C.shapeCourse({ id: 'x', course_name: 'T', holes_data: Array.from({ length: 18 }, (_, i) => ({ number: i + 1, par: i === 8 ? 3 : 4, handicap_index: i + 1, yardages: { blue: 400 + i } })) });
  const r = E.newRound({ holes: 18 }); r.start = 8; C.applyCourse(r, c, 'blue');
  assert.deepEqual([E.holeNo(r, 0), E.holeNo(r, 9), E.holeNo(r, 10), E.holeNo(r, 17)], [9, 18, 1, 8]);
  assert.deepEqual([r.pars[0], r.yards[0], r.yards[10], r.si[0]], [3, 408, 400, 9]);
  assert.equal(E.boardModel(r, 0, { par: true, dist: true }, 1, 'p1').hole, 9);
  assert.deepEqual(E.boardModel(r, 0, { par: true, dist: true }, 1, 'p1').meta, ['PAR 3', '408 YDS']);
  const back = E.newRound({ holes: 9 }); back.start = 9; // the back nine
  assert.deepEqual([E.holeNo(back, 0), E.holeNo(back, 8)], [10, 18]);
  const mid = E.newRound({ holes: 9 }); mid.start = 4; assert.deepEqual([E.holeNo(mid, 0), E.holeNo(mid, 5)], [5, 1]);
  assert.equal(E.holeNo(E.newRound({}), 3), 4); // a round with no starting hole set starts on the 1st
});

test('captions: long speech is cut to fit, noise is dropped, and typed lines keep their timing', async () => {
  const C = await import('../js/captions.js');
  const caps = C.fitCaptions([
    { a: 0, b: 6, t: ' Alright, welcome to Sunday skins. We are on the first tee, it is a par four, and I am going with driver.' },
    { a: 6, b: 8, t: ' [BLANK_AUDIO]' }, { a: 8, b: 9, t: '(wind blowing)' }, { a: 9, b: 10, t: 'Thank you.' }, { a: 10, b: 11, t: 'Nice shot!' },
  ]);
  assert.deepEqual(caps.map((c) => c.t), ['Alright, welcome to Sunday skins. We are on the first tee, it is', 'a par four, and I am going with driver.', 'Nice shot!']);
  assert.ok(caps.every((c) => c.t.length <= 64)); assert.equal(caps[0].a, 0); assert.equal(caps[1].b, 6); assert.ok(caps[0].b > 3 && caps[0].b < 4.5);
  const clip = { a: 0, b: 11, cap: caps };
  assert.equal(C.captionLine(clip, 1), caps[0].t); assert.equal(C.captionLine(clip, 5.9), caps[1].t); assert.equal(C.captionLine(clip, 8), ''); assert.equal(C.captionAt(clip, 10.5), 'Nice shot!');
  // on the video only the few words being said show, never the whole line
  const seen = []; for (let t = 0; t < 6; t += 0.05) { const w = C.captionAt(clip, t); if (w && seen[seen.length - 1] !== w) seen.push(w); }
  assert.ok(seen.every((w) => w.split(' ').length <= 5 && w.length <= 34), seen.join(' | '));
  assert.equal(seen.join(' '), caps[0].t + ' ' + caps[1].t, 'every word is shown once, in order');
  assert.equal(seen[0], 'Alright, welcome to Sunday'); assert.equal(C.captionAt(clip, 8), '');
  assert.equal(C.captionAt({}, 1), '');
  // fixing a word keeps the timing; adding a line shares the clip out again
  const fixed = C.retime(clip, caps.map((c) => c.t).join('\n').replace('skins', 'Skins'));
  assert.deepEqual(fixed.map((c) => [c.a, c.b]), caps.map((c) => [c.a, c.b])); assert.match(fixed[0].t, /Sunday Skins/);
  assert.deepEqual(C.retime({ a: 2, b: 8, cap: [] }, 'One\n\nTwo\nThree').map((c) => [c.a, c.b, c.t]), [[2, 4, 'One'], [4, 6, 'Two'], [6, 8, 'Three']]);
  assert.deepEqual(C.retime(clip, '  '), []);
});

test('the scorecard shows the right scores when the round starts on another hole', () => {
  const r = round('stroke', false, [[3, 4, 5, 6], [4, 4, 4, 4], [5, 3, 4, 4]]); r.start = 8; // teeing off on the 9th
  const card = E.fullModel(r, 2);
  assert.deepEqual(card.cols.slice(0, 4).map((c) => c.n), [9, 10, 11, 12], 'columns are numbered from the starting hole');
  assert.deepEqual(card.rows.find((x) => x.name === 'Solomon').cells.slice(0, 4).map((c) => c && c.v), [3, 4, 5, null], 'each column reads the hole played in that spot');
  r.done = true;
  const last = E.finalCardModel(r);
  assert.deepEqual(last.rows.find((x) => x.name === 'John').cells.slice(0, 3).map((c) => c && c.v), [4, 4, 3]);
});

test('course search reads the town and state out of what was typed, and ranks the answers', async () => {
  const C = await import('../js/courses.js');
  assert.deepEqual(C.readSearch('Edgebrook golf course, Sandwich IL'), { key: ['edgebrook', 'sandwich'], state: 'IL' });
  assert.deepEqual(C.readSearch('whistling straits wisconsin'), { key: ['whistling', 'straits'], state: 'WI' });
  assert.deepEqual(C.readSearch('golf club'), { key: ['golf', 'club'], state: '' }, 'a search of only common words keeps them');
  assert.deepEqual(C.readSearch('The Links at Hiawatha Landing').key, ['hiawatha', 'landing']);
  const want = C.readSearch('edgebrook sandwich il');
  const a = C.fits({ name: 'Edgebrook Country Club', city: 'Sandwich', state: 'IL' }, want), b = C.fits({ name: 'Edgebrook Golf Course', city: 'Chicago', state: 'IL' }, want), c = C.fits({ name: 'EdgeBrook Golf Course', city: 'Brookings', state: 'SD' }, want);
  assert.ok(a > b && b > c, 'the course in the named town and state comes first');
  assert.ok(C.fits({ name: 'St Andrews Club', city: 'Boca Raton', state: 'FL' }, C.readSearch('saint andrews')) >= 4, 'Saint and St are the same word');
});

test('captions leave out a quiet song in the background and keep the talking', async () => {
  const C = await import('../js/captions.js');
  const rate = 16000, pcm = new Float32Array(rate * 12);
  const fill = (a, b, amp) => { for (let i = a * rate; i < b * rate; i++) pcm[i] = amp * Math.sin(i * 0.3) * (Math.floor(i / 2400) % 3 ? 1 : 0.1); }; // bursts with gaps, like words
  fill(0, 12, 0.02); fill(1, 4, 0.3); fill(8, 10, 0.25); // a song all the way through, and two stretches of talking over it
  const chunks = [{ a: 1, b: 4, t: 'Okay this is the third hole' }, { a: 4.5, b: 7.5, t: 'baby baby one more time' }, { a: 8, b: 10, t: 'Nice shot' }, { a: 10.5, b: 11.5, t: '\u266A la la \u266A' }];
  assert.deepEqual(C.spokenOnly(chunks, pcm, rate).map((c) => c.t), ['Okay this is the third hole', 'Nice shot']);
  // with nobody talking over it there is nothing to compare with, so quiet words are kept
  assert.equal(C.spokenOnly([{ a: 4.5, b: 7.5, t: 'a quiet word' }], pcm, rate).length, 1);
});

test('words with their own times make lines, and each short run comes on as its first word is said', async () => {
  const C = await import('../js/captions.js');
  const words = [['Nice', 1, 1.3], ['shot.', 1.3, 1.8], ['That', 3, 3.2], ['is', 3.2, 3.3], ['right', 3.3, 3.6], ['at', 3.6, 3.7], ['the', 3.7, 3.8], ['flag', 5, 5.4]].map(([t, a, b]) => ({ t, a, b }));
  const lines = C.linesFromWords(words);
  assert.deepEqual(lines.map((l) => l.t), ['Nice shot.', 'That is right at the', 'flag'], 'a sentence end and a long pause each start a new line');
  assert.deepEqual(lines[1].w, [3, 3.2, 3.3, 3.6, 3.7]);
  const clip = { cap: lines };
  assert.equal(C.captionAt(clip, 0.5), '', 'nothing before anyone speaks');
  assert.equal(C.captionAt(clip, 1.1), 'Nice shot.');
  assert.equal(C.captionAt(clip, 3.1), 'That is right at the', 'one word is never left on its own');
  const long = { cap: C.linesFromWords('we are on the first tee today and it'.split(' ').map((t, i) => ({ t, a: 10 + i, b: 10.5 + i }))) };
  assert.equal(C.captionAt(long, 10.2), 'we are on the'); assert.equal(C.captionAt(long, 13.7), 'we are on the', 'the next run waits for its own first word');
  assert.equal(C.captionAt(long, 14.1), 'first tee today and it');
  // a line retyped with a different number of words falls back to sharing the time by length
  const edited = { cap: C.retime(clip, 'Nice shot.\nThat one is right at the pin today\nflag') };
  assert.ok(C.captionAt(edited, 3.1).startsWith('That one'));
});

test('a label such as Dictated: in front of the words is never shown', async () => {
  const C = await import('../js/captions.js');
  assert.equal(C.unlabel('Dictated: nice shot'), 'nice shot'); assert.equal(C.unlabel('Speaker 1: nice shot'), 'nice shot'); assert.equal(C.unlabel('Nice shot: right at it'), 'Nice shot: right at it');
  assert.deepEqual(C.linesFromWords([['Dictated:', 0, 0.4], ['Nice', 0.5, 0.8], ['shot.', 0.8, 1.2]].map(([t, a, b]) => ({ t, a, b }))).map((l) => l.t), ['Nice shot.']);
  assert.equal(C.captionAt({ cap: [{ a: 0, b: 2, t: 'Dictated: nice shot' }] }, 1), 'nice shot', 'captions written before this are cleaned when they are drawn');
  assert.deepEqual(C.fitCaptions([{ a: 0, b: 2, t: 'Dictation: nice shot' }]).map((l) => l.t), ['nice shot']);
});

test('a round can be any number of holes from 1 to 18: a three hole match scores, closes and gives strokes in proportion', async () => {
  const E = await import('../js/engine.js');
  const r = E.newRound({ holes: 3 }); r.started = true; r.players[0].hcp = 0; r.players[1].hcp = 12; r.hcp = { on: true, mode: 'holes' };
  assert.equal(E.strokesGiven(r, r.players[1].id), 2, 'twelve strokes over eighteen is two over three');
  assert.equal([0, 1, 2].reduce((a, h) => a + E.strokesOnHole(r, r.players[1].id, h), 0), 2);
  for (let h = 0; h < 3; h++) r.scores[h] = { [r.players[0].id]: 4, [r.players[1].id]: 5 };
  r.hole = 2; r.done = true;
  const f = E.finalCardModel(r); assert.equal(f.cols.length, 3); assert.equal(E.fullModel(r, 2).cols.length, 3);
  assert.match(f.lead, /3 HOLES/); assert.equal(E.introModel(r, E.DEFAULT_LOOK).eye.includes('3 HOLES'), true);
  const T = E.timeline(r, { ...E.DEFAULT_LOOK, turn: true }); assert.ok(!T.some((x) => x.kind === 'turn'), 'no turn card in a short round'); assert.equal(T[T.length - 1].k, 'winner');
  const nine = E.newRound({ holes: 9 }); nine.players[0].hcp = 0; nine.players[1].hcp = 12; assert.equal(E.strokesGiven(nine, nine.players[1].id), 6, 'nine holes still gets half');
});

test('hole numbers run on past nine in a round of ten to seventeen holes', async () => {
  const E = await import('../js/engine.js');
  const r = E.newRound({ holes: 13 }); assert.deepEqual([0, 8, 9, 12].map((i) => E.holeNo(r, i)), [1, 9, 10, 13]);
  const s = E.newRound({ holes: 3 }); s.start = 7; assert.deepEqual([0, 1, 2].map((i) => E.holeNo(s, i)), [8, 9, 1], 'a short round still stays on its nine');
});

test('the YouTube kit: a title that keeps the result quiet, and a chapter for every hole', () => {
  const r = round('stroke', false, [[4, 5, 4, 4], [3, 4, 5, 4], [4, 6, 4, 6]]); r.players = r.players.slice(0, 2); r.holes = 3; r.pars = [4, 3, 5]; r.yards = [385, 150, 0];
  r.course = { name: 'Pine Hills' }; r.stakes = 'Loser Buys Lunch'; r.done = true;
  r.clips = [0, 1, 2].map((h) => ({ id: 'c' + h, h, who: 'p1', a: 0, b: 20 }));
  const y = E.youtubeKit(r, { ...E.DEFAULT_LOOK, holeCards: true, recap: true });
  assert.equal(y.title, 'Solomon vs John | Stroke Play at Pine Hills'); assert.equal(y.short, 'Solomon vs John | Best Shots at Pine Hills #Shorts');
  assert.equal(y.chapters[0][0], 0, 'the first chapter is at the start');
  assert.deepEqual(y.chapters.map((c) => c[1]), ['Hole 1 (Par 4, 385 yards)', 'Hole 2 (Par 3, 150 yards)', 'Hole 3 (Par 5)', 'Final Scorecard'], 'an opening card shorter than ten seconds is part of the first hole');
  assert.ok(y.chapters.every((c, i, a) => !i || c[0] - a[i - 1][0] >= 10), 'chapters are at least ten seconds apart');
  assert.match(y.description, /^Solomon and John go head to head in 3 holes of stroke play at Pine Hills\. On the line: Loser Buys Lunch\.\n\nChapters\n0:00 Hole 1 \(Par 4, 385 yards\)\n/);
  assert.match(y.description, /#golf #golfvlog #strokeplay #pinehills$/);
  assert.match(y.tags, /^golf, golf vlog, golf course vlog, stroke play, golf match, pine hills, 3 holes, solomon, john$/);
  r.players = r.players.slice(0, 1); const solo = E.youtubeKit(r, E.DEFAULT_LOOK);
  assert.equal(solo.title, 'Solomon | 3 Holes at Pine Hills'); assert.match(solo.description, /^Solomon plays 3 holes at Pine Hills, every shot on camera\./);
});

test('video ideas set the format, the sides, the cards and the words', () => {
  const d = E.newRound({ holes: 9 }); d.players.length = 1; d.look = { ...E.DEFAULT_LOOK };
  E.applyIdea(d, 'match'); assert.equal(d.format, 'match'); assert.equal(d.teams, false); assert.ok(d.look.stakes && d.look.h2h); assert.equal(d.stakes, 'Loser Buys Lunch');
  assert.equal(E.infoModel(d, d.look, 'stakes').eye, 'THE STAKES');
  E.applyIdea(d, 'scramble'); assert.equal(d.format, 'scramble'); assert.equal(d.teams, true); assert.ok(d.players.every((p) => p.team < d.teamDefs.length));
  E.applyIdea(d, 'break'); assert.equal(d.holes, 18); assert.equal(d.teams, false); assert.equal(E.infoModel(d, d.look, 'stakes').eye, 'THE CHALLENGE');
  d.players[0].name = 'Solomon'; d.course = { name: 'Pine Hills' }; assert.equal(E.youtubeKit(d, d.look).title, 'Can I Break 90? | Solomon at Pine Hills');
  d.stakes = 'Can I Break 80?'; assert.match(E.youtubeKit(d, d.look).title, /^Can I Break 80\? \| /, 'the title follows the words typed');
  E.applyIdea(d, 'ctp'); assert.ok(d.look.contest); assert.equal(d.contest.type, 'ctp'); assert.equal(E.contestHole(d), 2, 'no par 3 known yet');
  d.pars[6] = 3; assert.equal(E.contestHole(d), 6, 'the challenge moves to the first par 3 once the course is known');
  d.contest.auto = false; d.contest.h = 1; assert.equal(E.contestHole(d), 1, 'a hole picked by hand stays');
  assert.equal(E.applyIdea(d, 'nothing'), d); assert.equal(d.idea, 'ctp');
  E.applyIdea(d, 'solo'); assert.ok(!d.look.contest && !d.look.stakes && !d.look.h2h, 'the cards of the idea before are switched back off'); assert.equal(d.contest.h, 1, 'the hole picked by hand is kept');
  E.applyIdea(d, 'skins'); assert.equal(d.stakes, 'Every Hole Is Worth a Skin'); E.dropIdea(d); assert.equal(d.idea, undefined); assert.equal(d.stakes, 'Can I Break 80?', 'the words typed before come back'); assert.equal(d.format, 'skins');
  d.look.stakes = true; E.applyIdea(d, 'match'); E.dropIdea(d); assert.equal(d.look.stakes, true, 'a card that was on before the idea stays on');
  for (const x of E.IDEAS) assert.ok(E.FORMATS.some((f) => f.id === x.format) && x.name && x.players >= 1, x.id);
});

test('a Short: the best shots, upright, under a minute, ending on the winner card', () => {
  const r = round('stroke', false, [[4, 5, 4, 4], [3, 4, 5, 4], [4, 6, 4, 6]]); r.players = r.players.slice(0, 2); r.holes = 3; r.pars = [4, 4, 4]; r.done = true;
  r.clips = []; for (let h = 0; h < 3; h++) for (let n = 0; n < 6; n++) r.clips.push({ id: 'c' + h + n, h, who: n % 2 ? 'p2' : 'p1', a: 0, b: 20, dur: 20, star: true });
  r.clips[0].hit = 6; r.clips[1].tr = { t0: 9, dur: 3 };
  const look = { ...E.PRO_LOOK }, sc = E.shortCut(r, look), shots = sc.filter((x) => x.k === 'clip'), total = sc.reduce((a, x) => a + x.len, 0);
  assert.ok(total <= E.SHORT_SECONDS + 0.01, 'under a minute: ' + total);
  assert.equal(sc[sc.length - 1].k, 'winner'); assert.ok(!sc.some((x) => x.k === 'intro' || x.k === 'final' || x.replay), 'no opening card, scorecard or replay');
  assert.ok(shots.length >= 6 && shots.length < 18, 'more shots than fit are thinned out: ' + shots.length); assert.ok(shots.every((x) => x.len >= 4 - 0.01 && x.len <= 9.01));
  assert.equal(shots.find((x) => x.id === 'c00').a, 4.5, 'a shot starts just before its hit'); assert.equal(shots.find((x) => x.id === 'c01').a, 7.5, 'or just before its tracer');
  const k = E.shortLook(look); assert.equal(k.shape, 'tall'); assert.equal(k.holeCards, false); assert.equal(k.stakes, false);
  r.clips = r.clips.slice(0, 2); const two = E.shortCut(r, look); assert.equal(two.filter((x) => x.k === 'clip').length, 2); assert.ok(two.every((x) => x.k !== 'clip' || x.len <= 9.01));
  r.clips = []; assert.deepEqual(E.shortCut(r, look), []);
});

test('a label in the middle of the speech is taken out too, with each word still on its time', async () => {
  const C = await import('../js/captions.js');
  const w = (t, a) => ({ t, a, b: a + 0.2 });
  const lines = C.linesFromWords([w('Nice', 0), w('shot', 0.3), w('Transcribed:', 0.6), w('right', 0.9), w('at', 1.2), w('it.', 1.5), w('Transcribed', 2), w('by', 2.2), w('Jane', 2.4), w('Doe:', 2.6), w('Good', 3), w('putt.', 3.3)]);
  assert.deepEqual(lines.map((l) => l.t), ['Nice shot right at it.', 'Good putt.']); assert.deepEqual(lines[0].w, [0, 0.3, 0.9, 1.2, 1.5]);
  const old = { a: 0, b: 4, t: 'Nice shot Transcribed: right at it', w: [0, 1, 1.5, 2, 2.5, 3] };
  assert.deepEqual(C.scrubLine(old), { a: 0, b: 4, t: 'Nice shot right at it', w: [0, 1, 2, 2.5, 3] });
  assert.deepEqual(C.scrubCaptions([{ a: 0, b: 1, t: 'Transcribed:' }, { a: 1, b: 2, t: 'He transcribed the note: fine' }]), [{ a: 1, b: 2, t: 'He transcribed the note: fine' }], 'real speech is left alone');
  assert.equal(C.captionAt({ cap: [{ a: 0, b: 2, t: 'Transcribed: nice shot' }] }, 1), 'nice shot');
  assert.equal(C.fitCaptions([{ a: 0, b: 2, t: 'Nice one. Transcription: go in' }])[0].t, 'Nice one. go in');
});

test('a scorecard with extra or repeated holes is tidied to one of each', async () => {
  const C = await import('../js/courses.js');
  const hd = Array.from({ length: 20 }, (_, i) => ({ number: i + 1, par: 4, yardages: i < 18 ? { white: 300 + i } : {} }));
  hd.push({ number: 3, par: 5, yardages: { white: 500, blue: 520 } }); // hole 3 again, with more on it
  const c = C.shapeCourse({ id: 'x', course_name: 'Twenty Holes', holes_data: hd });
  assert.equal(c.holes.length, 18); assert.equal(c.holes[2].par, 5); assert.equal(c.holes[2].yards.blue, 520); assert.equal(c.holes[17].yards.white, 317);
  const abroad = C.shapeCourse({ id: 'y', course_name: 'Golf de Somewhere', country_iso: 'FR', holes_data: [] });
  assert.equal(abroad.city, 'FR'); assert.equal(abroad.state, '', 'a country code is never read as a state'); assert.equal(abroad.abroad, true);
});
