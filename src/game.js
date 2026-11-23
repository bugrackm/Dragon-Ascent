import { jumpSpeed, overlapsX, stepPlayer } from './physics.js';
import { hashString } from './rng.js';
import { isLandable, platformX, recordLanding } from './world/platforms.js';
import { createTower, updateTower } from './world/tower.js';

export const KICK_TIME = 0.25; // seconds a wall-bounce flash stays visible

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
    viewHeight,
    cameraY,
    tower: updateTower(createTower(hashString(seed), p), cameraY, viewHeight, p),
    floor: 0,
    best: 0,
    coins: 0,
    tick: 0,
    deadTicks: 0,
    accumulator: 0,
    takeoff: null,
    pop: null,
    kick: null,
    trail: [],
    scroll: { speed: 0, from: 0, target: 0, changedAt: 0, hurryUntil: 0 },
  };
  return { ...game, previous: snapshot(game) };
}

export function resizeGame(game, viewHeight) {
  if (game.viewHeight === viewHeight) return game;
  const p = game.params;
  const cameraY = game.state === 'ready'
    ? -p.rules.groundScreenFraction * viewHeight
    : Math.min(game.cameraY, game.player.y - p.rules.playerHeight - p.rules.followScreenFraction * viewHeight);
  const next = { ...game, viewHeight, cameraY, tower: updateTower(game.tower, cameraY, viewHeight, p) };
  return { ...next, previous: snapshot(next) };
}

function touches(player, item, platform, time, p) {
  const halfSize = item.size / 2;
  return player.y > item.y - halfSize
    && player.y - p.rules.playerHeight < item.y + halfSize
    && isLandable(platform, time)
    && overlapsX(player.x, p.rules.playerWidth / 2, platformX(platform, time) + item.offset - halfSize,
      item.size, p);
}

function updatePlatforms(tower, player, landing, time, dt, p) {
  let platforms = tower.platforms;
  let coins = 0;
  for (let i = 0; i < platforms.length; i++) {
    const platform = platforms[i];
    let next = platform === landing ? recordLanding(platform, time + dt) : platform;
    const coin = platform.coin && touches(player, platform.coin, platform, time, p);
    const boost = platform.pickup && touches(player, platform.pickup, platform, time, p);
    if (coin || boost) {
      if (coin) coins++;
      if (boost) player = { ...player, vy: -p.boost[0], boostLeft: p.boost[1] };
      next = { ...next, coin: coin ? undefined : next.coin, pickup: boost ? undefined : next.pickup };
    }
    if (next === platform) continue;
    if (platforms === tower.platforms) platforms = platforms.slice();
    platforms[i] = next;
  }
  return { player, coins, tower: platforms === tower.platforms ? tower : { ...tower, platforms } };
}

function updateScroll(scroll, floor, tick, dt, p) {
  const rules = p.rules;
  let target = 0;
  if (floor >= rules.scrollStartFloor || tick * dt >= rules.scrollStartTime) {
    target = p.scroll0;
    for (let i = 0; i < rules.scrollFloors.length; i++) {
      if (floor >= rules.scrollFloors[i]) target = p.scrollSpeeds[i];
    }
  }
  if (scroll.target !== target) {
    const hurryUntil = target > scroll.target ? tick + Math.round(rules.hurryTime / dt) : 0;
    scroll = { from: scroll.speed, target, changedAt: tick - 1, hurryUntil };
  }
  if (scroll.speed === target) return scroll;

  const t = Math.min(1, (tick - scroll.changedAt) * dt / rules.scrollEaseTime);
  const eased = t * t * (3 - 2 * t);
  return { ...scroll, speed: scroll.from + (target - scroll.from) * eased };
}

function startGame(game) {
  const speed = jumpSpeed(0, game.params);
  return {
    ...game,
    state: 'running',
    player: { ...game.player, vy: -speed },
    takeoff: { floor: 0, speed },
  };
}

export function stepGame(game, input, dt) {
  const p = game.params;
  const rules = p.rules;
  if (game.state === 'ready') return input.start ? startGame(game) : game;
  if (game.state === 'dead') {
    if (input.start && game.deadTicks * dt >= rules.retryDelay) {
      const seed = p.seed ?? input.seed ?? game.seed;
      return startGame({ ...createGame(seed, p, game.viewHeight), best: game.best });
    }
    return { ...game, previous: snapshot(game), deadTicks: game.deadTicks + 1 };
  }

  const tick = game.tick + 1;
  const time = game.tick * dt;
  const result = stepPlayer(game.player, input, game.tower.platforms, p, dt, time);
  let { player } = result;
  let { floor, takeoff, pop, kick, coins, trail, tower } = game;
  if (pop && (tick - pop.tick) * dt >= rules.popTime) pop = null;
  if (kick && (tick - kick.tick) * dt >= KICK_TIME) kick = null;
  if (result.events.wallBounce) kick = { side: result.events.wallBounce, y: player.y, tick };
  if (result.events.landing) {
    const index = result.events.landing.index;
    const gained = index - takeoff.floor;
    if (gained >= rules.bigJumpFloors) pop = { gained, tick };
    takeoff = { floor: index, speed: -player.vy };
    floor = Math.max(floor, index);
  }

  const updated = updatePlatforms(tower, player, result.events.landing, time, dt, p);
  ({ player, tower } = updated);
  coins += updated.coins;

  const scroll = updateScroll(game.scroll, floor, tick, dt, p);
  const playerTop = player.y - rules.playerHeight;
  const followY = playerTop - rules.followScreenFraction * game.viewHeight;
  const cameraY = Math.min(game.cameraY - scroll.speed * dt, followY);
  const state = playerTop > cameraY + game.viewHeight ? 'dead' : 'running';

  if (Math.abs(player.vx) <= p.maxSpeed * rules.trailSpeedFraction) {
    if (trail.length) trail = [];
  } else if (tick % rules.trailSampleSteps === 0) {
    trail = [...trail.slice(1 - rules.trailSamples), { x: game.player.x, y: game.player.y }];
  }

  return {
    ...game, state, player, cameraY, floor, coins, takeoff, pop, kick, tick, trail, scroll,
    best: Math.max(game.best, floor),
    tower: updateTower(tower, cameraY, game.viewHeight, p),
    previous: snapshot(game),
  };
}
