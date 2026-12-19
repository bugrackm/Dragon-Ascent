import { CATALOG, FIRE_ORB_VARIANT } from './audio/catalog.js';
import { createAudioEngine } from './audio/engine.js';
import { parseVariants, variantFor, variationFor, VARIANT_KEY } from './audio/variants.js';
import { ZONES } from './audio/music/arrangement.js';
import { createMusicPlayer } from './audio/music/player.js';

const picks = readPicks();
let counter = 0;
const engine = createAudioEngine();
const status = document.querySelector('#status');
const run = document.querySelector('#run');
const sounds = document.querySelector('#sounds');
const loops = document.querySelector('#loops');
const runTimers = [];
const coinTimers = [];
const state = {};
let running = false;

const labels = {
  jump_big: 'Big jump',
  chain_link: 'Elder Chain link',
  chain_end: 'Elder Chain ending',
  fire_start: 'Fire Orb ignition',
  fire_breath: 'Fire Orb',
  fire_end: 'Fire Orb puff',
  ui_tap: 'Menu tap',
  ui_start: 'Run start',
  vanish_warn: 'Vanish warning',
};

async function withAudio(action) {
  if (!await engine.unlock()) {
    if (!document.hidden) status.textContent = 'Audio unavailable. Tap to retry.';
    return;
  }
  if (!running) status.textContent = 'Audio ready.';
  action();
}

function readPicks()
{
  try
  {
    return (parseVariants(localStorage.getItem(VARIANT_KEY)));
  }
  catch
  {
    return ({});
  }
}

function previewState(name, values, variant = picks[name])
{
  return ({ ...values, variant, variation: variationFor(counter++) });
}

function audition(name, variant, button, row)
{
  let active;

  if (!CATALOG[name].loop)
  {
    engine.play(name, previewState(name, state, variant));
    return;
  }
  active = row.querySelector('[aria-pressed="true"]');
  if (active)
  {
    engine.stopLoop(name);
    active.setAttribute('aria-pressed', 'false');
    if (active === button)
    {
      if (name === 'fire_breath' && variant === FIRE_ORB_VARIANT)
        engine.play('fire_end', previewState('fire_end'));
      return;
    }
  }
  if (engine.startLoop(name, previewState(name, state, variant)))
  {
    button.setAttribute('aria-pressed', 'true');
    if (name === 'fire_breath' && variant === FIRE_ORB_VARIANT)
      engine.play('fire_start', previewState('fire_start'));
  }
}

function savePick(name, variant)
{
  picks[name] = variant;
  try
  {
    localStorage.setItem(VARIANT_KEY, JSON.stringify(picks));
    status.textContent = 'Saved. Reload the game to hear your picks.';
  }
  catch
  {
    status.textContent = 'Storage unavailable. Picks apply to this preview only.';
  }
}

function addSound(name, sound)
{
  let row, label, select, button, option, group, title;

  row = document.createElement('div');
  row.className = 'cue';
  label = document.createElement('strong');
  title = labels[name] ?? name[0].toUpperCase() + name.slice(1).replaceAll('_', ' ');
  label.textContent = title;
  group = document.createElement('div');
  select = document.createElement('select');
  select.setAttribute('aria-label', 'Use in game, ' + title);
  for (const variant of Object.keys(sound.variants))
  {
    button = document.createElement('button');
    button.type = 'button';
    button.textContent = variant;
    button.setAttribute('aria-label', 'Play ' + title + ' ' + variant);
    if (sound.loop)
      button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', (event) =>
    {
      let target;

      target = event.currentTarget;
      withAudio(() => audition(name, variant, target, row));
    });
    group.append(button);
    option = document.createElement('option');
    option.value = variant;
    option.textContent = variant;
    if (variant === sound.defaultVariant)
      option.textContent += ' · default';
    select.append(option);
  }
  select.value = variantFor(name, picks[name]);
  select.disabled = select.length === 1;
  select.addEventListener('change', () => savePick(name, select.value));
  row.append(label, group, select);
  if (sound.loop)
    loops.append(row);
  else
    sounds.append(row);
}

for (const [name, sound] of Object.entries(CATALOG))
  addSound(name, sound);

function bindSlider(id, percent, update) {
  const slider = document.getElementById(id);
  const output = document.querySelector(`output[for="${id}"]`);
  function sync() {
    output.value = percent ? `${slider.value}%` : slider.value;
    update(percent ? slider.valueAsNumber / 100 : slider.valueAsNumber);
  }
  slider.addEventListener('input', sync);
  sync();
}

