// Saved data that cannot be used is put right before the app sees it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mend } from '../js/store.js';

test('good data is left alone', () => {
  const v = { rounds: [{ id: 'a', players: [{ id: 'p' }], clips: [] }], templates: [{ id: 'pro', look: {} }], draft: null };
  const [out, changed] = mend(JSON.parse(JSON.stringify(v)));
  assert.equal(changed, false); assert.deepEqual(out, v);
});
test('a broken round is left out and the rest is kept', () => {
  const [out, changed] = mend({ rounds: [null, { id: 'a' }, { id: 'b', players: [{}], clips: [{}] }], templates: 'x', draft: 7, account: 'me' });
  assert.equal(changed, true); assert.deepEqual(out.rounds.map((r) => r.id), ['b']); assert.deepEqual(out.templates, []); assert.equal(out.draft, null); assert.equal(out.account, null);
});
test('data that is not an object starts again', () => {
  assert.deepEqual(mend([]), [null, true]); assert.deepEqual(mend('x'), [null, true]); assert.deepEqual(mend(null), [null, false]);
});
