import assert from 'node:assert/strict';
import { recipe } from '../src/audio/recipes.js';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { CATALOG, LEVEL_CLASSES } from '../src/audio/catalog.js';
import { createAudioEngine, startSound } from '../src/audio/engine.js';
import { createGraph } from '../src/audio/graph.js';
import { pentatonic } from '../src/audio/scale.js';

function param(value = 1) {
  const events = [];
  return {
    value, events,
    cancelAndHoldAtTime(...args) { events.push(['hold', ...args]); },
    setValueAtTime(...args) { events.push(['set', ...args]); },
    linearRampToValueAtTime(...args) { events.push(['linear', ...args]); },
    exponentialRampToValueAtTime(...args) { events.push(['exponential', ...args]); },
    setTargetAtTime(...args) { events.push(['target', ...args]); },
  };
}

function mockBrowser(t, audioName = 'AudioContext') {
  const doc = new EventTarget();
  doc.hidden = false;
  const calls = [];
  const contexts = [];
  const nodes = [];
  const buffers = [];
  const was = ['document', 'AudioContext', 'webkitAudioContext']
    .map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key] of was) delete globalThis[key];
  globalThis.document = doc;
  t.after(() => {
    for (const [key, descriptor] of was) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  function node(kind, properties = {}) {
    const outputs = [];
    const result = {
      kind, outputs, ...properties,
      connect(to) { outputs.push(to); },
      disconnect() { outputs.length = 0; },
    };
    nodes.push(result);
    return result;
  }
  function source(kind, properties) {
    return node(kind, {
      ...properties,
      start(...args) { this.started = args; calls.push('start'); },
      stop(at) { this.stopped = at; },
      end() { this.onended?.(); },
    });
  }
  if (audioName) {
    globalThis[audioName] = class {
      state = 'suspended';
      currentTime = 2;
      sampleRate = 48000;
      destination = { kind: 'destination' };
      constructor() { calls.push('construct'); contexts.push(this); }
      resume() { calls.push('resume'); this.state = 'running'; return Promise.resolve(); }
      suspend() { calls.push('suspend'); this.state = 'suspended'; return Promise.resolve(); }
      createWaveShaper()
      {
        return (node('shaper'));
      }
      createGain() { return node('gain', { gain: param() }); }
      createBiquadFilter() { return node('filter', { frequency: param(), Q: param() }); }
      createDynamicsCompressor() {
        return node('compressor', { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
      }
      createOscillator() { return source('oscillator', { frequency: param(), detune: param(0) }); }
      createBufferSource() { return source('buffer'); }
      createBuffer(channels, length, rate) {
        const samples = new Float32Array(length);
        const buffer = { channels, length, rate, duration: length / rate, getChannelData: () => samples };
        buffers.push(buffer);
        return buffer;
      }
    };
  }
  function gesture(type = 'keydown', trusted = true) {
    const event = new Event(type);
    Object.defineProperty(event, 'isTrusted', { value: trusted });
    doc.dispatchEvent(event);
  }
  return { calls, contexts, nodes, buffers, doc, gesture };
}

test('only a trusted gesture unlocks audio, with a silent sample and resume in that gesture', async (t) => {
  const mock = mockBrowser(t, 'webkitAudioContext');
  const engine = createAudioEngine();
  assert.equal(await engine.unlock(), false);
  assert.equal(engine.play('jump'), false);
  mock.gesture('click', false);
  assert.deepEqual(mock.calls, []);
  mock.gesture();
  assert.deepEqual(mock.calls, ['construct', 'start', 'resume']);
  assert.equal(await engine.unlock(), true);
  const silent = mock.nodes.at(-1);
  assert.equal(silent.kind, 'buffer');
  assert.equal(silent.buffer.length, 1);
  assert.equal(silent.buffer.getChannelData(0)[0], 0);
  assert.equal(silent.buffer.rate, engine.context.sampleRate);
  assert.deepEqual(silent.outputs, [engine.context.destination]);
  silent.end();
  assert.deepEqual(silent.outputs, []);
  mock.gesture();
  assert.equal(mock.contexts.length, 1);
  assert.equal(mock.buffers.length, 1);
});

test('renders a layered jump with sweeps, shared device-rate noise, and per-layer cleanup', async (t) => {
  const mock = mockBrowser(t);
  const engine = createAudioEngine({ rng: () => 0.25 });
  mock.gesture();
  await engine.unlock();
  const firstNode = mock.nodes.length;
  assert.equal(engine.play('jump', { speed: 1 }), true);
  const [voice, air, noise, band, body, tone] = mock.nodes.slice(firstNode);
  // Expectations come from the recipe, so retuning the jump sound does not break this test.
  const [flap] = recipe('jump', { speed: 1 });
  assert.deepEqual(mock.nodes.slice(firstNode, firstNode + 6).map((node) => node.kind),
    ['gain', 'gain', 'buffer', 'filter', 'gain', 'oscillator']);
  assert.equal(voice.gain.value, 10 ** (CATALOG.jump.gainDb / 20));
  assert.deepEqual(noise.started, [2, 0.5]);
  assert.equal(noise.buffer.length, 96000);
  assert.equal(noise.buffer.getChannelData(0)[0], -0.5);
  assert.deepEqual(band.frequency.events, [['set', flap.filter.f0, 2], ['exponential', flap.filter.f1, 2 + flap.dur]]);
  assert.deepEqual(air.gain.events, [
    ['set', 0.0001, 2], ['exponential', flap.gain, 2 + flap.attack], ['exponential', 0.0001, 2 + flap.dur],
  ]);
  assert.ok(noise.stopped > 2 + flap.dur);
  assert.deepEqual(noise.outputs, [band]);
  assert.deepEqual(band.outputs, [air]);
  assert.deepEqual(air.outputs, [voice]);
  assert.deepEqual(tone.outputs, [body]);
  tone.end();
  assert.deepEqual(tone.outputs, []);
  assert.equal(voice.outputs.length, 1);
  noise.end();
  assert.deepEqual(band.outputs, []);
  // The voice is released only after its last layer ends.
  for (const extra of mock.nodes.slice(firstNode + 6).filter((node) => node.kind === 'oscillator')) extra.end();
  assert.deepEqual(voice.outputs, []);
  engine.context.currentTime = 3;
  assert.equal(engine.play('crumble'), true);
  assert.equal(mock.buffers.length, 2);
  assert.ok(mock.nodes.filter((node) => node.kind === 'buffer').slice(1).every((node) => node.buffer === noise.buffer));
});

test('builds the requested buses and schedules fast ducking with a slow recovery', async (t) => {
  const mock = mockBrowser(t);
  const engine = createAudioEngine();
  mock.gesture();
  await engine.unlock();
  const [master, sfx, music, duck, lowpass, limiter, ceiling] = mock.nodes;
  assert.deepEqual([master.gain.value, sfx.gain.value, music.gain.value], [0.8, 0.9, 0.38]);
  assert.equal(engine.musicBus, music);
  assert.deepEqual(sfx.outputs, [master]);
  assert.deepEqual(music.outputs, [duck]);
  assert.deepEqual(duck.outputs, [lowpass]);
  assert.deepEqual(lowpass.outputs, [master]);
  assert.deepEqual([lowpass.type, lowpass.frequency.value, lowpass.Q.value], ['lowpass', 20000, 0.8]);
  assert.deepEqual(master.outputs, [limiter]);
  assert.deepEqual(limiter.outputs, [ceiling]);
  assert.deepEqual(ceiling.outputs, [engine.context.destination]);
  assert.equal(ceiling.oversample, '4x');
  assert.equal(ceiling.curve[ceiling.curve.length >> 1], 0);
  assert.equal(ceiling.curve[3 * (ceiling.curve.length - 1) / 4], 0.5);
  assert.ok(20 * Math.log10(ceiling.curve.at(-1)) < -1.5);
  assert.equal(ceiling.curve[0], -ceiling.curve.at(-1));
  assert.deepEqual([limiter.threshold.value, limiter.knee.value, limiter.ratio.value,
    limiter.attack.value, limiter.release.value], [-8, 4, 20, 0.002, 0.2]);
  assert.equal(engine.play('death'), true);
  assert.deepEqual(duck.gain.events, [
    ['hold', 2],
    ['target', 0.03, 2, 0.04],
    ['target', 1, 3.3, 0.45],
  ]);
  engine.duck(0.5, 100);
  assert.equal(duck.gain.events.length, 3);
});

test('pickup noise has a silent baseline before its future envelope event', async (t) =>
{
  let mock, engine, first_node, noise, amp;
  let frame, start;

  mock = mockBrowser(t);
  engine = createAudioEngine({ rng: () => 0.25 });
  mock.gesture();
  await engine.unlock();
  engine.context.currentTime = 1;
  first_node = mock.nodes.length;
  assert.equal(engine.play('pickup'), true);
  for (const node of mock.nodes.slice(first_node))
  {
    if (node.kind === 'buffer')
      noise = node;
  }
  amp = noise.outputs[0].outputs[0];
  start = noise.started[0];
  frame = Math.round(start * engine.context.sampleRate);
  assert.ok(frame < start * engine.context.sampleRate);
  assert.equal(amp.gain.events[0][0], 'set');
  assert.equal(amp.gain.events[0][2], start);
  assert.equal(amp.gain.value, 0.0001);
});

test('debug chain bypass preserves bus volumes and omits both limiting stages', (t) =>
{
  let mock, context, graph;

  mock = mockBrowser(t);
  context = new globalThis.AudioContext();
  graph = createGraph(context, undefined, false, false);
  assert.equal(mock.nodes.length, 5);
  assert.deepEqual(graph.sfx.outputs, [graph.master]);
  assert.deepEqual(graph.master.outputs, [context.destination]);
  assert.equal(graph.sfx.gain.value, 0.9);
  assert.equal(graph.master.gain.value, 0.8);
  assert.equal(graph.music.gain.value, 0.38);
});

test('debug layers use the same pickup recipe, timing and catalogue gain', () =>
{
  let synth, call, layers, i;

  synth = {
    start(...args)
    {
      call = args;
    },
  };
  layers = recipe('pickup');
  for (i = 0; i < layers.length; i++)
  {
    startSound(synth, 'pickup', undefined, 1, undefined, undefined, i);
    assert.deepEqual(call[0], [layers[i]]);
    assert.equal(call[1], 1);
    assert.equal(call[2], false);
    assert.equal(call[5], 10 ** (CATALOG.pickup.gainDb / 20));
  }
  startSound(synth, 'pickup', undefined, 1);
  assert.deepEqual(call[0], layers);
  assert.throws(() => startSound(synth, 'pickup', undefined, 1, undefined, undefined, 4), RangeError);
});

test('stealing fades every source in the old voice over 30 ms', async (t) => {
  const mock = mockBrowser(t);
  const engine = createAudioEngine({ maxVoices: 1, rng: () => 0.5 });
  mock.gesture();
  await engine.unlock();
  const first_node = mock.nodes.length;
  assert.equal(engine.play('spring'), true);
  const [voice, , sine, vibrato] = mock.nodes.slice(first_node);
  assert.equal(vibrato.type, 'triangle');
  engine.context.currentTime = 2.05;
  assert.equal(engine.play('death'), true);
  const end = engine.context.currentTime + 0.03;
  assert.deepEqual(voice.gain.events.at(-1), ['linear', 0, end]);
  assert.equal(sine.stopped, end);
  assert.equal(vibrato.stopped, end);
  sine.end();
  assert.deepEqual(vibrato.outputs, []);
});

test('coin cues advance within 1.5 seconds and can also accept an explicit streak', async (t) => {
  const mock = mockBrowser(t);
  const engine = createAudioEngine();
  mock.gesture();
  await engine.unlock();
  for (const [time, degree, state] of [[2, 0], [3.5, 1], [5.01, 0], [6, 7, { streak: 8 }], [7, 7]]) {
    engine.context.currentTime = time;
    const firstNode = mock.nodes.length;
    assert.equal(engine.play('coin', state), true);
    const tones = mock.nodes.slice(firstNode).filter((node) => node.kind === 'oscillator');
    assert.deepEqual(tones[0].frequency.events[0], ['set', pentatonic(degree), time]);
    for (const tone of tones) tone.end();
  }
});

test('all sounds render while running, with sustained loops and live danger gain', async (t) => {
  const mock = mockBrowser(t);
  const engine = createAudioEngine({ rng: () => 0.5 });
  mock.gesture();
  await engine.unlock();
  for (const [name, sound] of Object.entries(CATALOG)) {
    engine.context.currentTime++;
    if (!sound.loop) {
      assert.equal(engine.play(name), true, name);
      continue;
    }
    const firstNode = mock.nodes.length;
    assert.equal(engine.startLoop(name, { danger: 0.45 }), true, name);
    const [gain, ...chain] = mock.nodes.slice(firstNode);
    const sources = chain.filter((node) => node.started);
    let activeGain = gain;
    let activeSources = sources;
    if (name === 'danger') {
      assert.equal(gain.gain.events.at(-1)[1], 0.45 * 10 ** (sound.gainDb / 20));
      const replacementStart = mock.nodes.length;
      engine.setLoopGain(name, 0.8);
      const [replacementGain, ...replacementChain] = mock.nodes.slice(replacementStart);
      activeGain = replacementGain;
      activeSources = replacementChain.filter((node) => node.started);
      assert.equal(replacementGain.gain.events.at(-1)[1], 0.8 * 10 ** (sound.gainDb / 20));
      assert.ok(sources.every((node) => node.stopped > engine.context.currentTime));
      for (const source of sources) source.end();
    }
    if (name === 'fire_breath') {
      const ignition = sources.filter((node) => node.stopped !== undefined);
      assert.equal(ignition.length, 1);
      assert.ok(ignition[0].stopped > engine.context.currentTime);
      ignition[0].end();
      activeSources = sources.filter((node) => node.stopped === undefined);
    } else {
      assert.ok(activeSources.every((node) => node.stopped === undefined));
    }
    engine.stopLoop(name);
    assert.ok(activeSources.every((node) => node.stopped > engine.context.currentTime));
    for (const source of activeSources) source.end();
    assert.deepEqual(activeGain.outputs, []);
  }
});

test('fades before suspending on hide and resumes with a fade in', async (t) => {
  const mock = mockBrowser(t);
  const engine = createAudioEngine();
  mock.gesture();
  await engine.unlock();
  const master = mock.nodes[0].gain;
  mock.doc.hidden = true;
  mock.doc.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(master.events.at(-1), ['linear', 0, 2.07]);
  assert.equal(engine.play('jump'), false);
  assert.equal(engine.context.state, 'running');
  await delay(100);
  assert.equal(engine.context.state, 'suspended');
  mock.doc.hidden = false;
  mock.doc.dispatchEvent(new Event('visibilitychange'));
  await Promise.resolve();
  assert.equal(engine.context.state, 'running');
  assert.deepEqual(master.events.at(-1), ['linear', 0.8, 2.08]);
});

test('all controls are safe when Web Audio is unavailable', async (t) => {
  const mock = mockBrowser(t, null);
  const engine = createAudioEngine();
  mock.gesture();
  assert.equal(await engine.unlock(), false);
  assert.equal(engine.play('jump'), false);
  assert.equal(engine.startLoop('fire_breath'), false);
  assert.doesNotThrow(() => {
    engine.setLoopGain('fire_breath', 1);
    engine.stopLoop('fire_breath');
    engine.setVolumes({ master: 0.5 });
    engine.mute(true);
    engine.duck(0.4, 100);
  });
});

test('each catalogue sound has a calibrated gain and a defined class target', () =>
{
  let used;

  used = new Set();
  for (const sound of Object.values(CATALOG))
  {
    assert.ok(Object.hasOwn(LEVEL_CLASSES, sound.class));
    assert.ok(Number.isFinite(sound.gainDb));
    used.add(sound.class);
  }
  assert.deepEqual(used, new Set(Object.keys(LEVEL_CLASSES)));
  for (const target of Object.values(LEVEL_CLASSES))
  {
    assert.ok(Number.isFinite(target.offset));
    assert.ok(target.tolerance > 0);
  }
});
