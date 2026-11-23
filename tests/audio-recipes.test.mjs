import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG } from '../src/audio/catalog.js';
import { recipe } from '../src/audio/recipes.js';
import { minor, pentatonic } from '../src/audio/scale.js';

test('scale degrees are anchored at A4 and extend across octaves', () => {
  assert.equal(minor(0), 440);
  assert.equal(minor(7), 880);
  assert.equal(minor(-7), 220);
  assert.equal(pentatonic(0), 440);
  assert.equal(pentatonic(5), 880);
  assert.equal(pentatonic(-5), 220);
  assert.ok(Math.abs(minor(2) - 523.251) < 0.001);
  assert.ok(Math.abs(pentatonic(4) - 783.991) < 0.001);
});

test('every sound has a deterministic recipe with valid layer ranges', () => {
  const states = [
    undefined,
    { speed: 0, floorsGained: 2, streak: 1, danger: 0, floor: 0 },
    { speed: 0.54, floorsGained: 3, streak: 5, danger: 0.45, floor: 50 },
    { speed: 1, floorsGained: 5, streak: 8, danger: 1, floor: 200 },
    { speed: NaN, floorsGained: -100, streak: 100, danger: 100, floor: Infinity },
  ];
  for (const [name, sound] of Object.entries(CATALOG)) {
    for (const state of states) {
      const layers = recipe(name, state);
      assert.ok(layers.length > 0, name);
      assert.deepEqual(layers, recipe(name, state));
      for (const layer of layers) {
        const { kind, start, dur, gain, attack, hold, wave, f0, f1, filter } = layer;
        assert.ok(start >= 0 && start < 1 && dur > 0 && dur <= 2, name);
        assert.ok(gain >= (sound.loop ? 0 : 0.0001) && gain <= 1, name);
        assert.ok((attack ?? 0.005) > 0 && (attack ?? 0.005) + (hold ?? 0) < dur, name);
        if (kind === 'tone') {
          assert.ok(['sine', 'triangle', 'sawtooth', 'square'].includes(wave), name);
          assert.ok(f0 >= 20 && f1 >= 20 && f0 <= 8000 && f1 <= 8000, name);
        } else {
          assert.equal(kind, 'noise');
          assert.ok(filter, name);
        }
        if (filter) {
          assert.ok(['lowpass', 'highpass', 'bandpass'].includes(filter.type), name);
          assert.ok(filter.f0 >= 20 && filter.f1 >= 20 && filter.f0 <= 10000 && filter.f1 <= 10000, name);
          assert.ok(filter.q > 0 && filter.q <= 2, name);
        }
      }
    }
  }
  assert.deepEqual(recipe('toString'), []);
});

test('faster jumps widen the sweep and extend the puff', () => {
  const [slow] = recipe('jump', { speed: 0 });
  const [fast] = recipe('jump', { speed: 1 });
  assert.ok(fast.filter.f0 > slow.filter.f0);
  assert.ok(fast.filter.f1 > slow.filter.f1);
  assert.ok(fast.dur > slow.dur);
  assert.ok(recipe('jump_big', { floorsGained: 5 })[0].dur > recipe('jump_big', { floorsGained: 2 })[0].dur);
});

test('coin streaks climb eight pentatonic degrees with a higher second note', () => {
  for (let streak = 1; streak <= 8; streak++) {
    const [bell, chime] = recipe('coin', { streak });
    assert.equal(bell.f0, pentatonic(streak - 1));
    assert.equal(chime.f0, pentatonic(streak));
    assert.ok(chime.f0 > bell.f0);
  }
  assert.deepEqual(recipe('coin', { streak: 9 }), recipe('coin', { streak: 8 }));
});

test('danger scales the whole drone from silent to a total gain of 0.25', () => {
  const gainAt = (danger) => recipe('danger', { danger }).reduce((sum, layer) => sum + layer.gain, 0);
  assert.equal(gainAt(0), 0);
  assert.equal(gainAt(0.5), 0.125);
  assert.equal(gainAt(1), 0.25);
});
