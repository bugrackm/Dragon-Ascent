import { afterStep, createFlow, transition } from './app-flow.js';
import { resolveLanguage } from './i18n.js';
import { createRenderer } from './render/index.js';
import { clearSave, createSaveStore } from './save.js';
import { advance, resize } from './sim.js';
import { browserStorage, createStage } from './ui/stage.js';

function randomSeed()
{
  let seed;
  let word;

  seed = '';
  for (word of crypto.getRandomValues(new Uint32Array(2)))
    seed += word.toString(16).padStart(8, '0');
  return (seed);
}

const query = new URLSearchParams(window.location.search);
const storage = browserStorage();
if (query.get('sifirla') === '1')
  clearSave(storage);
const store = createSaveStore(storage);
const lang = resolveLanguage(query.get('dil'), store.current.settings.lang, navigator.languages || [navigator.language]);
let flow = createFlow(query, store.current, lang, query.get('seed') ?? randomSeed());
const { canvas, audio, speech, menus, input, fit } = createStage(store, dispatch, () => flow);
const rules = flow.game.params.rules;
let death_log;
let alpha = 0;
let last_time = null;

function resizeStage()
{
  let height;

  height = fit(rules);
  if (height)
    flow.game = resize(flow.game, height);
}

function present(dt, events)
{
  let paused;

  paused = flow.screen === 'pause' || (flow.game.state === 'running' && flow.screen !== 'play');
  audio.update(flow.game, events, paused);
  speech(flow.game, events, dt, paused, input.device(), store.current.dragon.stage);
  flow.save = store.current;
  menus(flow);
  render(flow.game, alpha, dt, flow.screen !== 'play', flow.lang);
  death_log?.show(flow.screen !== 'over');
}

function dispatch(action, value)
{
  let previous;
  let events;
  let stage;

  if (action === 'menu' || action === 'again' || action === 'tap' || action === 'confirm')
    value = query.get('seed') ?? randomSeed();
  flow.save = store.current;
  previous = flow;
  flow = transition(flow, action, value);
  if (previous === flow)
    return;
  events = [];
  if (previous.screen !== flow.screen)
    input.clear();
  if (previous.game !== flow.game && flow.screen === 'play')
  {
    alpha = 0;
    events = flow.game.events;
    if (flow.game.mode !== 'boss')
      death_log?.record(flow.game);
  }
  store.update(flow.save);
  if (previous.save.settings !== flow.save.settings)
    audio.applySettings();
  if (previous.lang !== flow.lang)
    speech.language(flow.lang);
  if (action === 'confirm' || action === 'menu' || action === 'climb' || action === 'wardens' || previous.screen === 'boss-result')
    speech.clear(action === 'confirm');
  if (action === 'evolve' || action === 'upgrade')
  {
    stage = flow.save.dragon.stage;
    if (action === 'evolve')
      events.push({ type: 'milestone', floor: stage * rules.milestoneEvery });
    speech.say(action === 'evolve' ? 'zeryn.evolve.' + stage : 'zeryn.upgrade', stage);
  }
  if (previous.screen === 'pause' && flow.screen === 'play')
    audio.resume();
  present(0, events);
}

function frame(now)
{
  let dt;
  let next;
  let events;

  dt = last_time === null ? 0 : (now - last_time) / 1000;
  last_time = now;
  if (!document.hidden)
  {
    events = [];
    if (flow.screen === 'play' || flow.screen === 'over')
    {
      flow.save = store.current;
      next = advance(flow.game, dt, input.read(), flow.game.params, death_log?.record);
      flow = afterStep(flow, next.game);
      store.update(flow.save);
      alpha = next.alpha;
      events = next.events;
      if (next.steps)
        input.consumePresses();
      if (flow.screen !== 'play')
        input.clear();
    }
    present(dt, events);
  }
  requestAnimationFrame(frame);
}

resizeStage();
const render = await createRenderer(canvas, flow.game.params, flow.game.cameraY, query.get('fire-preview') === '1', lang, flow.game.mode);
if (query.get('debug') === '1')
{
  const { createDeathLog } = await import('./ui/death-log.js');
  death_log = createDeathLog(document, lang, rules.step);
}
window.addEventListener('resize', resizeStage);
window.visualViewport?.addEventListener('resize', resizeStage);
document.addEventListener('visibilitychange', () =>
{
  last_time = null;
  if (document.hidden)
  {
    audio.pause();
    input.clear();
    dispatch('hidden');
  }
});
requestAnimationFrame(frame);
