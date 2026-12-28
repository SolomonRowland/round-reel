// Multiple Formats: a different game on each stretch of holes, each scored by its own rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newRound, stretches, at, rules, calc, display, units, teamEntry, got, sideHole, sides, boardModel, fullModel, finalModel, finalCardModel, holeCardModel, introModel, matchResult, commitHole, stretchResults, formatName, stats, DEFAULT_LOOK, nextShot } from '../js/engine.js';

const two = (segs, holes = 9) => { const r = newRound(); r.format = 'multi'; r.segs = segs; r.holes = holes; r.teams = false; r.players = [{ id: 'p1', name: 'Sam', team: 0 }, { id: 'p2', name: 'Nate', team: 1 }]; r.pars = Array(18).fill(4); return r; };
const score = (r, h, a, b) => { r.scores[h] = { p1: a, p2: b }; };

test('stretches always cover the round exactly', () => {
  const r = two([{ format: 'stroke', n: 3 }, { format: 'match', n: 3 }, { format: 'skins', n: 3 }]);
  assert.deepEqual(stretches(r).map((x) => [x.format, x.from, x.to]), [['stroke', 0, 3], ['match', 3, 6], ['skins', 6, 9]]);
  r.holes = 18; assert.deepEqual(stretches(r).map((x) => x.to - x.from), [6, 6, 6], 'a longer round keeps the shares');
  r.holes = 2; assert.deepEqual(stretches(r).map((x) => [x.from, x.to]), [[0, 1], [1, 2]], 'never more stretches than holes');
  r.holes = 9; r.segs = null; assert.deepEqual(stretches(r).map((x) => [x.format, x.to - x.from]), [['stroke', 5], ['match', 4]], 'a round with none set gets two halves');
  r.segs = [{ format: 'multi', n: 4 }, { format: 'nope', n: 5 }]; assert.deepEqual(stretches(r).map((x) => x.format), ['stroke', 'stroke']);
  const plain = newRound(); assert.equal(at(plain, 3), plain, 'a round with one format is left alone');
});

test('each hole is scored by the game of its own stretch, and the board starts again', () => {
  const r = two([{ format: 'stroke', n: 3 }, { format: 'match', n: 3 }, { format: 'skins', n: 3 }]);
  assert.equal(formatName(r), 'Multiple Formats');
  assert.equal(rules(at(r, 0)).score, 'par'); assert.equal(rules(at(r, 4)).score, 'holes'); assert.equal(rules(at(r, 8)).score, 'skins');
  score(r, 0, 4, 5); score(r, 1, 4, 4); score(r, 2, 3, 5); // Sam is three ahead on strokes
  score(r, 3, 5, 4); score(r, 4, 5, 4);                     // Nate two up in the match
  r.hole = 5;
  const look = { ...DEFAULT_LOOK };
  assert.deepEqual(boardModel(r, 2, look, 0).rows.map((x) => x.score), ['E', '+1']);
  const b3 = boardModel(r, 3, look, 0); assert.deepEqual(b3.rows.map((x) => x.score), ['AS', 'AS'], 'the match starts level whatever the strokes say');
  const b5 = boardModel(r, 5, look, 0); assert.deepEqual(b5.rows.map((x) => [x.name, x.score]), [['SAM', '\u2013'], ['NATE', '2 UP']]);
  const f = fullModel(r, 2); assert.equal(f.totLabel, 'TO PAR'); assert.equal(f.lead, 'STROKE PLAY: SAM WINS', 'the last hole of a stretch says how it ended');
  assert.equal(fullModel(r, 4).totLabel, 'MATCH'); assert.equal(fullModel(r, 4).lead, 'NATE 2 UP');
  assert.equal(holeCardModel(r, 3).status, 'MATCH PLAY \u00b7 HOLES 4\u20136', 'a new stretch opens on its game');
  assert.equal(holeCardModel(r, 4).status, 'NATE 1 UP');
  assert.match(introModel(r, look).sub, /Holes 1\u20133 Stroke Play.*Holes 4\u20136 Match Play.*Holes 7\u20139 Skins/);
});

