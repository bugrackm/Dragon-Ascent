import { distanceWarning, stepFireWarning } from './fire-warning.js';
import { stageAt } from './height.js';
import { clamp } from './params.js';
import { jumpHeight, jumpSpeed, moveDirection, stepPlayer } from './physics.js';
import { hashString } from './rng.js';
import { coinProgress, collectCoin, flyCoins, launchCoins } from './world/coins.js';
import { enemyInteractions, fireBurst } from './world/enemies.js';
import { touchesItem } from './world/pickups.js';
import { platformState, recordLanding } from './world/platforms.js';
import { createTower, updateTower } from './world/tower.js';

export const KICK_TIME = 0.25; // seconds a wall-bounce flash stays visible

function deathLineAt(camera_y, view_height)
{
  return (camera_y + view_height);
}

function dangerAt(playerTop, deathLine, viewHeight) {
  return clamp(1 - (deathLine - playerTop) / (viewHeight / 2), 0, 1);
}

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

export function createGame(seed, p, viewHeight = p.rules.minViewHeight) {
  const player = { x: p.rules.width / 2, y: 0, vx: 0, vy: 0, boostLeft: 0 };
  const cameraY = -p.rules.groundScreenFraction * viewHeight;
  const game = {
    seed,
    params: p,
    state: 'ready',
    player,
    item: p.startItem,
    facing: 1,
    dash: null,
    effects: { magnetUntil: 0 },
    flyingCoins: [],
    fireUntil: 0,
    flap: null,
    burst: null,
    immuneUntil: 0,
    viewHeight,
    cameraY,
    tower: updateTower(createTower(hashString(seed), p), cameraY, viewHeight, p),
    floor: 0,
    best: 0,
    coins: 0,
    coinStreak: 0,
    lastCoinTick: -Infinity,
    milestones: [],
    events: [],
    danger: dangerAt(player.y - p.rules.playerHeight, deathLineAt(cameraY, viewHeight), viewHeight),
    tick: 0,
    deadTicks: 0,
    accumulator: 0,
    takeoff: null,
    pop: null,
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
  if (game.state === 'ready')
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
    tower: updateTower(game.tower, camera_y, view_height, p),
    danger: dangerAt(player_top, deathLineAt(camera_y, view_height), view_height),
  };
  if (game.state === 'ready')
    next.warning = distanceWarning(next.danger, p.rules);
  return ({ ...next, previous: snapshot(next) });
}

