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
  assert.deepEqual(holeCardModel(r, 0), { no: 1, n: 1, of: 18, facts: ['PAR 4'], status: '' });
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