for (const key of ['speed', 'floorsGained', 'streak', 'danger']) {
  bindSlider(key, key === 'speed' || key === 'danger', (value) => {
    state[key] = value;
    if (key === 'danger') engine.setLoopGain(key, value);
  });
}
bindSlider('direction', false, (value) =>
{
  state.direction = value;
});
bindSlider('links', false, (value) =>
{
  state.links = value;
});
for (const bus of ['master', 'sfx', 'music']) {
  bindSlider(bus, true, (value) => engine.setVolumes({ [bus]: value }));
}
document.querySelector('#mute').addEventListener('change', (event) => engine.mute(event.target.checked));

function clearTimers(timers) {
  for (const timer of timers) clearTimeout(timer);
  timers.length = 0;
}

function schedule(timers, name, ms, state) {
  timers.push(setTimeout(() => engine.play(name, previewState(name, state)), ms));
}

function streak(timers, start, count) {
  for (let note = 1; note <= count; note++) {
    schedule(timers, 'coin', start + (note - 1) * 155, { streak: note });
  }
}

document.querySelector('#coins').addEventListener('click', () => withAudio(() => {
  clearTimers(coinTimers);
  streak(coinTimers, 0, 8);
}));

function stopRun(message) {
  clearTimers(runTimers);
  running = false;
  run.textContent = 'Start 30-second run';
  status.textContent = message;
}

function runSpeed(at) {
  return 0.5 - 0.48 * Math.cos(at / 1350);
}

function startRun() {
  running = true;
  run.textContent = 'Stop run';
  status.textContent = 'Run preview playing.';
  engine.play('ui_start', previewState('ui_start'));

  let nextBig = 5200;
  let floorsGained = 2;
  for (let at = 300; at < 28300; at += 620 - 240 * runSpeed(at)) {
    const speed = runSpeed(at);
    if (at >= nextBig) {
      schedule(runTimers, 'jump_big', at, { speed, floorsGained });
      nextBig += 6000;
      floorsGained++;
    } else {
      schedule(runTimers, 'jump', at, { speed });
    }
  }
  for (const at of [3240, 9170, 16700, 24610]) {
    schedule(runTimers, 'wall_kick', at, { speed: runSpeed(at) });
  }
  streak(runTimers, 1120, 3);
  streak(runTimers, 12820, 8);
  schedule(runTimers, 'crumble', 15920);
  schedule(runTimers, 'milestone', 21500, { floor: 50 });
  schedule(runTimers, 'speed_up', 25300);
  schedule(runTimers, 'death', 28500);
  runTimers.push(setTimeout(() => stopRun('Run preview finished.'), 30000));
}

run.addEventListener('click', () => {
  if (running) stopRun('Run preview stopped.');
  else void withAudio(() => { if (!running) startRun(); });
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearTimers(coinTimers);
    if (running) stopRun('Run preview stopped.');
  }
});

function setupMusic()
{
  let play, fill, zone, lap, mode, score, player, frame, option;
  let warden, phase, danger;

  play = document.querySelector('#music-play');
  fill = document.querySelector('#music-fill');
  zone = document.querySelector('#music-zone');
  lap = document.querySelector('#music-lap');
  mode = document.querySelector('#music-state');
  warden = document.querySelector('#music-warden');
  phase = document.querySelector('#music-phase');
  danger = document.querySelector('#music-danger');
  score = { danger: 0, fill: false };
  for (const name of Object.keys(ZONES))
  {
    option = document.createElement('option');
    option.value = name;
    option.textContent = name[0].toUpperCase() + name.slice(1);
    zone.append(option);
  }
  bindSlider('music-danger', true, (value) =>
  {
    score.danger = value;
  });

  function controls()
  {
    let boss;

    boss = Boolean(warden.value);
    phase.disabled = !boss;
    zone.disabled = boss;
    lap.disabled = boss;
    mode.disabled = boss;
    danger.disabled = boss;
    fill.disabled = !frame || boss;
  }

  function update()
  {
    score.mode = warden.value ? 'boss' : 'tower';
    score.warden = warden.value;
    score.audition = phase.value;
    score.zone = zone.value;
    score.lap = Number(lap.value);
    score.state = warden.value ? 'running' : mode.value;
    player.update(score);
    score.fill = false;
    frame = requestAnimationFrame(update);
  }

  function toggle()
  {
    if (frame)
    {
      cancelAnimationFrame(frame);
      frame = null;
      player.stop();
    }
    else
    {
      player ??= createMusicPlayer(engine.context, engine.musicGraph);
      player.resume();
      update();
    }
    controls();
    play.textContent = frame ? 'Stop music' : 'Play music';
    play.setAttribute('aria-pressed', String(Boolean(frame)));
  }

  controls();
  warden.addEventListener('change', controls);
  play.addEventListener('click', () => withAudio(toggle));
  fill.addEventListener('click', () =>
  {
    score.fill = true;
    engine.play('speed_up', previewState('speed_up'));
  });
}

setupMusic();
