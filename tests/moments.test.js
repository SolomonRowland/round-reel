// Hole intro cards, score pop-ups and the standings bar: when each plays and what it says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newRound, timeline, holeCardModel, popWord, DEFAULT_LOOK, HOLE_SECONDS } from '../js/engine.js';

const clip = (o) => ({ id: 'c' + Math.random(), a: 0, b: 10, dur: 10, ...o });
const round = () => Object.assign(newRound({}), {
  started: true, hole: 2, pars: [4, 3, 5, ...Array(15).fill(4)],
  players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }],
  scores: { 0: { p1: 3, p2: 4 }, 1: { p1: 3, p2: 1 } },
  clips: [clip({ h: 0, who: 'p1' }), clip({ h: 0, who: 'p2' }), clip({ h: 0, who: 'p1' }), clip({ h: 1, who: 'p2' }), clip({ h: 1, who: 'p1' }), clip({ h: 2, who: 'p1' })],
});

test('a score is named only when it beats par', () => {
  assert.equal(popWord(3, 4), 'BIRDIE'); assert.equal(popWord(3, 5), 'EAGLE'); assert.equal(popWord(2, 5), 'ALBATROSS');
  assert.equal(popWord(1, 3), 'HOLE IN ONE'); assert.equal(popWord(1, 4), 'HOLE IN ONE');
  assert.equal(popWord(4, 4), ''); assert.equal(popWord(5, 4), '');
});

test('the pop-up goes on the last shot the scorer hit on a finished hole', () => {
  const T = timeline(round(), { ...DEFAULT_LOOK }).filter((x) => x.k === 'clip');
  assert.deepEqual(T.map((x) => (x.pop ? x.pop.word + ' ' + x.pop.name : '')), ['', '', 'BIRDIE Ann', 'HOLE IN ONE Bo', '', '']);
  assert.ok(!timeline(round(), { ...DEFAULT_LOOK, pops: false }).some((x) => x.pop), 'and can be turned off');
});

test('hole cards open each filmed hole and are off unless asked for', () => {
  const r = round();
  assert.ok(!timeline(r, { ...DEFAULT_LOOK }).some((x) => x.k === 'hole'));
  const T = timeline(r, { ...DEFAULT_LOOK, holeCards: true }), cards = T.filter((x) => x.k === 'hole');
  assert.deepEqual(cards.map((x) => [x.h, x.len, x.group]), [[0, HOLE_SECONDS, 'Hole 1'], [1, HOLE_SECONDS, 'Hole 2'], [2, HOLE_SECONDS, 'Hole 3']]);
  cards.forEach((c) => assert.equal(T[T.indexOf(c) + 1].k, 'clip', 'each card is followed by the first shot of its hole'));
  r.clips = r.clips.filter((c) => c.h !== 1);
  assert.deepEqual(timeline(r, { ...DEFAULT_LOOK, holeCards: true }).filter((x) => x.k === 'hole').map((x) => x.h), [0, 2], 'a hole with nothing filmed gets no card');
});

test('a hole card gives par, yards and handicap when known, and the standings after the first hole', () => {
  const r = round();
  assert.deepEqual(holeCardModel(r, 0), { no: 1, n: 1, of: 18, facts: ['PAR 4'], status: '', note: '' });
  r.yards = [0, 165]; r.si = [0, 7];
  const m = holeCardModel(r, 1);
  assert.deepEqual(m.facts, ['PAR 3', '165 YARDS', 'HANDICAP 7']); assert.equal(m.status, 'ANN LEADS BY 1');
});

test('the standings bar rides the first shot of each hole after the first, and gives way to hole cards', () => {
  const r = round();
  assert.ok(!timeline(r, { ...DEFAULT_LOOK }).some((x) => x.status));
  const T = timeline(r, { ...DEFAULT_LOOK, status: true }).filter((x) => x.k === 'clip');
  assert.deepEqual(T.map((x) => (x.status ? x.status.label + ': ' + x.status.text : '')), ['', '', '', 'THRU 1: ANN LEADS BY 1', '', 'THRU 2: BO LEADS BY 1']);
  assert.ok(!timeline(r, { ...DEFAULT_LOOK, status: true, holeCards: true }).some((x) => x.status));
});

