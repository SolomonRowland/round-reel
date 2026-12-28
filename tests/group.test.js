// Group Round: the invite, the note that travels with each clip, and sorting a camera's clips into holes by time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { invite, readInvite, clipName, readName, tail, readTail, TAIL_MAX, placeHole, placeIndex, cameras } from '../js/group.js';

const MIN = 60000, T0 = 1800000000000;
const round = (over = {}) => ({ id: 'rabc123', holes: 18, hole: 2, done: false, players: [{ id: 'p1', name: 'Solomon', team: 0 }, { id: 'p2', name: 'Nathaniel', team: 1 }], clips: [], ...over });
const clip = (h, min, extra = {}) => ({ id: 'c' + h + '_' + min, h, who: 'p1', t: T0 + min * MIN, dur: 10, ...extra });

test('an invite survives the trip, as a code or inside a link', () => {
  const r = round({ course: { name: 'Hermitage Golf Course' }, start: 9 }), code = invite(r, 'Solomon Rowland', 'tall');
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  for (const text of [code, 'https://round-reel.roveloper.com/#join/' + code, '  #join/' + code + '\n']) {
    const got = readInvite(text);
    assert.equal(got.rid, 'rabc123'); assert.equal(got.owner, 'Solomon Rowland'); assert.equal(got.course, 'Hermitage Golf Course'); assert.equal(got.holes, 18); assert.equal(got.start, 9); assert.equal(got.shape, 'tall');
    assert.deepEqual(got.players, [{ id: 'p1', name: 'Solomon', team: 0 }, { id: 'p2', name: 'Nathaniel', team: 1 }]);
  }
  assert.ok(code.length < 400, 'short enough for a code on the screen');
});
test('names with accents and teams come through', () => {
  const r = round({ teams: true, teamDefs: [{ name: 'Équipe Bleue', color: 'Blue' }, { name: 'Team Red', color: 'Red' }], players: [{ id: 'p1', name: 'José Núñez', team: 0 }, { id: 'p2', name: 'Zoë', team: 1 }] });
  const got = readInvite(invite(r, 'José'));
  assert.equal(got.players[0].name, 'José Núñez'); assert.deepEqual(got.teams, [{ name: 'Équipe Bleue', color: 'Blue' }, { name: 'Team Red', color: 'Red' }]);
});
test('anything that is not an invite is turned away', () => {
  for (const bad of ['', 'hello', 'https://example.com/', '#join/short', '#join/' + 'A'.repeat(40), null]) assert.equal(readInvite(bad), null);
});

test('the note rides in the file name', () => {
  const m = { r: 'rabc123', c: 'cxyz9', t: T0 + 5, h: 3, p: 'p2', n: 'Nathaniel R.' }, name = clipName(m);
  assert.equal(name, 'RoundReel_rabc123_cxyz9_' + (T0 + 5) + '_3_p2_NathanielR.mp4');
  assert.deepEqual(readName(name), { r: 'rabc123', c: 'cxyz9', t: T0 + 5, h: 3, p: 'p2', n: 'NathanielR' });
  assert.deepEqual(readName('IMG_0042 RoundReel_rabc123_cxyz9_' + T0 + '_0_x_Camera (1).MOV'), { r: 'rabc123', c: 'cxyz9', t: T0, h: 0, p: '', n: 'Camera' }, 'a renamed copy still reads, and a clip with nobody picked');
  assert.equal(readName('IMG_0042.MOV'), null);
});
test('the note rides on the end of the file too', () => {
  const m = { r: 'rabc123', c: 'cxyz9', t: T0, h: 3, p: 'p2', n: 'José' }, box = tail(m);
  assert.equal(new DataView(box.buffer).getUint32(0), box.length, 'a box says how long it is');
  assert.equal(String.fromCharCode(...box.slice(4, 8)), 'free', 'and is one a player skips');
  assert.ok(box.length < TAIL_MAX);
  const file = new Uint8Array(5000 + box.length); file.fill(7); file.set(box, 5000);
  assert.deepEqual(readTail(file.slice(-TAIL_MAX)), { r: 'rabc123', c: 'cxyz9', t: T0, h: 3, p: 'p2', n: 'José' });
  assert.equal(readTail(new Uint8Array(900).fill(65)), null);
  assert.equal(readTail(new TextEncoder().encode('RRCAM1{broken')), null);
});

