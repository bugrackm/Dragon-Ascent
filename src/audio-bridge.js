import { CHAIN_BANNER_LINKS } from './chain.js';
import { createAudioEngine } from './audio/engine.js';
import { FIRE_ORB_VARIANT } from './audio/catalog.js';
import { parseVariants, variantFor, VARIANT_KEY, variationFor } from './audio/variants.js';
import { createMusicPlayer } from './audio/music/player.js';
import { createSaveStore } from './save.js';
import { zoneAtCamera, zoneId } from './theme.js';

const FIRE_LOOP = 'fire_breath';

export function createAudioBridge(button, {
  engine = createAudioEngine(), gestures = globalThis.document, storage, store,
} = {})
{
  let music, music_volume, opening_y, music_paused, failed;
  const score = { zone: 'valley', lap: 1, danger: 0, state: 'ready', fill: false };
  let picks = {};
  let counter = 0;
  try {
    storage ??= globalThis.localStorage;
    picks = parseVariants(storage?.getItem(VARIANT_KEY));
  } catch {
    // The toggle still works when browser storage is blocked.
  }

  function setMusicVolume(value)
  {
    if (!Number.isFinite(value))
      return;
    music_volume = Math.max(0, Math.min(1, value));
    engine.setVolumes?.({ music: music_volume });
  }

  function previewVolume(key, value)
  {
    if (key === 'music')
    {
      setMusicVolume(value);
      syncMusic();
    }
    else if (key === 'sfx')
      engine.setVolumes?.({ sfx: value });
  }

  store ??= createSaveStore(storage);

  function updateMute()
  {
    let muted;

    muted = store.current.settings.muted;
    engine.mute(muted);
    button.setAttribute('aria-pressed', String(muted));
  }

  function applySettings()
  {
    setMusicVolume(store.current.settings.music);
    engine.setVolumes?.({ sfx: store.current.settings.sfx });
    updateMute();
  }

  applySettings();
  button.addEventListener('pointerdown', (event) => event.stopPropagation());
  button.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code === 'Enter') event.stopPropagation();
  });
  button.addEventListener('click', () =>
  {
    let save;

    save = store.current;
    store.update({ ...save, settings: { ...save.settings, muted: !save.settings.muted } });
    updateMute();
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
        syncMusic();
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
  const fire_cues = variantFor(FIRE_LOOP, picks[FIRE_LOOP]) === FIRE_ORB_VARIANT;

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

  function fireEvent(type, paused)
  {
    let starting;

    starting = type === 'fire_start';
    if (fire_cues && !paused && starting !== fireWanted)
      play(type);
    fireWanted = starting;
  }

  function syncMusic()
  {
    if (!unlocked || failed || !engine.musicGraph)
      return (false);
    if (music_paused || store.current.settings.muted || music_volume === 0)
    {
      music?.pause();
      return (false);
    }
    try
    {
      music ??= createMusicPlayer(engine.context, engine.musicGraph);
      music.resume();
      music.update(score);
      score.fill = false;
      return (music_volume > 0.05);
    }
    catch
    {
      // Keep effects and the heartbeat available on partial Web Audio implementations.
      failed = true;
      music?.stop();
      return (false);
    }
  }

  function updateScore(game, paused)
  {
    let zone;

    if (score.mode === 'intro')
      setMusicVolume(store.current.settings.music);
    music_paused = paused;
    if (game.mode === 'boss')
    {
      score.warden = game.id;
      score.phase = game.boss?.phase ?? 1;
      score.zone = zoneId(game.zone);
      score.lap = 1;
    }
    else if (game.params && Number.isFinite(game.cameraY))
    {
      if (opening_y === undefined || game.state === 'ready' || score.state === 'dead' && game.state === 'running')
        opening_y = -game.params.rules.groundScreenFraction * game.viewHeight;
      zone = zoneAtCamera(game.cameraY, opening_y, game.params).zone;
      score.zone = zoneId(zone);
      score.lap = Math.max(1, Math.ceil(zone / 7));
    }
    score.state = game.state;
    score.mode = game.mode ?? game.params?.mode;
    score.danger = game.danger;
    if (game.state !== 'running')
      score.fill = false;
    return (syncMusic());
  }

  function bossSound(type, state)
  {
    if (type === 'player_hit')
    {
      play('enemy_bump');
      if (state.kind === 'rock')
        play('crumble');
    }
    else if (type === 'player_dash')
      play('dash', state);
    else if (type === 'victory')
      play('milestone', { floor: 200 });
    else if (type === 'defeat')
      play('death');
  }

  return {
    setMusicVolume,
    previewVolume,
    applySettings,
    intro(danger)
    {
      if (score.mode !== 'intro')
        setMusicVolume(store.current.settings.music * 0.55);
      music_paused = false;
      score.mode = 'intro';
      score.state = danger ? 'intro' : 'menu';
      score.zone = 'valley';
      score.lap = 1;
      score.fill = false;
      score.danger = danger ? 1 : 0;
      syncMusic();
    },
    play,
    update(game, events, paused, preview_music = false) {
      let music_playing;

      if (game.state === 'running' && previousState !== 'running') play('ui_start');
      previousState = game.state;
      for (const { type, ...state } of events) {
        if (game.mode === 'boss')
        {
          bossSound(type, state);
          continue;
        }
        if (type === 'say' || type === 'finish' || type === 'tutorial_respawn')
          continue;
        if (type === 'speed_up')
          score.fill = true;
        if (type === 'dash' && game.dash)
          state.direction = game.dash.direction;
        if (type === 'fire_start' || type === 'fire_end')
          fireEvent(type, paused);
        else if (type === 'enemy_burned') play('crumble', state);
        else if (type === 'magnet')
          play('pickup', state);
        else if (type === 'item_full') play('coin', state);
        else if (type === 'chain_end')
        {
          if (state.links >= CHAIN_BANNER_LINKS)
            play(type, state);
        }
        else if (type !== 'fire_burst') play(type, state);
      }
      if (game.state !== 'running') fireWanted = false;
      syncFire(!paused && game.state === 'running');

      music_playing = updateScore(game, paused && !preview_music);
      if (game.mode === 'boss' || paused || game.state !== 'running' || music_playing)
        stopDanger();
      else if (dangerLoop) engine.setLoopGain('danger', game.danger);
      else if (!unlocking && !touches.size && game.danger > 0.05) {
        dangerLoop = engine.startLoop('danger', playState('danger', { danger: game.danger }));
      }
    },
    blip(pitch)
    {
      play('talk_blip', { pitch });
    },
    resume()
    {
      music_paused = false;
      play('ui_tap');
    },
    pause() {
      // A browser can suspend audio while the game is in the background.
      music_paused = true;
      music?.pause();
      unlocked = false;
      unlocking = undefined;
      touches.clear();
      pending.length = 0;
      stopDanger();
      syncFire(false);
    },
  };
}
