import { classifyDeath, createDeathHistory, trackDeathHistory } from './death-cause.js';
import { CHAIN_END_TIME, chainFeedback, createChain, endChain, landChain, recordAfter } from './chain.js';
import { createDragonMotion, stepDragonMotion } from './dragon.js';
import { dangerAt, deathLineAt, distanceWarning, stepFireWarning } from './fire-warning.js';
import { updatePlatforms } from './collection.js';
import { createInventory } from './inventory.js';
import { applyItemInput } from './item-use.js';
import { stageAt } from './height.js';
import { clamp, wingThreshold } from './params.js';
import { jumpHeight, jumpSpeed, stepPlayer } from './physics.js';
import { hashString } from './rng.js';
import { canRetry } from './status.js';
import { tutorialPaused } from './tutorial.js';
import { TUTORIAL_SEED, tutorialTower, updateTutorial } from './tutorial-run.js';
import { enemyInteractions } from './world/enemies.js';
import { platformState } from './world/platforms.js';
import { createTower, updateTower } from './world/tower.js';

export const KICK_TIME = 0.25; // seconds a wall-bounce flash stays visible

function speedFraction(vx, p) {
  return clamp(Math.abs(vx) / p.maxSpeed, 0, 1);
}

function emitJump(events, vx, vertical_speed, p)
{
  let speed;
  let height;
  let floors_gained;

  speed = speedFraction(vx, p);
  height = jumpHeight(vertical_speed, p);
  floors_gained = height / p.floorGap;
  events.push({ type: 'jump', speed, floorsGained: floors_gained });
  if (height >= p.rules.bigJumpHeight)
    events.push({ type: 'jump_big', speed, floorsGained: floors_gained });
}

function snapshot(game) {
  return { x: game.player.x, y: game.player.y, cameraY: game.cameraY };
}

export function createGame(seed, p, viewHeight = p.rules.minViewHeight, mode = 'normal')
{
  let tower;
  let tutorial;
  let start_item;
  let player;
  let camera_y;
  let game;

  start_item = p.startItem;
  if (mode === 'tutorial')
  {
    tower = tutorialTower(p);
    tutorial = { normalSeed: seed, landing: tower.highest, lesson: null };
    seed = TUTORIAL_SEED;
    start_item = null;
  }
  else
    tower = createTower(hashString(seed), p);
  player = { x: p.rules.width / 2, y: 0, vx: 0, vy: 0, boostLeft: 0 };
  camera_y = -p.rules.groundScreenFraction * viewHeight;
  game = {
    seed, mode, tutorial,
    params: p,
    state: 'ready',
    grounded: true,
    firstJumpTick: null,
    firstJumpX: null,
    player,
    inventory: createInventory(p.rules.itemSlots, start_item),
    facing: 1,
    dragon: createDragonMotion(),
    dash: null,
    effects: { magnetUntil: 0 },
    flyingCoins: [],
    fireUntil: 0,
    flap: null,
    burst: null,
    immuneUntil: 0,
    viewHeight,
    cameraY: camera_y,
    tower: updateTower(tower, camera_y, viewHeight, p),
    floor: 0,
    best: 0,
    coins: 0,
    coinStreak: 0,
    lastCoinTick: -Infinity,
    milestones: [],
    events: [],
    danger: 0,
    tick: 0,
    deadTicks: 0,
    deathCause: null,
    deathHistory: createDeathHistory(player.y),
    accumulator: 0,
    takeoff: null,
    pop: null,
    bonusPop: null,
    chain: createChain(),
    savedBestChain: 0,
    chainPop: null,
    chainEndPop: null,
    kick: null,
    trail: [],
    scroll: { speed: 0, from: 0, target: 0, changedAt: 0, hurryUntil: 0 },
  };
  return ({ ...game, warning: distanceWarning(game.danger, p.rules), previous: snapshot(game) });
}

export function resizeGame(game, view_height)
{
  const p = game.params;
  let player_top;
  let camera_y;
  let follow_y;
  let next;

  if (game.viewHeight === view_height)
    return (game);
  player_top = game.player.y - p.rules.playerHeight;
  if (game.grounded)
    camera_y = -p.rules.groundScreenFraction * view_height;
  else
  {
    camera_y = game.cameraY;
    if (game.state === 'running')
      camera_y = deathLineAt(game.cameraY, game.viewHeight) - view_height;
    follow_y = player_top - p.rules.followScreenFraction * view_height;
    camera_y = Math.min(camera_y, follow_y);
  }
  next = {
    ...game, viewHeight: view_height, cameraY: camera_y,
    tower: updateTower(game.tower, camera_y, view_height, p, game.tutorial?.landing.y),
    danger: game.grounded ? 0 : dangerAt(player_top, deathLineAt(camera_y, view_height), view_height),
  };
  next.warning = distanceWarning(next.danger, p.rules);
  return ({ ...next, previous: snapshot(next) });
}