test('the stats card sits before the winner card, counts each side, and marks the best figure in a row', async () => {
  const { statsModel, STATS_SECONDS } = await import('../js/engine.js');
  const r = Object.assign(round(), { done: true });
  assert.ok(!timeline(r, { ...DEFAULT_LOOK }).some((x) => x.k === 'stats'));
  const T = timeline(r, { ...DEFAULT_LOOK, stats: true }).map((x) => x.k);
  assert.deepEqual(T.slice(-3), ['final', 'stats', 'winner']);
  assert.equal(timeline(r, { ...DEFAULT_LOOK, stats: true }).find((x) => x.k === 'stats').len, STATS_SECONDS);
  const m = statsModel(r); // Bo: 4 and 1 on pars 4 and 3. Ann: 3 and 3.
  assert.deepEqual(m.cols.map((c) => c.name), ['BO', 'ANN']); assert.equal(m.eye, '2 HOLES \u00b7 STROKE PLAY');
  const row = (l) => m.rows.find((x) => x.label === l);
  assert.deepEqual(row('BIRDIES OR BETTER'), { label: 'BIRDIES OR BETTER', vals: ['1', '1'], best: [false, false] }, 'a tie lights nobody');
  assert.deepEqual(row('PARS').vals, ['1', '1']); assert.deepEqual(row('BEST HOLE'), { label: 'BEST HOLE', vals: ['EAGLE', 'BIRDIE'], best: [true, false] });
  assert.deepEqual(row('STROKES'), { label: 'STROKES', vals: ['5', '6'], best: [true, false] });
});

test('fade between holes marks the last item of one hole and the first of the next, and nothing else', () => {
  const r = round();
  assert.ok(!timeline(r, { ...DEFAULT_LOOK }).some((x) => x.fadeIn || x.fadeOut));
  const T = timeline(r, { ...DEFAULT_LOOK, fade: true });
  T.forEach((x, i) => { const n = T[i + 1], edge = !!n && /^Hole /.test(x.group) && /^Hole /.test(n.group) && x.group !== n.group; assert.equal(!!x.fadeOut, edge, 'out ' + i); if (n) assert.equal(!!n.fadeIn, edge, 'in ' + (i + 1)); });
  assert.equal(T.filter((x) => x.fadeIn).length, 2, 'into hole 2 and into hole 3');
});

test('the highlight reel keeps the opening card, the best shots and the closing cards', async () => {
  const { highlightReel } = await import('../js/engine.js');
  const r = Object.assign(round(), { done: true });
  // two shots beat par, which is under three, so the last shot of each hole joins them
  let T = highlightReel(r, { ...DEFAULT_LOOK, holeCards: true, status: true, stats: true, meet: true });
  assert.deepEqual(T.map((x) => x.k), ['intro', 'clip', 'clip', 'clip', 'clip', 'final', 'winner'], 'no hole cards, recaps, player cards or stats');
  assert.deepEqual(T.filter((x) => x.k === 'clip').map((x) => x.i), [2, 3, 4, 5]);
  // with three or more starred or scoring shots, only those are used
  r.clips[0].star = true;
  T = highlightReel(r, { ...DEFAULT_LOOK });
  assert.deepEqual(T.filter((x) => x.k === 'clip').map((x) => x.i), [0, 2, 3]);
  assert.ok(T.some((x) => x.pop), 'pop-ups stay on the shots that earned them');
  assert.ok(!highlightReel(r, { ...DEFAULT_LOOK, pops: false }).some((x) => x.pop));
  assert.deepEqual(highlightReel(Object.assign(round(), { clips: [] }), { ...DEFAULT_LOOK }), [], 'nothing filmed, nothing to show');
});