function updatePlatforms(game, player, landing, dt, events)
{
  const { tower, params: p } = game;
  let tick;
  let time;
  let platforms;
  let effects;
  let item;
  let progress;
  let flying_coins;
  let platform;
  let next;
  let pickup;
  let kind;
  let i;

  tick = game.tick + 1;
  time = game.tick * dt;
  platforms = tower.platforms;
  effects = game.effects;
  item = game.item;
  progress = coinProgress(game, tick, dt);
  flying_coins = game.flyingCoins;
  for (i = 0; i < platforms.length; i++)
  {
    platform = platforms[i];
    next = platform;
    if (platform === landing)
      next = recordLanding(platform, tick * dt);
    if (platform.coin && effects.magnetUntil <= tick && touchesItem(player, platform.coin, platform, time, p))
    {
      collectCoin(progress, tick, events);
      next = { ...next, coin: undefined };
    }
    pickup = platform.pickup;
    if (pickup && touchesItem(player, pickup, platform, time, p))
    {
      kind = pickup.kind ?? 'boost';
      if (kind === 'boost')
      {
        player = { ...player, boostLeft: p.boost[1] };
        if (!game.dash)
          player.vy = -p.boost[0];
        events.push({ type: 'boost' });
      }
      else if (kind === 'magnet')
      {
        effects = { ...effects, magnetUntil: tick + Math.ceil(p.magnetTime / dt) };
        events.push({ type: 'magnet' });
      }
      else if (item)
      {
        progress.coins += p.rules.itemCoins;
        events.push({ type: 'item_full', kind });
      }
      else
      {
        item = kind;
        events.push({ type: 'pickup', kind });
      }
      next = { ...next, pickup: undefined };
    }
    if (next === platform)
      continue;
    if (platforms === tower.platforms)
      platforms = platforms.slice();
    platforms[i] = next;
  }
  if (effects.magnetUntil > tick)
    ({ platforms, coins: flying_coins } = launchCoins(platforms, flying_coins, player, time, p));
  flying_coins = flyCoins(flying_coins, player, progress, tick, dt, p, events);
  if (platforms !== tower.platforms)
    return ({ player, ...progress, item, effects, flyingCoins: flying_coins, tower: { ...tower, platforms } });
  return ({ player, ...progress, item, effects, flyingCoins: flying_coins, tower });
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

function updateScroll(scroll, floor, tick, dt, p, events)
{
  let rules;
  let target;
  let stage;
  let height;
  let index;

  rules = p.rules;
  target = 0;
  stage = 0;
  height = floor * p.floorGap;
  if (height >= rules.scrollStartHeight || tick * dt >= rules.scrollStartTime)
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

function startGame(game) {
  const speed = jumpSpeed(0, game.params);
  const events = [];
  emitJump(events, 0, speed, game.params);
  return {
    ...game,
    state: 'running',
    events,
    player: { ...game.player, vy: -speed },
    takeoff: { floor: 0, speed },
  };
}

function startDash(game, input, tick, dt, events)
{
  let direction;
  let steps;

  direction = 0;
  if (input.swipe)
    direction = input.swipe;
  if (!direction)
    direction = moveDirection(input);
  if (!direction)
    direction = Math.sign(game.player.vx);
  if (!direction)
    direction = game.facing;
  steps = Math.ceil(game.params.rules.dashTime / dt);
  events.push({ type: 'dash' });
  return ({
    ...game, item: null, dash: { direction, endTick: tick + steps - 1 },
    player: { ...game.player, boostLeft: 0 },
  });
}

function useItem(game, input, tick, dt, events) {
  const { player, params: p } = game;
  if (game.item === 'wings') {
    events.push({ type: 'wings' });
    return {
      ...game, item: null, flap: { tick },
      player: { ...player, vy: Math.min(player.vy, -p.wingLaunch) },
      immuneUntil: Math.max(game.immuneUntil, tick + Math.ceil(p.rules.wingImmunity / dt)),
    };
  }
  if (game.item === 'dash')
    return (startDash(game, input, tick, dt, events));
  const result = fireBurst(game.tower.enemies, game.cameraY, game.viewHeight, game.tick * dt, p);
  events.push(...result.events, { type: 'fire_burst', burned: result.events.length });
  if (game.fireUntil < tick) events.push({ type: 'fire_start' });
  return {
    ...game, item: null, fireUntil: tick + Math.ceil(p.fireTime / dt),
    burst: { tick, x: player.x, y: player.y - p.rules.playerHeight / 2 },
    tower: { ...game.tower, enemies: result.enemies },
    coins: game.coins + result.coins,
  };
}

export function canRetry(game, dt = game.params.rules.step)
{
  return (game.state === 'dead' && game.deadTicks * dt >= game.params.rules.retryDelay);
}

export function stepGame(game, input, dt) {
  let dash;
  let facing;

  const p = game.params;
  const rules = p.rules;
  if (game.state === 'ready') return input.start ? startGame(game) : game;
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
  if (input.use && game.item) game = useItem(game, input, tick, dt, events);
  else if (input.swipe && game.item === 'dash')
    game = startDash(game, input, tick, dt, events);
  dash = game.dash;
  const result = stepPlayer(game.player, input, game.tower.platforms, p, dt, time, dash?.direction);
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
  if (pop && (tick - pop.tick) * dt >= rules.popTime) pop = null;
  if (kick && (tick - kick.tick) * dt >= KICK_TIME) kick = null;
  if (wallBounce) {
    kick = { side: wallBounce, y: result.player.y, tick };
    events.push({ type: 'wall_kick', speed: speedFraction(result.player.vx, p) });
  }
  if (landing) {
    const index = landing.index;
    const gained = index - takeoff.floor;
    if (gained * p.floorGap >= rules.bigJumpHeight)
      pop = { gained, tick };
    takeoff = { floor: index, speed: -result.player.vy };
    floor = Math.max(floor, index);
    if (landing.type === 'spring') events.push({ type: 'spring' });
    emitJump(events, result.player.vx, takeoff.speed, p);
    if (index > 0 && index % rules.milestoneEvery === 0 && !milestones.includes(index)) {
      milestones = [...milestones, index];
      events.push({ type: 'milestone', floor: index });
    }
  }

  let { player, coins, coinStreak, lastCoinTick, tower, item, effects, flyingCoins: flying_coins } =
    updatePlatforms(game, result.player, landing, dt, events);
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
  const scroll = updateScroll(game.scroll, floor, tick, dt, p, events);
  const playerTop = player.y - rules.playerHeight;
  const followY = playerTop - rules.followScreenFraction * game.viewHeight;
  const cameraY = Math.min(game.cameraY - scroll.speed * dt, followY);
  const deathLine = deathLineAt(cameraY, game.viewHeight);
  const danger = dangerAt(playerTop, deathLine, game.viewHeight);
  const state = playerTop > deathLine ? 'dead' : 'running';
  emitPlatformEvents(events, tower.platforms, time, tick * dt, cameraY, deathLine);
  if (state === 'dead') events.push({ type: 'death', floor });

  facing = Math.sign(player.vx) || game.facing;
  if (game.dash)
    trail = [];
  else if (Math.abs(player.vx) <= p.maxSpeed * rules.trailSpeedFraction) {
    if (trail.length) trail = [];
  } else if (tick % rules.trailSampleSteps === 0) {
    trail = [...trail.slice(1 - rules.trailSamples), { x: game.player.x, y: game.player.y }];
  }

  return {
    ...game, state, player, item, dash, facing, effects, flyingCoins: flying_coins, immuneUntil,
    cameraY, floor, coins, coinStreak, lastCoinTick, milestones, takeoff, pop, kick, tick, trail, scroll, danger, events,
    warning: stepFireWarning(game, playerTop, deathLine, danger, dt),
    best: Math.max(game.best, floor),
    tower: updateTower(tower, cameraY, game.viewHeight, p),
    previous: snapshot(game),
  };
}
