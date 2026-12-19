import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAudioBridge } from '../src/audio-bridge.js';
import { VARIANT_KEY, variationFor } from '../src/audio/variants.js';
import { createSaveStore, loadSave } from '../src/save.js';

function mockStorage(values = {}) {
  return {
    getItem(key) { return values[key] ?? null; },
    setItem(key, value) { values[key] = value; },
  };
}

function setup({ storage = mockStorage(), unlock = async () => true } = {}) {
  const gestures = new EventTarget();
  const button = new EventTarget();
  const attrs = new Map();
  button.setAttribute = (name, value) => attrs.set(name, value);
  const calls = [];
  const plays = [];
  function record(action, name, state)
  {
    let variation, payload;

    ({ variation, ...payload } = state);
    plays.push({ name, variation });
    calls.push([action, name, payload]);
  }
  const engine = {
    unlock() { calls.push(['unlock']); return unlock(); },
    mute(value) { calls.push(['mute', value]); },
    play(...args)
    {
      record('play', ...args);
    },
    startLoop(...args)
    {
      record('startLoop', ...args);
      return (true);
    },
    setLoopGain(...args) { calls.push(['setLoopGain', ...args]); },
    stopLoop(...args) { calls.push(['stopLoop', ...args]); },
  };
  const bridge = createAudioBridge(button, { engine, gestures, storage });
  return { bridge, button, gestures, attrs, calls, storage, plays };
}

function gesture(target, type, props = {}) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  for (const [key, value] of Object.entries({ isTrusted: true, ...props })) {
    Object.defineProperty(event, key, { value });
  }
  target.dispatchEvent(event);
  return event;
}

const running = (danger = 0) => ({ state: 'running', danger });

test('maps game events to sound names and payloads in order, with start, retry and resume cues', () => {
  const { bridge, calls } = setup();
  const cues = [
    ['jump', { speed: 1, floorsGained: 4.2 }], ['jump_big', { speed: 1, floorsGained: 4.2 }],
    ['wall_kick', { speed: 0.8 }], ['spring', {}], ['crumble', {}], ['vanish_warn', {}],
    ['coin', { streak: 3 }], ['pickup', {}], ['boost', {}], ['milestone', { floor: 50 }],
    ['speed_up', { stage: 2 }],
  ];
  bridge.update(running(), cues.map(([type, payload]) => ({ type, ...payload })), false);
  bridge.update({ state: 'dead', danger: 1 }, [{ type: 'death', floor: 53 }], false);
  bridge.update(running(), [], false);
  bridge.update(running(), [], false);
  bridge.resume();
  assert.deepEqual(calls, [
    ['mute', false], ['play', 'ui_start', {}], ...cues.map(([name, state]) => ['play', name, state]),
    ['play', 'death', { floor: 53 }], ['play', 'ui_start', {}], ['play', 'ui_tap', {}],
  ]);
});

test('starts the danger loop above threshold, updates gain and stops on pause, menu or death', () => {
  const { bridge, calls } = setup();
  bridge.update(running(0.05), [], false);
  bridge.update(running(0.2), [], false);
  bridge.update(running(0.7), [], false);
  bridge.update(running(0), [], false);
  bridge.pause();
  bridge.update(running(0.9), [], true);
  bridge.update(running(0.8), [], false);
  bridge.update({ state: 'ready', danger: 0.8 }, [], false);
  bridge.update(running(0.3), [], false);
  bridge.update({ state: 'dead', danger: 1 }, [], false);
  assert.deepEqual(calls.filter(([action]) => action.endsWith('Loop') || action === 'setLoopGain'), [
    ['startLoop', 'danger', { danger: 0.2 }], ['setLoopGain', 'danger', 0.7],
    ['setLoopGain', 'danger', 0], ['stopLoop', 'danger'],
    ['startLoop', 'danger', { danger: 0.8 }], ['stopLoop', 'danger'],
    ['startLoop', 'danger', { danger: 0.3 }], ['stopLoop', 'danger'],
  ]);
});

test('plays chain links and five-link endings with their payloads before the death cue', () =>
{
  let bridge;
  let calls;

  ({ bridge, calls } = setup());
  bridge.update(running(), [
    { type: 'chain_link', links: 2, gained: 3 },
    { type: 'chain_end', links: 4, floors: 9, record: true },
  ], false);
  bridge.update({ state: 'dead' }, [
    { type: 'chain_end', links: 5, floors: 12, record: false },
    { type: 'death' },
  ], false);
  assert.deepEqual(calls.slice(2), [
    ['play', 'chain_link', { links: 2, gained: 3 }],
    ['play', 'chain_end', { links: 5, floors: 12, record: false }],
    ['play', 'death', {}],
  ]);
});

