import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleFlick } from '../src/flick.js';

function presses(points) {
  let flick = null;
  return points.map(([time, x, y]) => {
    flick = sampleFlick(flick, { time, x, y });
    return flick.use;
  });
}

test('a fast upward flick fires once, resetting its previous samples', () => {
  assert.deepEqual(presses([[0, 100, 200], [70, 103, 179], [120, 110, 155], [140, 112, 130], [170, 112, 100]]),
    [false, false, true, false, false]);
});

test('slow upward drift over one second never fires', () => {
  const points = Array.from({ length: 21 }, (_, i) => [i * 50, 100, 300 - i * 6]);
  assert.ok(presses(points).every((use) => !use));
});

test('a mostly horizontal swipe never fires', () => {
  assert.deepEqual(presses([[0, 100, 200], [40, 139, 167], [90, 173, 149], [130, 200, 120]]),
    [false, false, false, false]);
});

test('a second flick fires after the first', () => {
  assert.deepEqual(presses([[0, 100, 240], [70, 100, 190], [380, 101, 240], [580, 101, 200]]),
    [false, true, false, true]);
});
