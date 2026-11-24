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

function swipes(points)
{
  let flick;
  let result;
  let i;

  flick = null;
  result = [];
  for (i = 0; i < points.length; i++)
  {
    flick = sampleFlick(flick, { time: points[i][0], x: points[i][1], y: points[i][2] });
    result.push(flick.swipe);
  }
  return (result);
}

test('a fast sideways swipe fires its direction once and never uses the item', () =>
{
  let points;

  points = [[0, 300, 400], [40, 270, 402], [80, 230, 405], [110, 190, 404], [140, 150, 404]];
  assert.deepEqual(swipes(points), [0, 0, -1, 0, 0]);
  assert.deepEqual(presses(points), [false, false, false, false, false]);
});

test('a swipe after a pause or a reversal fires again', () =>
{
  assert.deepEqual(swipes([[0, 100, 400], [50, 170, 400], [300, 175, 400], [350, 110, 400]]),
    [0, 1, 0, -1]);
});

test('a steering slide across the screen never swipes', () =>
{
  let points;
  let i;

  points = [];
  for (i = 0; i < 21; i++)
    points.push([i * 50, 100 + i * 10, 400]);
  assert.deepEqual(swipes(points), new Array(21).fill(0));
});

test('upward flicks and diagonal strokes never swipe', () =>
{
  assert.deepEqual(swipes([[0, 100, 200], [70, 103, 179], [120, 110, 155], [140, 112, 130]]), [0, 0, 0, 0]);
  assert.deepEqual(swipes([[0, 100, 200], [40, 139, 167], [90, 173, 149], [130, 200, 120]]), [0, 0, 0, 0]);
});