function emitPlatformEvents(events, platforms, time, endTime, cameraY, deathLine) {
  for (const platform of platforms) {
    if (platform.type === 'crumbling' && platform.landedAt !== undefined) {
      if (platformState(platform, time) === 'shaking' && platformState(platform, endTime) === 'falling') {
        events.push({ type: 'crumble' });
      }
    } else if (platform.type === 'vanishing' && platform.y >= cameraY && platform.y < deathLine) {
      if (platformState(platform, time) === 'solid' && platformState(platform, endTime) === 'warning') {
        events.push({ type: 'vanish_warn' });
      }
    }
  }
}

function updateScroll(game, floor, tick, dt, events)
{
  let scroll;
  let p;
  let rules;
  let target;
  let stage;
  let height;
  let index;

  if (game.tutorial || game.grounded)
    return (game.scroll);
  scroll = game.scroll;
  p = game.params;
  rules = p.rules;
  target = 0;
  stage = 0;
  height = floor * p.floorGap;
  if (height >= rules.scrollStartHeight || (tick - game.firstJumpTick) * dt >= rules.scrollStartTime)
  {
    target = p.scroll0;
    stage = 1;
    index = stageAt(height, rules.scrollHeights);
    if (index >= 0)
    {
      target = p.scrollSpeeds[index];
      stage = index + 2;
    }
  }
  if (scroll.target !== target) {
    const hurryUntil = target > scroll.target ? tick + Math.round(rules.hurryTime / dt) : 0;
    if (hurryUntil) events.push({ type: 'speed_up', stage });
    scroll = { from: scroll.speed, target, changedAt: tick - 1, hurryUntil };
  }
  if (scroll.speed === target) return scroll;

  const t = Math.min(1, (tick - scroll.changedAt) * dt / rules.scrollEaseTime);
  const eased = t * t * (3 - 2 * t);
  return { ...scroll, speed: scroll.from + (target - scroll.from) * eased };
}

function startGame(game)
{
  return ({ ...game, state: 'running', events: [] });
}

function resetPractice(game)
{
  let fresh;

  fresh = createGame(game.tutorial.normalSeed, game.params, game.viewHeight, 'tutorial');
  if (game.tutorial.normalParams)
    fresh.tutorial.normalParams = game.tutorial.normalParams;
  return ({ ...fresh, state: 'running', tick: game.tick, accumulator: game.accumulator });
}

export function stepGame(game, input, dt)
{
  let next;
  let normal;

  if (!game.tutorial)
    return (stepRun(game, input, dt));
  if (input.skip || tutorialPaused(game.tutorial.lesson))
  {
    if (!input.skip && !input.continue)
      return ({ ...game, events: [] });
    next = { ...game, events: [] };
  }
  else
  {
    if (game.tutorial.lesson?.step === 'run' && input.use)
      input = { ...input, use: false };
    next = stepRun(game, input, dt);
    if (next.state === 'ready')
      return (next);
  }
  next = updateTutorial(next, input, resetPractice);
  if (next.tutorial.lesson.step !== 'finish')
    return (next);
  normal = createGame(game.tutorial.normalSeed, game.tutorial.normalParams ?? game.params, game.viewHeight);
  return ({ ...normal, events: next.events });
}

