// Player introduction cards: who gets one, when it plays, and what it says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newRound, timeline, meetModel, DEFAULT_LOOK, MEET_SECONDS, INTRO_SECONDS } from '../js/engine.js';

const round = (clips = []) => Object.assign(newRound({}), { started: true, players: [{ id: 'p1', name: 'Dod King', hcp: 8, known: 'Charity scrambles', fun: 'Allergic to golf tees' }, { id: 'p2', name: 'Sam', hcp: 0 }, { id: 'p3', name: '' }], clips });
const clip = (o) => ({ id: 'c' + Math.random(), a: 0, b: 10, dur: 10, ...o });

test('with introductions off, nothing is added to the video', () => {
  assert.ok(!timeline(round(), { ...DEFAULT_LOOK }).some((x) => x.k === 'meet' || x.meet));
});

test('with no filmed intro, each player gets a card of their own after the opening card and before hole 1', () => {
  const T = timeline(round([clip({ h: 0, who: 'p1' })]), { ...DEFAULT_LOOK, meet: true });
  assert.deepEqual(T.map((x) => x.k), ['intro', 'meet', 'meet', 'meet', 'clip']);
  assert.deepEqual(T.filter((x) => x.k === 'meet').map((x) => [x.pid, x.len, x.group]), [['p1', MEET_SECONDS, 'Open'], ['p2', MEET_SECONDS, 'Open'], ['p3', MEET_SECONDS, 'Open']]);
});

test('over a filmed intro the cards play one after another, and players it has no room for follow it', () => {
  const r = round([clip({ h: -1, x: true, b: 9 }), clip({ h: 0, who: 'p1' })]);
  let T = timeline(r, { ...DEFAULT_LOOK, meet: true }); // the opening card plays first, on its own
  assert.deepEqual(T.map((x) => x.k), ['intro', 'clip', 'meet', 'clip']);
  assert.deepEqual(T[1].meet, [{ pid: 'p1', at: 0.4 }, { pid: 'p2', at: 0.4 + MEET_SECONDS }], 'two fit in nine seconds');
  assert.equal(T[2].pid, 'p3');
  T = timeline(r, { ...DEFAULT_LOOK, meet: true, introBg: 'clip' }); // the opening card plays over the clip, so the players wait for it
  assert.deepEqual(T.map((x) => x.k), ['clip', 'meet', 'meet', 'clip']);
  assert.deepEqual(T[0].meet, [{ pid: 'p1', at: INTRO_SECONDS }]);
  // a voice-only intro has no picture to put a card beside
  T = timeline(round([clip({ h: -1, x: true, au: true })]), { ...DEFAULT_LOOK, meet: true });
  assert.ok(!T[0].meet); assert.equal(T.filter((x) => x.k === 'meet').length, 3);
});

test('a card says who the player is, and leaves out what was not filled in', () => {
  const r = round();
  assert.deepEqual(meetModel(r, 'p1'), { id: 'p1', n: 1, of: 3, color: meetModel(r, 'p1').color, initial: 'D', first: 'DOD', last: 'KING', nick: '', facts: [['HANDICAP', '8']], known: 'Charity scrambles', fun: 'Allergic to golf tees' });
  const two = meetModel(r, 'p2'); assert.equal(two.first, ''); assert.equal(two.last, 'SAM'); assert.deepEqual(two.facts, [], 'a zero handicap is not shown unless handicaps are in play');
  assert.equal(meetModel(r, 'p3').last, '3', 'an unnamed player is Player 3'); assert.equal(meetModel(r, 'p3').first, 'PLAYER');
  assert.equal(meetModel(r, 'nobody'), null);
  r.hcp = { on: true }; assert.deepEqual(meetModel(r, 'p2').facts, [['HANDICAP', '0']]);
});

test('a nickname, a home town and a handicap to one decimal go on the card', () => {
  const r = round(); Object.assign(r.players[0], { nick: 'The California King', from: 'San Diego, California', hcpx: 10.5, hcp: 11 });
  const m = meetModel(r, 'p1'); assert.equal(m.nick, 'The California King'); assert.deepEqual(m.facts, [['HANDICAP', '10.5'], ['FROM', 'SAN DIEGO, CALIFORNIA']]);
});
