import { createAudioEngine } from './audio/engine.js';
import { parseVariants, VARIANT_KEY, variationFor } from './audio/variants.js';

const MUTE_KEY = 'dj2-muted';
const FIRE_LOOP = 'fire_breath';

export function createAudioBridge(button, {
  engine = createAudioEngine(), gestures = globalThis.document, storage,
} = {}) {
  let muted = false;
  let picks = {};
  let counter = 0;
  try {
    storage ??= globalThis.localStorage;
    muted = storage?.getItem(MUTE_KEY) === 'true';
    picks = parseVariants(storage?.getItem(VARIANT_KEY));
  } catch {
    // The toggle still works when browser storage is blocked.
  }

  function updateMute() {
    engine.mute(muted);
    button.setAttribute('aria-pressed', String(muted));
  }

  updateMute();
  button.addEventListener('pointerdown', (event) => event.stopPropagation());
  button.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code === 'Enter') event.stopPropagation();
  });
  button.addEventListener('click', () => {
    muted = !muted;
    updateMute();
    try { storage?.setItem(MUTE_KEY, String(muted)); } catch {}
  });

  const touches = new Set();
  const pending = [];
  let unlocked = false;
  let unlocking;

  function playState(name, state = {})
  {
    state.variation = variationFor(counter++);
    if (Object.hasOwn(picks, name))
      state.variant = picks[name];
    return (state);
  }

  function play(name, state = {})
  {
    playState(name, state);
    if (unlocking || touches.size)
      pending.push([name, state]);
    else
      engine.play(name, state);
  }

  function unlock(event) {
    if (!event.isTrusted || unlocked) return;
    if (event.type === 'pointerdown' && event.pointerType && event.pointerType !== 'mouse') {
      touches.add(event.pointerId);
    }
    const attempt = engine.unlock();
    unlocking = attempt;
    attempt.then((ready) => {
      if (unlocking !== attempt) return;
      unlocking = undefined;
      if (ready) {
        unlocked = true;
        touches.clear();
        for (const [name, state] of pending) engine.play(name, state);
      }
      if (!touches.size) pending.length = 0;
    });
  }

  gestures.addEventListener('pointerdown', unlock, true);
  gestures.addEventListener('keydown', unlock, true);
  // On touch screens the engine can resume on release, after the run has started.
  gestures.addEventListener('pointerup', (event) => {
    if (event.isTrusted && touches.delete(event.pointerId)) unlock(event);
  }, true);
  gestures.addEventListener('pointercancel', (event) => {
    if (event.isTrusted && touches.delete(event.pointerId) && !touches.size && !unlocking) pending.length = 0;
  }, true);

  let previousState = 'ready';
  let dangerLoop = false;
  let fireWanted = false;
  let firePlaying = false;

  function stopDanger() {
    if (dangerLoop) engine.stopLoop('danger');
    dangerLoop = false;
  }

  function syncFire(running) {
    if (running && fireWanted) {
      if (!firePlaying && !unlocking && !touches.size)
        firePlaying = engine.startLoop(FIRE_LOOP, playState(FIRE_LOOP));
    } else if (firePlaying) {
      engine.stopLoop(FIRE_LOOP);
      firePlaying = false;
    }
  }

  return {
    update(game, events, paused) {
      if (game.state === 'running' && previousState !== 'running') play('ui_start');
      previousState = game.state;
      for (const { type, ...state } of events) {
        if (type === 'say' || type === 'finish' || type === 'tutorial_respawn')
          continue;
        if (type === 'dash' && game.dash)
          state.direction = game.dash.direction;
        if (type === 'fire_start' || type === 'fire_end') fireWanted = type === 'fire_start';
        else if (type === 'enemy_burned') play('crumble', state);
        else if (type === 'magnet')
          play('pickup', state);
        else if (type === 'item_full') play('coin', state);
        else if (type !== 'fire_burst') play(type, state);
      }
      if (game.state !== 'running') fireWanted = false;
      syncFire(!paused && game.state === 'running');

      if (paused || game.state !== 'running') stopDanger();
      else if (dangerLoop) engine.setLoopGain('danger', game.danger);
      else if (!unlocking && !touches.size && game.danger > 0.05) {
        dangerLoop = engine.startLoop('danger', playState('danger', { danger: game.danger }));
      }
    },
    blip(pitch)
    {
      play('talk_blip', { pitch });
    },
    resume() { play('ui_tap'); },
    pause() {
      // A browser can suspend audio while the game is in the background.
      unlocked = false;
      unlocking = undefined;
      touches.clear();
      pending.length = 0;
      stopDanger();
      syncFire(false);
    },
  };
}