test('a slow-motion replay follows each starred or scoring shot, at half speed, and only when asked for', async () => {
  const { REPLAY_RATE } = await import('../js/engine.js');
  const r = round(); r.clips[1].star = true; r.clips[3].tr = { t0: 4, dur: 3 };
  assert.ok(!timeline(r, { ...DEFAULT_LOOK }).some((x) => x.replay));
  const T = timeline(r, { ...DEFAULT_LOOK, replay: true }), C = T.filter((x) => x.k === 'clip');
  assert.deepEqual(C.map((x) => (x.replay ? 'R' : '') + x.i), ['0', '1', 'R1', '2', 'R2', '3', 'R3', '4', '5'], 'after the starred shot, the birdie and the hole in one');
  const plain = C.find((x) => x.replay && x.i === 1), traced = C.find((x) => x.replay && x.i === 3);
  assert.deepEqual([plain.a, plain.b, plain.len, plain.rate], [7, 10, 6, REPLAY_RATE], 'with no tracer it is the last three seconds');
  assert.deepEqual([traced.a, traced.b], [3.5, 6.5], 'with a tracer it starts just before the hit');
  assert.ok(C.filter((x) => x.replay).every((x) => !x.pop && !x.star && !x.status), 'a replay carries no pop-up of its own');
  assert.equal(T[T.indexOf(plain) - 1].i, 1, 'and sits right after its shot');
});
test('the highlight reel takes a replay along with its shot', async () => {
  const { highlightReel } = await import('../js/engine.js');
  const r = Object.assign(round(), { done: true }); r.clips[0].star = true;
  const C = highlightReel(r, { ...DEFAULT_LOOK, replay: true }).filter((x) => x.k === 'clip');
  assert.deepEqual(C.map((x) => (x.replay ? 'R' : '') + x.i), ['0', 'R0', '2', 'R2', '3', 'R3']);
  assert.ok(!highlightReel(r, { ...DEFAULT_LOOK }).some((x) => x.replay));
});

test('a player\'s own filmed intro plays in the opening with their card on it, and they get no second card', async () => {
  const E = await import('../js/engine.js');
  const r = E.newRound({}); r.started = true; r.players = [{ id: 'p1', name: 'John Doe' }, { id: 'p2', name: 'Sam Lee' }]; r.hole = 0; r.stage = 'play';
  r.clips = [{ id: 'b', h: -1, x: true, pid: 'p2', a: 0, b: 6, dur: 6 }, { id: 'a', h: -1, x: true, a: 0, b: 5, dur: 5 }, { id: 's', h: 0, who: 'p1', a: 0, b: 4, dur: 4 }];
  const open = (look) => E.timeline(r, { ...E.DEFAULT_LOOK, ...look }).filter((x) => x.group === 'Open');
  let T = open({});
  assert.deepEqual(T.map((x) => x.label), ['Intro', 'Intro clip', 'Sam'], 'the round intro first, then the player');
  assert.deepEqual(T[2].meet, [{ pid: 'p2', at: 0.3, dur: 4.7 }], 'the card slides out a second before a short clip ends'); assert.ok(!T[1].meet);
  T = open({ meet: true });
  assert.deepEqual(T[1].meet.map((x) => x.pid), ['p1'], 'only the player with no clip of their own is introduced over the round intro');
  assert.equal(T.filter((x) => (x.meet || []).some((m) => m.pid === 'p2')).length, 1);
});