test('the round goes to the side that wins the most stretches', () => {
  const r = two([{ format: 'stroke', n: 3 }, { format: 'match', n: 3 }, { format: 'skins', n: 3 }]);
  score(r, 0, 4, 5); score(r, 1, 4, 4); score(r, 2, 3, 5);
  score(r, 3, 5, 4); score(r, 4, 5, 4); score(r, 5, 4, 4);
  score(r, 6, 4, 4); score(r, 7, 3, 4); score(r, 8, 4, 4); // Sam takes two skins with the carry, the last is left
  r.done = true; r.hole = 8;
  assert.deepEqual(matchResult(at(r, 4)).text, '2 & 1', 'a match over one stretch ends with the stretch');
  let c = calc(r, 3); assert.deepEqual(c.S.map((s) => s.games), [1, 0]);
  c = calc(r, 5); assert.deepEqual(c.S.map((s) => s.games), [1, 0], 'a stretch counts once it is over');
  c = calc(r, 9); assert.deepEqual(c.S.map((s) => s.games), [2, 1]);
  assert.deepEqual(c.S.map((s) => display(r, c.S, s)), ['2', '1']);
  assert.equal(c.S[0].strokes, 36); assert.equal(c.S[1].strokes, 38);
  const fin = finalModel(r); assert.equal(fin.title, 'SAM WINS 2 TO 1'); assert.match(fin.sub, /Stroke Play: Sam wins.*Match Play: Nate wins 2 & 1.*Skins: Sam wins/);
  const card = finalCardModel(r); assert.equal(card.totLabel, 'GAMES'); assert.equal(card.rows[0].name, 'Sam'); assert.equal(card.rows[0].total, '2'); assert.equal(card.cols.length, 9);
  assert.deepEqual(stretchResults(r).map((x) => x.holes), ['1\u20133', '4\u20136', '7\u20139']);
  // a tied stretch gives nobody a game
  score(r, 7, 4, 4); c = calc(r, 9); assert.deepEqual(c.S.map((s) => s.games), [1, 1]); assert.equal(finalModel(r).title, 'IT ENDS IN A TIE');
});

test('a team stretch takes one score per team, and the next one a score per player', () => {
  const r = newRound(); r.format = 'multi'; r.holes = 4; r.teams = true; r.pars = Array(18).fill(4);
  r.segs = [{ format: 'scramble', n: 2 }, { format: 'bestball', n: 2 }];
  r.teamDefs = [{ name: 'Us', color: 'Green' }, { name: 'Them', color: 'Yellow' }];
  r.players = [{ id: 'p1', name: 'Sam', team: 0 }, { id: 'p2', name: 'Nate', team: 0 }, { id: 'p3', name: 'Ann', team: 1 }, { id: 'p4', name: 'Bo', team: 1 }];
  assert.equal(teamEntry(at(r, 0)), true); assert.equal(teamEntry(at(r, 2)), false);
  assert.deepEqual(units(at(r, 1)).map((u) => u.id), ['T0', 'T1']); assert.deepEqual(units(at(r, 2)).map((u) => u.id), ['p1', 'p2', 'p3', 'p4']);
  commitHole(r, 0); assert.deepEqual(Object.keys(r.scores[0]), ['T0', 'T1']);
  commitHole(r, 2); assert.deepEqual(Object.keys(r.scores[2]), ['p1', 'p2', 'p3', 'p4']);
  r.scores[0] = { T0: 3, T1: 4 }; r.scores[1] = { T0: 4, T1: 4 }; r.scores[2] = { p1: 5, p2: 3, p3: 4, p4: 4 }; r.scores[3] = { p1: 4, p2: 4, p3: 4, p4: 6 };
  const S = sides(r);
  assert.equal(sideHole(r, S[0], 0), 3); assert.equal(sideHole(r, S[0], 2), 3, 'best ball on the second stretch');
  assert.equal(got(r, 0, 'p2'), 3, 'a player takes the team ball on a scramble hole'); assert.equal(got(r, 2, 'T1'), 4);
  assert.deepEqual(stats(r).map((u) => u.st), [16, 14, 16, 18]);
  const c = calc(r, 4); assert.deepEqual(c.S.map((s) => s.games), [2, 0]); assert.equal(finalModel(r).title, 'US WINS 2 TO 0');
  // shots are counted per team while the team plays one ball, and per player after it
  r.clips = [{ id: 'a', h: 0, who: 'p1', s: 1, a: 0, b: 5 }, { id: 'b', h: 2, who: 'p1', a: 0, b: 5 }];
  assert.equal(nextShot(r, 0, 'p2'), 1, 'a teammate hits the same stroke in the scramble'); assert.equal(nextShot(r, 2, 'p2'), 1); assert.equal(nextShot(r, 2, 'p1'), 2);
});

test('one player alone plays for a total, with no games to win', () => {
  const r = two([{ format: 'match', n: 2 }, { format: 'stableford', n: 2 }], 4); r.players = [r.players[0]];
  for (let h = 0; h < 4; h++) r.scores[h] = { p1: 4 + (h === 1) };
  const c = calc(r, 4); assert.equal(display(r, c.S, c.S[0]), '+1'); assert.match(finalModel(r).title, /ROUND TOTAL: 17/);
});
