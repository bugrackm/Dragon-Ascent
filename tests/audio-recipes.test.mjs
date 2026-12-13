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

test('jump is a soft small wing flap plus one quiet pluck that rises with speed toward the big-jump run', () => {
  const scale = new Set(Array.from({ length: 15 }, (_, i) => Math.round(pentatonic(i - 8))));
  let previous = 0;
  for (const speed of [0, 0.25, 0.5, 0.75, 1]) {
    const layers = recipe('jump', { speed });
    const [flap] = layers;
    assert.equal(flap.kind, 'noise');
    assert.equal(flap.filter.type, 'lowpass');
    assert.ok(flap.filter.f0 <= 800, 'a soft wing flap, not a bright puff');
    const plucks = layers.filter((layer) => layer.wave === 'triangle');
    assert.equal(plucks.length, 1);
    const [note] = plucks;
    assert.ok(scale.has(Math.round(note.f0)), `${note.f0} Hz is in A minor pentatonic`);
    assert.ok(note.f0 >= previous, 'the note never drops as speed rises');
    previous = note.f0;
    // The most frequent sound stays quiet and short.
    assert.ok(layers.every((layer) => layer.gain <= 0.06 && layer.start + layer.dur <= 0.16));
  }
  const bigFirst = recipe('jump_big', { floorsGained: 3 }).find((layer) => layer.wave === 'triangle');
  assert.ok(previous <= bigFirst.f0, 'a full-speed jump leads into the big-jump run');
  assert.ok(previous > recipe('jump', { speed: 0 }).find((l) => l.wave === 'triangle').f0);
});