test('the extra cards are off to begin with outside Pro Layout, and each lands in its place when switched on', async () => {
  const E = await import('../js/engine.js');
  for (const k of ['stakes', 'flyover', 'contest', 'turn', 'lower', 'potr', 'h2h', 'outro']) { assert.equal(E.DEFAULT_LOOK[k], false, k); assert.equal(E.PRO_LOOK[k], ['turn', 'lower', 'outro'].includes(k), k + ' in Pro Layout'); } assert.equal(E.PRO_LOOK.bag, false, 'the bag card is not in Pro Layout');
  assert.equal(E.PRO_LOOK.counter, '');
  const r = E.newRound({}); r.holes = 18; r.pars = Array(18).fill(4); r.yards = {}; r.started = true; r.done = true; r.hole = 17;
  r.players = [{ id: 'a', name: 'Ann', nick: 'Ace' }, { id: 'b', name: 'Bo' }]; r.scores = {};
  for (let h = 0; h < 18; h++) r.scores[h] = { a: 4 - (h === 1 ? 1 : 0), b: 5 };
  r.clips = [{ id: 'c1', h: 0, who: 'a', a: 0, b: 5, yd: 250 }, { id: 'c2', h: 0, who: 'b', a: 0, b: 5, yd: 230 }, { id: 'c3', h: 0, who: 'a', a: 0, b: 5, club: 'putter' }, { id: 'c4', h: 1, who: 'a', a: 0, b: 5 }];
  const plain = E.timeline(r, { ...E.PRO_LOOK, ...E.EXTRA_OFF }); assert.ok(!plain.some((x) => x.k === 'info' || x.lower || x.count || x.fly), 'with them off, none is shown');
  const pro = E.timeline(r, { ...E.PRO_LOOK }); assert.deepEqual(pro.filter((x) => x.k === 'info').map((x) => x.kind), ['turn', 'outro'], 'Pro Layout carries the ones every round has'); assert.ok(pro.some((x) => x.lower), 'and the name tag');
  const on = { ...E.DEFAULT_LOOK, stakes: true, flyover: true, contest: true, turn: true, lower: true, potr: true, bag: true, h2h: true, counter: 'putts', outro: true };
  // nothing filled in: the cards with nothing to say are left out
  let T = E.timeline(r, on); assert.deepEqual(T.filter((x) => x.k === 'info').map((x) => x.kind), ['h2h', 'turn', 'potr', 'outro']);
  r.stakes = 'Loser Buys Lunch'; r.me = 'a'; r.bag = { driver: 240, '7i': 150, pw: 110 }; r.contest = { h: 0, type: 'ld', v: {} };
  T = E.timeline(r, on); const kinds = T.map((x) => (x.k === 'info' ? x.kind : x.k));
  assert.deepEqual(kinds.slice(0, 5), ['intro', 'h2h', 'bag', 'stakes', 'hole']); assert.equal(T[4].fly, false, 'no course photo, so the plain hole card'); r.bgs = ['bg1']; assert.equal(E.timeline(r, on)[4].fly, true, 'with a course photo it is a flyover'); r.bgs = [];
  assert.ok(kinds.indexOf('contest') > kinds.indexOf('clip') && kinds.indexOf('contest') < kinds.indexOf('recap'), 'the challenge comes after the shots and before the scorecard');
  assert.deepEqual(kinds.slice(-4), ['final', 'potr', 'winner', 'outro']);
  const turnAt = kinds.indexOf('turn'); assert.equal(T[turnAt - 1].h, 8, 'the turn card follows hole 9');
  // Longest Drive reads the tee shots when nothing is typed, and a typed figure wins
  assert.deepEqual(E.contestRows(r).map((x) => [x.p.id, x.n]), [['a', 250], ['b', 230]]);
  r.contest.v = { b: 275 }; assert.deepEqual(E.contestRows(r).map((x) => x.p.id), ['b', 'a']);
  r.contest.type = 'ctp'; r.contest.v = { a: 12, b: 4.5 }; assert.equal(E.infoModel(r, on, 'contest').rows[0].label, 'BO'); assert.equal(E.infoModel(r, on, 'contest').rows[0].val, '4.5 FT');
  // a name tag on each player's first shot only, and the putt count going into each shot
  const shots = T.filter((x) => x.k === 'clip'); assert.deepEqual(shots.map((x) => (x.lower ? x.lower.name : '')), ['ANN', 'BO', '', '']);
  assert.equal(shots[0].lower.sub, 'ACE'); assert.deepEqual(shots.map((x) => x.count && x.count.val), ['0', '0', '0', '1']);
  assert.equal(E.countFor(r, { counter: 'pars' }, 3, 'a', 9).val, '3 OF 3'); assert.equal(E.countFor(r, { counter: 'birdies' }, 3, 'a', 9).val, '1'); assert.equal(E.countFor(r, { counter: 'pars' }, 0, 'a', 0), null, 'nothing to count before a hole is scored');
  const best = E.infoModel(r, on, 'potr'); assert.equal(best.title, 'ANN'); assert.ok(best.rows.some((x) => x.label === 'LONGEST SHOT NOTED' && x.val === '250 YDS'));
  // the record comes from finished rounds between the same two names
  const old = JSON.parse(JSON.stringify(r)); old.id = 'old'; assert.deepEqual(E.recordOf(r, [old, r]), [1, 0, 0]);
  assert.equal(E.infoModel({ ...r, holes: 9 }, on, 'turn'), null, 'no turn in a nine hole round');
  assert.ok(!E.highlightReel(r, on).some((x) => x.k === 'info' || x.lower || x.count), 'the highlight reel leaves them out');
});

