import { CATALOG } from './catalog.js';
import { createGraph, DEFAULT_VOLUMES } from './graph.js';
import { recipe } from './recipes.js';
import { createBufferBank } from './buffers.js';
import { randomSource, variantFor } from './variants.js';
import { createSynthVoice } from './synth.js';
import { createVoiceAllocator, STEAL_FADE } from './voices.js';

const LOOP_FADE = 0.055;
const CONTROL_FADE = 0.025;
const COIN_STREAK_MS = 1500;
const clampGain = (value) => Math.min(1, Math.max(0, value));

function hold(param, now) {
  if (typeof param.cancelAndHoldAtTime === 'function') {
    param.cancelAndHoldAtTime(now);
  } else {
    const current = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(current, now);
  }
}

function ramp(param, value, now, duration) {
  hold(param, now);
  param.linearRampToValueAtTime(value, now + duration);
}

function soundGain(name, level, variant)
{
  return (level * 10 ** (CATALOG[name].variants[variant] / 20));
}

function loopLevel(name, state)
{
  if (name === 'danger' && Number.isFinite(state?.danger))
    return (clampGain(state.danger));
  return (1);
}

export function startSound(synth, name, state, when, get_buffer, rng, layer_index = null)
{
  let loop, gain, layers, variant;

  loop = CATALOG[name].loop;
  variant = variantFor(name, state?.variant);
  gain = soundGain(name, loopLevel(name, state), variant);
  layers = recipe(name, state);
  if (layer_index !== null)
  {
    if (!Number.isInteger(layer_index) || layer_index < 0 || layer_index >= layers.length)
      throw new RangeError('Layer index is outside the sound recipe');
    layers = [layers[layer_index]];
  }
  synth.start(layers, when, loop, get_buffer, rng, gain);
  if (loop)
  {
    synth.gain.setValueAtTime(0, when);
    synth.gain.linearRampToValueAtTime(gain, when + LOOP_FADE);
  }
}

