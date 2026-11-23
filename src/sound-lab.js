import { CATALOG } from './audio/catalog.js';
import { createAudioEngine } from './audio/engine.js';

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

function toggleLoop(name, button) {
  if (button.getAttribute('aria-pressed') === 'true') {
    engine.stopLoop(name);
    button.setAttribute('aria-pressed', 'false');
  } else if (engine.startLoop(name, state)) {
    button.setAttribute('aria-pressed', 'true');
  }
}

for (const [name, sound] of Object.entries(CATALOG)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = labels[name] ?? name[0].toUpperCase() + name.slice(1).replaceAll('_', ' ');
  if (sound.loop) {
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => withAudio(() => toggleLoop(name, button)));
    loops.append(button);
  } else {
    button.addEventListener('click', () => withAudio(() => engine.play(name, state)));
    sounds.append(button);
  }
}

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
for (const bus of ['master', 'sfx', 'music']) {
  bindSlider(bus, true, (value) => engine.setVolumes({ [bus]: value }));
}
document.querySelector('#mute').addEventListener('change', (event) => engine.mute(event.target.checked));

function clearTimers(timers) {
  for (const timer of timers) clearTimeout(timer);
  timers.length = 0;
}

function schedule(timers, name, ms, state) {
  timers.push(setTimeout(() => engine.play(name, state), ms));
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
  engine.play('ui_start');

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