test('Set Score: the board counts a hole from the marked moment, with a tag for what was made', async () => {
  const E = await import('../js/engine.js');
  const r = round(); r.clips[1].sc = 6; r.clips[2].sc = 7.5; // Bo's par putt at 6 seconds, then Ann's birdie putt at 7.5
  const T = E.timeline(r, { ...DEFAULT_LOOK, replay: true }).filter((x) => x.k === 'clip' && x.h === 0);
  const [a1, b1, a2, rep] = T;
  assert.equal(a1.set, undefined); assert.equal(a1.settled, undefined);
  assert.deepEqual(b1.set, { at: 6, ids: ['p2'], tag: { word: 'PAR', name: 'Bo', color: b1.set.tag.color, d: 0 } });
  assert.deepEqual(a2.settled, ['p2']); assert.deepEqual(a2.set.ids, ['p2', 'p1']); assert.equal(a2.set.tag.word, 'BIRDIE'); assert.equal(a2.set.at, 7.5);
  assert.ok(a2.pop && a2.pop.off, 'the tag says it, so the pop-up at the end of the shot is not drawn');
  assert.ok(rep.replay); assert.deepEqual(rep.settled, ['p2', 'p1'], 'the replay keeps the new score');
  const score = (settled) => Object.fromEntries(E.boardModel(r, 0, DEFAULT_LOOK, 1, 'p1', null, settled).rows.map((x) => [x.name, x.score]));
  assert.deepEqual(score(), { ANN: 'E', BO: 'E' }); assert.deepEqual(score(['p2']), { ANN: 'E', BO: 'E' }, 'a par changes nothing');
  assert.deepEqual(score(['p2', 'p1']), { ANN: '\u22121', BO: 'E' }, 'the birdie counts from its moment');
  // a moment outside what is kept of the clip does nothing
  r.clips[2].sc = 12; assert.equal(E.timeline(r, { ...DEFAULT_LOOK }).filter((x) => x.h === 0 && x.k === 'clip')[2].set, undefined);
  // match play is decided between the sides: the board changes for both at the last moment marked on the hole
  const m = round(); m.format = 'match'; m.clips[1].sc = 6; m.clips[2].sc = 7.5;
  if (E.rules(m).score === 'holes') { const M = E.timeline(m, { ...DEFAULT_LOOK }).filter((x) => x.k === 'clip' && x.h === 0); assert.deepEqual(M[1].set.ids, []); assert.deepEqual(M[2].set.ids, ['p1', 'p2']); }
  assert.equal(E.resultWord(6, 4), 'DOUBLE BOGEY'); assert.equal(E.resultWord(1, 3), 'HOLE IN ONE'); assert.equal(E.resultWord(8, 4), '+4');
});