function stepRun(game, input, dt)
{
  let dash;
  let facing;
  let death_history;
  let death_cause;
  let milestone_bonus;
  let bonus_pop;
  let chain;
  let chain_pop;
  let chain_end_pop;
  let transition;
  let best_chain;

  const p = game.params;
  const rules = p.rules;
  if (game.state === 'ready')
  {
    if (input.start)
      return (startGame(game));
    if (game.events.length)
      return ({ ...game, events: [] });
    return (game);
  }
  if (game.state === 'dead') {
    if (input.start && canRetry(game, dt))
    {
      const seed = p.seed ?? input.seed ?? game.seed;
      return startGame({ ...createGame(seed, p, game.viewHeight), best: game.best });
    }
    return { ...game, previous: snapshot(game), deadTicks: game.deadTicks + 1, events: [] };
  }

  const tick = game.tick + 1;
  const time = game.tick * dt;
  const events = [];
  game = applyItemInput(game, input, tick, dt, events);
  dash = game.dash;
  const result = stepPlayer(game.player, input, game.tower.platforms, p, dt, time, dash?.direction, game.grounded);
  const { landing, wallBounce } = result.events;
  if (dash && (wallBounce || tick >= dash.endTick))
  {
    if (wallBounce)
      result.player.vx = clamp(result.player.vx, -p.maxSpeed, p.maxSpeed);
    else
      result.player.vx = dash.direction * p.maxSpeed;
    dash = null;
  }
  let { floor, takeoff, pop, kick, trail, milestones } = game;
  bonus_pop = game.bonusPop;
  ({ chain, chainPop: chain_pop, chainEndPop: chain_end_pop } = game);
  best_chain = game.savedBestChain;
  if (!game.tutorial && chain_end_pop && (tick - chain_end_pop.tick) * dt >= CHAIN_END_TIME)
    chain_end_pop = null;
  if (bonus_pop && (tick - bonus_pop.tick) * dt >= rules.popTime)
    bonus_pop = null;
  if (pop && (tick - pop.tick) * dt >= rules.popTime) pop = null;
  if (kick && (tick - kick.tick) * dt >= KICK_TIME) kick = null;
  if (wallBounce) {
    kick = { side: wallBounce, y: result.player.y, tick };
    events.push({ type: 'wall_kick', speed: speedFraction(result.player.vx, p) });
  }
  if (game.grounded && input.use)
  {
    result.player.vy = -jumpSpeed(result.player.vx, p);
    takeoff = { floor: 0, speed: -result.player.vy, tick };
    emitJump(events, result.player.vx, takeoff.speed, p);
    game = { ...game, grounded: false, firstJumpTick: tick, firstJumpX: result.player.x };
  }
  milestone_bonus = 0;
  if (landing)
  {
    if (game.tutorial)
      game = { ...game, tutorial: { ...game.tutorial, landing } };
    const index = landing.index;
    const gained = index - takeoff.floor;
    if (gained * p.floorGap >= rules.bigJumpHeight)
      pop = { gained, tick };
    takeoff = { floor: index, speed: -result.player.vy, tick };
    floor = Math.max(floor, index);
    if (landing.type === 'spring') events.push({ type: 'spring' });
    emitJump(events, result.player.vx, takeoff.speed, p);
    if (!game.tutorial)
    {
      transition = landChain(chain, gained, p, best_chain);
      best_chain = recordAfter(transition, best_chain);
      chain = transition.chain;
      events.push(...transition.events);
      ({ chainPop: chain_pop, chainEndPop: chain_end_pop } = chainFeedback(transition, tick, chain_pop, chain_end_pop));
    }
    if (index > 0 && index % rules.milestoneEvery === 0 && !milestones.includes(index))
    {
      milestones = [...milestones, index];
      milestone_bonus = rules.milestoneScales;
      bonus_pop = { amount: milestone_bonus, tick };
      events.push({ type: 'milestone', floor: index });
    }
  }

  let { player, coins, coinStreak, lastCoinTick, tower, inventory, effects, flyingCoins: flying_coins } =
    updatePlatforms(game, result.player, landing, dt, events);
  coins += milestone_bonus;
  if (game.fireUntil === tick) events.push({ type: 'fire_end' });
  let immuneUntil = game.immuneUntil;
  if (tower.enemies.length && (!game.dash || game.fireUntil > tick)) {
    const encounter = enemyInteractions(tower.enemies, player, game.fireUntil > tick, immuneUntil, tick, dt, p);
    if (encounter) {
      ({ player, immuneUntil } = encounter);
      coins += encounter.coins;
      if (encounter.enemies !== tower.enemies) tower = { ...tower, enemies: encounter.enemies };
      events.push(...encounter.events);
    }
  }
  const scroll = updateScroll(game, floor, tick, dt, events);
  const playerTop = player.y - rules.playerHeight;
  const followY = playerTop - rules.followScreenFraction * game.viewHeight;
  const cameraY = Math.min(game.cameraY - scroll.speed * dt, followY);
  const deathLine = deathLineAt(cameraY, game.viewHeight);
  const danger = game.grounded ? 0 : dangerAt(playerTop, deathLine, game.viewHeight);
  const state = playerTop > deathLine ? 'dead' : 'running';
  emitPlatformEvents(events, tower.platforms, time, tick * dt, cameraY, deathLine);
  death_history = trackDeathHistory(game, player, landing, result.events.landingX, events, tick, dt);
  death_cause = null;
  if (state === 'dead' && !game.tutorial)
  {
    if (chain.links > 0)
    {
      transition = endChain(chain, best_chain);
      best_chain = recordAfter(transition, best_chain);
      chain = transition.chain;
      events.push(...transition.events);
      ({ chainPop: chain_pop, chainEndPop: chain_end_pop } = chainFeedback(transition, tick, chain_pop, chain_end_pop));
    }
    death_cause = classifyDeath(death_history, tick, player.y, p.floorGap, dt);
    events.push({ type: 'death', floor, cause: death_cause });
  }

  facing = Math.sign(player.vx) || game.facing;
  if (Math.abs(player.vx) < wingThreshold(p))
  {
    if (trail.length)
      trail = [];
  }
  else if (tick % rules.trailSampleSteps === 0)
  {
    trail = [...trail.slice(1 - rules.trailSamples), { x: game.player.x, y: game.player.y, facing: game.facing }];
  }

  return {
    ...game, state, player, inventory, dash, facing, effects, flyingCoins: flying_coins, immuneUntil,
    cameraY, floor, coins, coinStreak, lastCoinTick, milestones, takeoff, pop, kick, tick, trail, scroll, danger, events,
    bonusPop: bonus_pop,
    chain, chainPop: chain_pop, chainEndPop: chain_end_pop, savedBestChain: best_chain,
    deathCause: death_cause, deathHistory: death_history,
    dragon: stepDragonMotion(game, player, kick || dash, dt, events),
    warning: stepFireWarning(game, playerTop, deathLine, danger, dt),
    best: Math.max(game.best, floor),
    tower: updateTower(tower, cameraY, game.viewHeight, p, game.tutorial?.landing.y),
    previous: snapshot(game),
  };
}