export function createAudioEngine({ rng = randomSource(1234), maxVoices = 16 } = {}) {
  const doc = globalThis.document;
  const allocator = createVoiceAllocator({ maxVoices });
  const volumes = { ...DEFAULT_VOLUMES };
  const voices = new Map();
  const loops = new Map();
  let get_buffer;
  let context;
  let graph;
  let unlocking;
  let suspendTimer;
  let muted = false;
  let duckLevel = 1;
  let duckUntil = 0;
  let lastCoin = -Infinity;
  let coinStreak = 0;

  function ready() {
    return !doc?.hidden && context?.state === 'running';
  }

  function unlock() {
    return unlocking ?? Promise.resolve(ready());
  }

  function gesture(event) {
    if (!event.isTrusted || doc.hidden || unlocking || ready()) return;
    if (event.type === 'pointerdown' && event.pointerType !== 'mouse') return;
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        graph = createGraph(context, volumes, muted);
        get_buffer = createBufferBank(context, rng);
      }
      const silent = context.createBufferSource();
      silent.buffer = context.createBuffer(1, 1, context.sampleRate);
      silent.connect(context.destination);
      silent.onended = () => silent.disconnect();
      silent.start();
      // Both operations happen within the gesture, before any asynchronous work.
      unlocking = Promise.resolve(context.resume())
        .then(() => {
          if (!ready()) return false;
          updateMaster(CONTROL_FADE);
          return true;
        })
        .catch(() => false)
        .finally(() => { unlocking = undefined; });
    } catch {
      if (!graph) {
        try { void context?.close().catch(() => {}); } catch {}
        context = undefined;
      }
    }
  }

  for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) {
    doc?.addEventListener(type, gesture, { capture: true, passive: true });
  }

  function updateMaster(duration) {
    ramp(graph.master.gain, muted || doc?.hidden ? 0 : volumes.master, context.currentTime, duration);
  }

  doc?.addEventListener('visibilitychange', async () => {
    clearTimeout(suspendTimer);
    if (!context) return;
    try {
      if (doc.hidden) {
        lastCoin = -Infinity;
        updateMaster(0.07);
        suspendTimer = setTimeout(async () => {
          try { if (doc.hidden) await context.suspend(); } catch {}
        }, 80);
      } else {
        await context.resume();
        if (!doc.hidden) updateMaster(0.08);
      }
    } catch {
      // A later gesture can resume an interrupted context.
    }
  });

  function release(voice) {
    if (voices.get(voice.id) !== voice) return;
    allocator.release(voice.id);
    voices.delete(voice.id);
    if (loops.get(voice.name) === voice) loops.delete(voice.name);
  }

  function fadeOut(voice, duration) {
    if (!voice) return;
    const now = context.currentTime;
    release(voice);
    try {
      ramp(voice.synth.gain, 0, now, duration);
    } finally {
      voice.synth.stop(now + duration);
    }
  }

  function start(name, state, loop) {
    if (!ready() || !Object.hasOwn(CATALOG, name) || CATALOG[name].loop !== loop) return false;
    const level = loopLevel(name, state);
    if (loop && loops.has(name)) {
      if (Number.isFinite(state?.danger) && name === 'danger') setLoopGain(name, level);
      return true;
    }
    const now = context.currentTime;
    const nowMs = now * 1000;
    const nextStreak = nowMs - lastCoin <= COIN_STREAK_MS ? Math.min(8, coinStreak + 1) : 1;
    if (name === 'coin')
      state = { ...state, streak: state?.streak ?? nextStreak };
    const decision = allocator.request(name, nowMs);
    if (!decision) return false;
    let voice;
    try {
      fadeOut(voices.get(decision.stolenId), STEAL_FADE);
      voice = {
        id: decision.id, name, stateValue: level,
        variant: variantFor(name, state?.variant), variation: state?.variation,
      };
      voice.synth = createSynthVoice(context, graph.sfx, () => release(voice), graph.send(CATALOG[name].send));
      startSound(voice.synth, name, state, now, get_buffer, rng);
    } catch {
      allocator.release(decision.id);
      voice?.synth?.dispose(now);
      return false;
    }
    voices.set(voice.id, voice);
    if (loop) loops.set(name, voice);
    if (name === 'coin') {
      lastCoin = nowMs;
      coinStreak = Number.isFinite(state?.streak) ? Math.floor(Math.max(1, Math.min(8, state.streak))) : nextStreak;
    }
    if (CATALOG[name].duck) duck(...CATALOG[name].duck);
    return true;
  }

  function play(name, state) {
    // Older coin cues share the same voice cap as the state-driven coin sound.
    if (typeof name === 'string' && /^coin_[1-5]$/.test(name)) {
      return start('coin', { streak: Number(name.at(-1)) }, false);
    }
    return start(name, state, false);
  }

  function replaceHeartbeat(voice, level)
  {
    let replacement, now, state;
    const { name, variant, variation } = voice;

    now = context.currentTime;
    state = { danger: level, variant, variation };
    try
    {
      replacement = { ...voice, stateValue: level, synth: null };
      replacement.synth = createSynthVoice(context, graph.sfx, () => release(replacement), graph.send(CATALOG[name].send));
      startSound(replacement.synth, name, state, now, get_buffer, rng);
      voices.set(voice.id, replacement);
      loops.set(name, replacement);
      ramp(voice.synth.gain, 0, now, LOOP_FADE);
      voice.synth.stop(now + LOOP_FADE);
    }
    catch
    {
      replacement?.synth?.dispose(now);
      ramp(voice.synth.gain, soundGain(name, level, variant), now, LOOP_FADE);
    }
  }

  function setLoopGain(name, gain)
  {
    let voice, level;

    voice = loops.get(name);
    if (!voice || !Number.isFinite(gain))
      return;
    level = clampGain(gain);
    // Only the original heartbeat changes tempo with danger.
    if (name === 'danger' && voice.variant === 'A' && Math.abs(level - voice.stateValue) >= 0.05)
      replaceHeartbeat(voice, level);
    else
      ramp(voice.synth.gain, soundGain(name, level, voice.variant), context.currentTime, LOOP_FADE);
  }

  function stopLoop(name) {
    fadeOut(loops.get(name), LOOP_FADE);
  }

  function setVolumes(settings) {
    for (const bus of Object.keys(volumes)) {
      if (!Number.isFinite(settings?.[bus])) continue;
      volumes[bus] = clampGain(settings[bus]);
      if (graph && bus === 'master') updateMaster(CONTROL_FADE);
      else if (graph) ramp(graph[bus].gain, volumes[bus], context.currentTime, CONTROL_FADE);
    }
  }

  function mute(value) {
    muted = Boolean(value);
    if (graph) updateMaster(CONTROL_FADE);
  }

  // Level is the remaining fraction of music gain during the hold.
  function duck(level, holdMs) {
    if (!ready() || !Number.isFinite(level) || !Number.isFinite(holdMs)) return;
    const now = context.currentTime;
    const target = clampGain(level);
    const until = now + Math.max(0.04, holdMs / 1000);
    // A quieter duck already in progress takes precedence.
    if (now < duckUntil && target > duckLevel) return;
    duckUntil = now < duckUntil && target === duckLevel ? Math.max(until, duckUntil) : until;
    duckLevel = target;
    const gain = graph.musicDuck.gain;
    hold(gain, now);
    gain.setTargetAtTime(duckLevel, now, 0.04);
    gain.setTargetAtTime(1, duckUntil, 0.45);
  }

  function optional(action, fallback) {
    return (...args) => {
      try { return action(...args); } catch { return fallback; }
    };
  }

  return {
    unlock,
    play: optional(play, false),
    startLoop: optional((name, state) => start(name, state, true), false),
    setLoopGain: optional(setLoopGain),
    stopLoop: optional(stopLoop),
    setVolumes: optional(setVolumes),
    mute: optional(mute),
    duck: optional(duck),
    get context() { return context; },
    get musicBus() { return graph?.music; },
  };
}