test('a clip filmed while the owner was on a hole goes on that hole', () => {
  const r = round({ clips: [clip(0, 0), clip(0, 8), clip(1, 14), clip(1, 22), clip(2, 28)], ht: { 0: T0 + 10 * MIN, 1: T0 + 25 * MIN } });
  assert.equal(placeHole(r, T0 + 4 * MIN, 0), 0);
  assert.equal(placeHole(r, T0 + 18 * MIN, 0), 1, 'the time wins over a counter the camera forgot to move');
  assert.equal(placeHole(r, T0 + 30 * MIN, 5), 2, 'and over a counter that ran ahead');
});
test('a clip filmed between holes goes by the camera\u2019s counter', () => {
  // the owner putts out on hole 1 at 8 minutes, and first films on hole 2 at 14
  const r = round({ clips: [clip(0, 0), clip(0, 8), clip(1, 14), clip(1, 22)], hole: 1 });
  assert.equal(placeHole(r, T0 + 11 * MIN, 1), 1, 'a tee shot on the next hole, filmed before the owner got there');
  assert.equal(placeHole(r, T0 + 11 * MIN, 0), 0, 'a last putt the owner did not film');
  assert.equal(placeHole(r, T0 + 9 * MIN, -1), 0, 'no counter: nearer to the hole just played');
  assert.equal(placeHole(r, T0 + 13 * MIN, 7), 1, 'a counter that makes no sense: nearer to the hole about to start');
});
test('when two holes are both close in time, the nearer one wins', () => {
  // a quick tap-in on one hole and a tee shot on the next, seconds apart
  const r = round({ clips: [clip(0, 0), clip(1, 0.4)], hole: 1 });
  assert.equal(placeHole(r, T0 + 0.1 * MIN, 0), 0); assert.equal(placeHole(r, T0 + 0.5 * MIN, 0), 1); assert.equal(placeHole(r, T0 + 0.25 * MIN, 0), 0, 'ten seconds after one, fourteen before the other');
});
test('finishing a hole rules it out for anything filmed later', () => {
  const r = round({ clips: [clip(0, 0), clip(0, 8), clip(1, 14)], ht: { 0: T0 + 9 * MIN }, hole: 1 });
  assert.equal(placeHole(r, T0 + 10 * MIN, 0), 1, 'the scores for hole 1 were already in');
});
test('clips never land past the hole the owner is on, and a clip with no time goes by its counter', () => {
  const r = round({ clips: [clip(0, 0)], hole: 0 });
  assert.equal(placeHole(r, T0 + 50 * MIN, 4), 0);
  assert.equal(placeHole(round({ hole: 5 }), 0, 3), 3);
  assert.equal(placeHole(round({ hole: 5 }), 0, 9), 5);
  assert.equal(placeHole(round({ done: true, hole: 17, clips: [clip(16, 200), clip(17, 215)] }), T0 + 216 * MIN, 17), 17);
});
test('with nothing filmed by the owner, the camera\u2019s counter is all there is', () => {
  const r = round({ hole: 3 });
  assert.equal(placeHole(r, T0, 2), 2); assert.equal(placeHole(r, T0, -1), 0);
});

test('a camera\u2019s clip slots in among the hole\u2019s shots by time', () => {
  const r = round({ clips: [{ id: 'i', h: -1 }, clip(0, 0), clip(0, 8), { id: 'x', h: 0, after: true }, clip(1, 14)] });
  assert.equal(placeIndex(r, 0, T0 + 4 * MIN), 2, 'between the two shots');
  assert.equal(placeIndex(r, 0, T0 + 9 * MIN), 3, 'after the last shot, before the extra that follows the scorecard');
  assert.equal(placeIndex(r, 0, T0 - MIN), 1, 'before the first');
  assert.equal(placeIndex(r, 2, T0 + 30 * MIN), 5, 'a hole with nothing on it yet: at the end');
  assert.equal(placeIndex(r, 0, 0), 3, 'no time: after the hole\u2019s shots');
});
test('the cameras that added clips are counted', () => {
  assert.deepEqual(cameras(round({ clips: [clip(0, 0), clip(0, 1, { cam: 'Nathaniel' }), clip(1, 9, { cam: 'Nathaniel' }), clip(1, 10, { cam: 'Sam' })] })), [{ name: 'Nathaniel', n: 2 }, { name: 'Sam', n: 1 }]);
});
