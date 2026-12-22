// The camera's zoom rules, which have to hold on phones this cannot be run on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { zoomScale } from '../js/capture.js';
import { zoomAt } from '../js/engine.js';

test('1.0 is the standard lens, and a phone with a 0.5 lens can never be taken below it', () => {
  assert.deepEqual(zoomScale({ min: 0.5, max: 10 }), { unit: 1, max: 10 }, 'an iPhone with a wide lens: the app counts from 1, not from 0.5');
  assert.deepEqual(zoomScale({ min: 1, max: 8 }), { unit: 1, max: 8 }, 'a phone with one lens');
  assert.deepEqual(zoomScale({ min: 0.6, max: 7 }), { unit: 1, max: 7 }, 'an Android phone with a wide lens');
  assert.deepEqual(zoomScale({ min: 100, max: 400 }), { unit: 100, max: 4 }, 'a camera that counts from 100: 100 is the standard picture');
  assert.deepEqual(zoomScale({ min: 0.5, max: 1 }), { unit: 1, max: 1 }, 'nothing to zoom in to, but it is still held on the standard lens');
  assert.equal(zoomScale(undefined), null, 'no zoom the page can drive: the app crops instead');
  assert.equal(zoomScale({ min: 0.5, max: 0.9 }), null);
});

test('a clip zoomed by cropping keeps its zoom, and the moments it moved', () => {
  assert.equal(zoomAt({}, 3), 1, 'not zoomed');
  assert.equal(zoomAt({ z: 2 }, 3), 2, 'one zoom all the way through');
  const c = { z: 1, zk: [[0, 1], [2, 1.4], [2.1, 2], [5, 3]] };
  assert.equal(zoomAt(c, 0), 1); assert.equal(zoomAt(c, 1.99), 1, 'held until the zoom moves');
  assert.equal(zoomAt(c, 2), 1.4); assert.equal(zoomAt(c, 2.05), 1.4); assert.equal(zoomAt(c, 4.9), 2); assert.equal(zoomAt(c, 60), 3, 'and held to the end');
});
