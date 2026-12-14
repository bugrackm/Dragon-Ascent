import { createAudioBridge } from './audio-bridge.js';
import { createGame, resizeGame } from './game.js';
import { resolveLanguage } from './i18n.js';
import { createInput } from './input.js';
import { parseParams } from './params.js';
import { createRenderer } from './render/index.js';
import { applyStaticText } from './render/text.js';
import { clearSave, loadSave } from './save.js';
import { advance } from './sim.js';
import { canRetry } from './status.js';
import { HUD } from './theme.js';
import { createSpeech } from './ui/speech.js';

function browserStorage()
{
  try
  {
    return (window.localStorage);
  }
  catch
  {
    return (null);
  }
}

for (const [name, color] of Object.entries(HUD))
  document.documentElement.style.setProperty('--' + name, color);

const p = parseParams(window.location.search);
const storage = browserStorage();
if (p.resetSave)
  clearSave(storage);
const save = loadSave(storage);
const lang = resolveLanguage(p.lang, save.settings.lang, navigator.languages || [navigator.language]);
document.documentElement.lang = lang;
applyStaticText(document, lang);
const stage = document.querySelector('#stage');
const canvas = document.querySelector('#world');
const audio = createAudioBridge(document.querySelector('#mute-sound'), { settings: save.settings });
const skip_button = document.querySelector('#skip-tutorial');
const input = createInput(stage, document.querySelector('#item-slots'), skip_button);

function randomSeed() {
  const words = crypto.getRandomValues(new Uint32Array(2));
  return Array.from(words, (word) => word.toString(16).padStart(8, '0')).join('');
}

const mode = p.tutorial || !save.progress.tutorialDone ? 'tutorial' : 'normal';
const normal_seed = p.seed ?? randomSeed();
let game = createGame(normal_seed, p, p.rules.minViewHeight, mode);
const speech = createSpeech(document, audio, storage, save, lang, normal_seed);
const query = new URLSearchParams(window.location.search);
let death_log = null;
if (query.get('debug') === '1')
{
  const { createDeathLog } = await import('./ui/death-log.js');
  death_log = createDeathLog(document, lang, p.rules.step);
}
let alpha = 0;
let lastTime = null;
let paused = document.hidden;

function resize() {
  const width = window.visualViewport?.width ?? window.innerWidth;
  const height = window.visualViewport?.height ?? window.innerHeight;
  if (!width || !height) return;
  const cssWidth = Math.min(width, height * p.rules.width / p.rules.minViewHeight);
  const viewHeight = Math.max(p.rules.minViewHeight, p.rules.width * height / cssWidth);
  const dpr = Math.min(window.devicePixelRatio || 1, p.rules.maxDpr);
  stage.style.width = `${cssWidth}px`;
  stage.style.height = `${height}px`;
  canvas.width = Math.max(1, Math.round(cssWidth * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  game = resizeGame(game, viewHeight);
}

window.addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  audio.pause();
  input.clear();
  lastTime = null;
  paused = true;
});

function frame(now) {
  const frameDt = lastTime === null ? 0 : (now - lastTime) / 1000;
  lastTime = now;
  if (!document.hidden) {
    const controls = input.read();
    let events = [];
    if (paused && controls.start) {
      paused = false;
      audio.resume();
      // Clear steering and item use from the resume gesture.
      input.clear();
    }
    else if (paused && controls.skip)
      input.consumePresses();
    else if (!paused)
    {
      if (controls.start && p.seed === null && canRetry(game))
        controls.seed = randomSeed();
      const next = advance(game, frameDt, controls, p, death_log?.record);
      ({ game, alpha } = next);
      events = next.events;
      if (next.steps) input.consumePresses();
    }
    audio.update(game, events, paused);
    skip_button.hidden = paused || !game.tutorial || game.state === 'ready';
    speech(game, events, frameDt, paused, input.device());
    render(game, alpha, frameDt, paused);
    death_log?.show(paused);
  }
  requestAnimationFrame(frame);
}

resize();
const fire_preview = query.get('fire-preview') === '1';
const render = await createRenderer(canvas, p, game.cameraY, fire_preview, lang);
requestAnimationFrame(frame);