test('big jump is a wing beat plus a rising pentatonic run, one note per floor gained', () => {
  const end = (layers) => Math.max(...layers.map((layer) => layer.start + layer.dur));
  const scale = new Set(Array.from({ length: 15 }, (_, i) => Math.round(pentatonic(i - 5))));
  for (const floorsGained of [2, 3, 4, 5, 6]) {
    const layers = recipe('jump_big', { floorsGained });
    const [beat] = layers;
    assert.equal(beat.kind, 'noise');
    assert.equal(beat.filter.type, 'lowpass');
    assert.ok(beat.filter.f0 <= 500, 'the wing beat is a low thump, not a whoosh');
    const run = layers.filter((layer) => layer.wave === 'triangle');
    assert.equal(run.length, Math.min(5, Math.max(3, Math.round(floorsGained))));
    run.forEach((note, i) => {
      assert.ok(scale.has(Math.round(note.f0)), `${note.f0} Hz is in A minor pentatonic`);
      if (i) assert.ok(note.f0 > run[i - 1].f0 && note.start > run[i - 1].start);
    });
  }
  assert.ok(end(recipe('jump_big', { floorsGained: 5 })) > end(recipe('jump_big', { floorsGained: 3 })));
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

test('danger is a warm fire bed with a double heartbeat that accelerates with danger', () => {
  const calm = recipe('danger', { danger: 0 });
  const urgent = recipe('danger', { danger: 1 });
  const bed = urgent.find((layer) => layer.role === 'fire_bed');
  const calmHeart = calm.find((layer) => layer.role === 'heartbeat');
  const urgentHeart = urgent.find((layer) => layer.role === 'heartbeat');
  const calmEmbers = calm.find((layer) => layer.role === 'embers');
  const urgentEmbers = urgent.find((layer) => layer.role === 'embers');
  assert.equal(bed.kind, 'noise');
  assert.equal(bed.filter.type, 'lowpass');
  assert.ok(bed.filter.f0 >= 150 && bed.filter.f1 <= 400);
  assert.deepEqual([calmHeart.rhythm.type, calmHeart.rhythm.bpm], ['heartbeat', 70]);
  assert.deepEqual([urgentHeart.rhythm.type, urgentHeart.rhythm.bpm], ['heartbeat', 150]);
  assert.ok(urgentHeart.rhythm.secondBeat > 0);
  assert.equal(calmEmbers.gain, 0);
  assert.ok(urgentEmbers.gain > 0 && urgentEmbers.filter.type === 'highpass');
  assert.ok(urgent.every((layer) => layer.wave !== 'sawtooth'));
});

test('death uses a soft ignition, three descending wooden notes, and a low settle', () => {
  const layers = recipe('death');
  const ignition = layers.find((layer) => layer.role === 'ignition');
  const notes = layers.filter((layer) => layer.instrument === 'wood');
  const partials = layers.filter((layer) => layer.instrument === 'wood_partial');
  assert.equal(ignition.filter.type, 'lowpass');
  assert.ok(ignition.filter.peak.hz > ignition.filter.f0);
  assert.deepEqual(notes.map((layer) => layer.f0), [pentatonic(0), pentatonic(-1), pentatonic(-2)]);
  assert.ok(notes.every((layer, index) => partials[index].f0 === layer.f0 * 3.2));
  assert.ok(layers.some((layer) => layer.instrument === 'settle'));
  assert.ok(layers.every((layer) => layer.wave !== 'sawtooth'));
});

test('milestone rings inharmonic tower-bell partials before a two-note flourish', () => {
  const layers = recipe('milestone', { floor: 50 });
  const bell = layers.filter((layer) => layer.instrument === 'tower_bell');
  const flourish = layers.filter((layer) => layer.instrument === 'bell_flourish');
  assert.deepEqual(bell.map((layer) => layer.partialRatio), [1, 2.03, 2.76, 5.4]);
  assert.equal(bell.filter((layer) => !Number.isInteger(layer.partialRatio)).length, 3);
  assert.ok(bell[0].dur >= 1.5);
  assert.equal(flourish.length, 2);
  assert.ok(flourish[1].f0 > flourish[0].f0);
  assert.ok(layers.every((layer) => layer.wave !== 'sawtooth'));
});

const pentatonicSet = new Set(Array.from({ length: 20 }, (_, i) => Math.round(pentatonic(i - 10))));
const end = (layers) => Math.max(...layers.map((layer) => layer.start + layer.dur));

test('hurry up is two war-drum hits and a rising pentatonic call, no horn', () => {
  const layers = recipe('speed_up');
  assert.ok(layers.every((layer) => layer.wave !== 'sawtooth'), 'no saw horn');
  const drums = layers.filter((layer) => layer.kind === 'tone' && layer.wave === 'sine' && layer.f0 <= 220);
  assert.equal(drums.length, 2);
  assert.ok(drums.every((drum) => drum.f1 < drum.f0), 'drum hits drop in pitch');
  assert.ok(drums[1].start > drums[0].start);
  const call = layers.filter((layer) => layer.wave === 'triangle');
  assert.ok(call.length >= 3);
  assert.ok(call[0].start > drums[1].start, 'the call follows the drums');
  call.forEach((note, i) => {
    assert.ok(pentatonicSet.has(Math.round(note.f0)));
    if (i) assert.ok(note.f0 >= call[i - 1].f0 && note.start > call[i - 1].start);
  });
  assert.ok(end(layers) <= 1.0);
});

test('boost is an accelerating wing flurry with a climbing pentatonic run, no rising saw', () => {
  const layers = recipe('boost');
  assert.ok(layers.every((layer) => layer.wave !== 'sawtooth'), 'no rising saw');
  assert.ok(layers.every((layer) => !(layer.kind === 'noise' && layer.filter.f1 > 2000 && layer.dur > 0.5)),
    'no long bright noise rush');
  const flaps = layers.filter((layer) => layer.kind === 'noise' && layer.filter.type === 'lowpass' && layer.filter.f0 <= 600);
  assert.ok(flaps.length >= 6);
  const gaps = flaps.slice(1).map((flap, i) => flap.start - flaps[i].start);
  assert.ok(gaps.at(-1) < gaps[0], 'wing beats speed up');
  const run = layers.filter((layer) => layer.wave === 'triangle');
  assert.ok(run.length >= 5);
  run.forEach((note, i) => {
    assert.ok(pentatonicSet.has(Math.round(note.f0)));
    if (i) assert.ok(note.f0 > run[i - 1].f0 && note.start > run[i - 1].start);
  });
  assert.ok(end(layers) <= 1.4);
});

test('fire breath has rounded flame, sparse soft crackles, and one ignition', () => {
  const layers = recipe('fire_breath');
  const rumble = layers.find((layer) => layer.role === 'flame_rumble');
  const crackle = layers.find((layer) => layer.role === 'soft_crackle');
  const ignition = layers.find((layer) => layer.role === 'ignition');
  assert.equal(rumble.filter.type, 'lowpass');
  assert.ok(rumble.filter.f0 >= 200 && rumble.filter.f1 <= 500 && rumble.lfo.target === 'gain');
  assert.equal(crackle.filter.type, 'highpass');
  assert.deepEqual([crackle.rhythm.minInterval, crackle.rhythm.maxInterval], [0.06, 0.14]);
  assert.ok(crackle.gain < 0.02);
  assert.equal(ignition.once, true);
  assert.ok(ignition.filter.peak.hz > ignition.filter.f0);
});

function loudestGain(layers)
{
  let loudest;
  let i;

  loudest = 0;
  for (i = 0; i < layers.length; i++)
  {
    if (layers[i].gain > loudest)
      loudest = layers[i].gain;
  }
  return (loudest);
}

test('dash sweeps a band-passed whoosh into one pentatonic pluck', () =>
{
  let whoosh;
  let pluck;
  let dash;

  dash = recipe('dash');
  whoosh = dash[0];
  pluck = dash[dash.length - 1];
  assert.equal(whoosh.kind, 'noise');
  assert.equal(whoosh.filter.type, 'bandpass');
  assert.ok(whoosh.filter.f1 > whoosh.filter.f0);
  assert.ok(pluck.start >= whoosh.start + whoosh.dur - 0.03);
  assert.ok(pentatonicSet.has(Math.round(pluck.f0)));
});

// The first dash sound sat below the jump level and could not be heard on a phone:
// an item sound must be about as loud as the wings item, never louder.
test('dash is about as loud as the wings item sound', () =>
{
  let dash_peak;
  let wings_peak;

  dash_peak = loudestGain(recipe('dash'));
  wings_peak = loudestGain(recipe('wings'));
  assert.ok(dash_peak >= 0.75 * wings_peak, `dash ${dash_peak} vs wings ${wings_peak}`);
  assert.ok(dash_peak <= wings_peak);
});

test('the heartbeat and falling impact have a body above 250 Hz', () =>
{
  let heart, impact;

  heart = recipe('danger', { danger: 1 })[1];
  impact = recipe('enemy_bump')[0];
  assert.equal(heart.role, 'heartbeat');
  assert.ok(heart.filter.f0 > heart.f0);
  for (const body of [heart, impact])
  {
    assert.equal(body.wave, 'sine');
    assert.ok(body.f0 > body.f1);
    assert.ok(body.f1 > 250);
  }
});

test('pickup keeps its arpeggio with a softer, slower noise attack', () =>
{
  let layers, transient;

  layers = recipe('pickup');
  transient = layers[3];
  for (const note of layers.slice(0, 3))
  {
    assert.equal(note.wave, 'triangle');
    assert.equal(note.gain, 0.13);
  }
  assert.equal(transient.kind, 'noise');
  assert.equal(transient.filter.type, 'highpass');
  assert.ok(transient.gain <= 0.04);
  assert.ok(transient.attack >= 0.02);
});