test('routes item and enemy cues and manages the fire loop across gameplay states', () => {
  const { bridge, calls } = setup();
  const update = (types, game = running(), paused = false) =>
    bridge.update(game, types.map((type) => ({ type,
      ...(['pickup', 'item_full'].includes(type) && { kind: 'wings' }),
      ...(type === 'fire_burst' && { burned: 1 }),
    })), paused);
  update(['pickup', 'magnet', 'item_full', 'wings', 'dash', 'enemy_bump', 'enemy_burned', 'fire_burst', 'fire_start']);
  assert.deepEqual(calls.slice(2), [
    ['play', 'pickup', { kind: 'wings' }], ['play', 'pickup', {}], ['play', 'coin', { kind: 'wings' }],
    ['play', 'wings', {}], ['play', 'dash', {}], ['play', 'enemy_bump', {}], ['play', 'crumble', {}],
    ['play', 'fire_start', {}], ['startLoop', 'fire_breath', {}],
  ]);
  calls.length = 0;
  update(['fire_start']);
  bridge.pause();
  update([], running(), true);
  update([]);
  update(['fire_end']);
  update(['fire_start']);
  update(['death'], { state: 'dead' });
  update([]);
  update(['fire_start']);
  update([], { state: 'ready' });
  update([]);
  assert.deepEqual(calls.filter(([, name]) => name.startsWith('fire_')), [
    ['stopLoop', 'fire_breath'], ['startLoop', 'fire_breath', {}],
    ['play', 'fire_end', {}], ['stopLoop', 'fire_breath'],
    ['play', 'fire_start', {}], ['startLoop', 'fire_breath', {}], ['stopLoop', 'fire_breath'],
    ['play', 'fire_start', {}], ['startLoop', 'fire_breath', {}], ['stopLoop', 'fire_breath'],
  ]);
});

test('a saved Fire Orb A or B selection keeps its original loop behavior', () =>
{
  let variant, storage, bridge, calls;

  for (variant of ['A', 'B'])
  {
    storage = mockStorage({ [VARIANT_KEY]: JSON.stringify({ fire_breath: variant }) });
    ({ bridge, calls } = setup({ storage }));
    bridge.update(running(), [{ type: 'fire_start' }], false);
    bridge.update(running(), [{ type: 'fire_end' }], false);
    assert.deepEqual(calls.slice(2), [
      ['startLoop', 'fire_breath', { variant }], ['stopLoop', 'fire_breath'],
    ]);
  }
});

test('an active effect loop waits for browser audio unlock', async () => {
  let finish;
  const { bridge, gestures, calls } = setup({ unlock: () => new Promise((resolve) => { finish = resolve; }) });
  gesture(gestures, 'keydown', { code: 'Space' });
  bridge.update(running(), [{ type: 'fire_start' }], false);
  assert.deepEqual(calls, [['mute', false], ['unlock']]);
  finish(true);
  await Promise.resolve();
  bridge.update(running(), [], false);
  assert.deepEqual(calls.slice(2), [
    ['play', 'ui_start', {}], ['play', 'fire_start', {}], ['startLoop', 'fire_breath', {}],
  ]);
});

test('unlocks synchronously in the first trusted gesture and retains cues through async resume', async () => {
  let finish;
  const { bridge, gestures, calls } = setup({ unlock: () => new Promise((resolve) => { finish = resolve; }) });
  bridge.update({ state: 'ready' }, [], false);
  gesture(gestures, 'click');
  gesture(gestures, 'keydown', { isTrusted: false });
  assert.deepEqual(calls, [['mute', false]]);
  gesture(gestures, 'keydown', { code: 'Space' });
  assert.deepEqual(calls, [['mute', false], ['unlock']]);
  bridge.update(running(), [{ type: 'jump', speed: 0, floorsGained: 1 }], false);
  bridge.blip(1.07);
  assert.equal(calls.length, 2);
  finish(true);
  await Promise.resolve();
  gesture(gestures, 'pointerdown', { pointerType: 'mouse' });
  assert.deepEqual(calls.slice(2), [
    ['play', 'ui_start', {}], ['play', 'jump', { speed: 0, floorsGained: 1 }],
    ['play', 'talk_blip', { pitch: 1.07 }],
  ]);
});

test('touch release unlocks start and jump cues generated while the touch was down', async () => {
  let attempts = 0;
  const { bridge, gestures, calls } = setup({ unlock: async () => ++attempts > 1 });
  const touch = { pointerType: 'touch', pointerId: 1 };
  gesture(gestures, 'pointerdown', touch);
  await Promise.resolve();
  bridge.update(running(), [{ type: 'jump', speed: 0, floorsGained: 1 }], false);
  assert.deepEqual(calls, [['mute', false], ['unlock']]);
  gesture(gestures, 'pointerup', touch);
  await Promise.resolve();
  assert.deepEqual(calls.slice(2), [
    ['unlock'], ['play', 'ui_start', {}], ['play', 'jump', { speed: 0, floorsGained: 1 }],
  ]);
});

test('the resume cue waits for the next gesture if backgrounding interrupted audio', async () => {
  let attempts = 0;
  const { bridge, gestures, calls } = setup({ unlock: async () => ++attempts !== 2 });
  gesture(gestures, 'keydown', { code: 'Space' });
  await Promise.resolve();
  bridge.update(running(), [], false);
  bridge.pause();
  const touch = { pointerType: 'touch', pointerId: 1 };
  gesture(gestures, 'pointerdown', touch);
  await Promise.resolve();
  bridge.resume();
  assert.deepEqual(calls.at(-1), ['unlock']);
  gesture(gestures, 'pointerup', touch);
  await Promise.resolve();
  assert.deepEqual(calls.at(-1), ['play', 'ui_tap', {}]);
});

test('mute persists and consumes the pointer and activation keys for the button', () => {
  const { button, calls, attrs, storage } = setup();
  assert.equal(attrs.get('aria-pressed'), 'false');
  assert.equal(gesture(button, 'pointerdown').cancelBubble, true);
  assert.equal(gesture(button, 'keydown', { code: 'Space' }).cancelBubble, true);
  assert.equal(gesture(button, 'keydown', { code: 'Enter' }).cancelBubble, true);
  gesture(button, 'click');
  assert.deepEqual(calls, [['mute', false], ['mute', true]]);
  assert.equal(attrs.get('aria-pressed'), 'true');
  assert.equal(loadSave(storage).settings.muted, true);
  assert.equal(storage.getItem('dj2-muted'), null);
  const reloaded = setup({ storage });
  assert.deepEqual(reloaded.calls, [['mute', true]]);
  assert.equal(reloaded.attrs.get('aria-pressed'), 'true');
  gesture(reloaded.button, 'click');
  assert.equal(loadSave(storage).settings.muted, false);
  assert.equal(storage.getItem('dj2-muted'), null);
  assert.equal(reloaded.attrs.get('aria-pressed'), 'false');
});

test('the bridge reads picks once and varies only new plays, including loop starts', () =>
{
  let storage, bridge, calls, plays, game, event, i;

  storage = mockStorage({ [VARIANT_KEY]: '{"jump":"C","danger":"A","dash":"bad"}' });
  ({ bridge, calls, plays } = setup({ storage }));
  storage.setItem(VARIANT_KEY, '{}');
  game = { ...running(0.5), dash: { direction: -1 } };
  event = { type: 'dash' };
  bridge.update(game, [{ type: 'jump' }, event, { type: 'fire_start' }], false);
  bridge.update(game, [], false);
  bridge.blip(1);
  assert.deepEqual(event, { type: 'dash' });
  assert.deepEqual(calls.slice(2, 7), [
    ['play', 'jump', { variant: 'C' }],
    ['play', 'dash', { direction: -1 }],
    ['play', 'fire_start', {}],
    ['startLoop', 'fire_breath', {}],
    ['startLoop', 'danger', { danger: 0.5, variant: 'A' }],
  ]);
  assert.equal(plays.length, 7);
  for (i = 0; i < plays.length; i++)
    assert.equal(plays[i].variation, variationFor(i));
});

test('live settings update the two buses and share mute state with the HUD', () =>
{
  let store;
  let button;
  let volumes;
  let muted;
  let pressed;
  let bridge;

  store = createSaveStore(mockStorage());
  button = new EventTarget();
  volumes = {};
  button.setAttribute = (name, value) =>
  {
    if (name === 'aria-pressed')
      pressed = value;
  };
  bridge = createAudioBridge(button, {
    store, gestures: new EventTarget(),
    engine: {
      setVolumes(values)
      {
        Object.assign(volumes, values);
      },
      mute(value)
      {
        muted = value;
      },
    },
  });
  store.update({ ...store.current, settings: { music: 0.22, sfx: 0.56, muted: true } });
  bridge.applySettings();
  assert.deepEqual(volumes, { music: 0.22, sfx: 0.56 });
  assert.equal(pressed, 'true');
  assert.equal(muted, true);
  button.dispatchEvent(new Event('click'));
  assert.equal(store.current.settings.muted, false);
  assert.equal(muted, false);
  assert.equal(pressed, 'false');
});

test('Warden events use the existing effects without the tower danger loop', () =>
{
  let bridge;
  let calls;
  let game;

  ({ bridge, calls } = setup());
  game = { mode: 'boss', state: 'running', zone: 0, danger: 1 };
  bridge.update(game, [
    { type: 'boss_attack', kind: 'rock' }, { type: 'player_hit', kind: 'rock' },
    { type: 'boss_hit', damage: 1 }, { type: 'player_dash', direction: -1 },
  ], false);
  bridge.update({ ...game, state: 'victory' }, [{ type: 'victory' }], false);
  bridge.update({ ...game, state: 'defeat' }, [{ type: 'defeat' }], false);
  assert.deepEqual(calls, [
    ['mute', false], ['play', 'ui_start', {}], ['play', 'enemy_bump', {}],
    ['play', 'crumble', {}], ['play', 'dash', { direction: -1 }],
    ['play', 'milestone', { floor: 200 }], ['play', 'death', {}],
  ]);
});

test('boss mode stops and suppresses tower danger with music at zero', () =>
{
  let bridge;
  let calls;
  let boss;

  ({ bridge, calls } = setup());
  bridge.setMusicVolume(0);
  boss = { ...running(1), mode: 'boss', id: 'meander', zone: 0 };
  bridge.update(running(0.8), [], false);
  calls.length = 0;
  bridge.update(boss, [], false);
  bridge.update(boss, [], false);
  assert.deepEqual(calls, [['stopLoop', 'danger']]);
});
