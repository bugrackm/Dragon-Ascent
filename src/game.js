import { clamp } from './params.js';
import { jumpHeight, jumpSpeed, stepPlayer } from './physics.js';
import { hashString } from './rng.js';
import { enemyInteractions, fireBurst } from './world/enemies.js';
import { touchesItem } from './world/pickups.js';
import { platformState, recordLanding } from './world/platforms.js';
import { createTower, updateTower } from './world/tower.js';

export const KICK_TIME = 0.25; // seconds a wall-bounce flash stays visible
const COIN_STREAK_TIME = 1.5;

function dangerAt(playerTop, deathLine, viewHeight) {
  return clamp(1 - (deathLine - playerTop) / (viewHeight / 2), 0, 1);
}

function speedFraction(vx, p) {
  return clamp(Math.abs(vx) / p.maxSpeed, 0, 1);
}

function emitJump(events, vx, verticalSpeed, p) {
  const speed = speedFraction(vx, p);
  const floorsGained = jumpHeight(verticalSpeed, p) / p.floorGap;
  events.push({ type: 'jump', speed, floorsGained });
  if (floorsGained >= p.rules.bigJumpFloors) events.push({ type: 'jump_big', speed, floorsGained });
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
    danger: dangerAt(player.y - p.rules.playerHeight, cameraY + viewHeight, viewHeight),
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
  next.danger = dangerAt(game.player.y - p.rules.playerHeight, cameraY + viewHeight, viewHeight);
  return { ...next, previous: snapshot(next) };
}

function updatePlatforms(game, player, landing, dt, events) {
  const { tower, params: p } = game;
  const tick = game.tick + 1;
  const time = game.tick * dt;
  let platforms = tower.platforms;
  let { coins, coinStreak, lastCoinTick, item } = game;
  if ((tick - lastCoinTick) * dt > COIN_STREAK_TIME) coinStreak = 0;
  for (let i = 0; i < platforms.length; i++) {
    const platform = platforms[i];
    let next = platform === landing ? recordLanding(platform, tick * dt) : platform;
    const coin = platform.coin && touchesItem(player, platform.coin, platform, time, p);
    const pickup = platform.pickup && touchesItem(player, platform.pickup, platform, time, p);
    if (coin || pickup) {
      if (coin) {
        coins++;
        lastCoinTick = tick;
        coinStreak = Math.min(8, coinStreak + 1);
        events.push({ type: 'coin', streak: coinStreak });
      }
      if (pickup) {
        const kind = platform.pickup.kind ?? 'boost';
        if (kind === 'boost') {
          player = { ...player, vy: -p.boost[0], boostLeft: p.boost[1] };
          events.push({ type: 'boost' });
        } else if (item) {
          coins += p.rules.itemCoins;
          events.push({ type: 'item_full', kind });
        } else {
          item = kind;
          events.push({ type: 'pickup', kind });
        }
      }
      next = { ...next, coin: coin ? undefined : next.coin, pickup: pickup ? undefined : next.pickup };
    }
    if (next === platform) continue;
    if (platforms === tower.platforms) platforms = platforms.slice();
    platforms[i] = next;
  }
  return { player, coins, coinStreak, lastCoinTick, item,
    tower: platforms === tower.platforms ? tower : { ...tower, platforms } };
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

function updateScroll(scroll, floor, tick, dt, p, events) {
  const rules = p.rules;
  let target = 0;
  let stage = 0;
  if (floor >= rules.scrollStartFloor || tick * dt >= rules.scrollStartTime) {
    target = p.scroll0;
    stage = 1;
    for (let i = 0; i < rules.scrollFloors.length; i++) {
      if (floor >= rules.scrollFloors[i]) {
        target = p.scrollSpeeds[i];
        stage = i + 2;
      }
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

function useItem(game, tick, dt, events) {
  const { player, params: p } = game;
  if (game.item === 'wings') {
    events.push({ type: 'wings' });
    return {
      ...game, item: null, flap: { tick },
      player: { ...player, vy: Math.min(player.vy, -p.wingLaunch) },
      immuneUntil: Math.max(game.immuneUntil, tick + Math.ceil(p.rules.wingImmunity / dt)),
    };
  }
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

export function stepGame(game, input, dt) {
  const p = game.params;
  const rules = p.rules;
  if (game.state === 'ready') return input.start ? startGame(game) : game;
  if (game.state === 'dead') {
    if (input.start && game.deadTicks * dt >= rules.retryDelay) {
      const seed = p.seed ?? input.seed ?? game.seed;
      return startGame({ ...createGame(seed, p, game.viewHeight), best: game.best });
    }
    return { ...game, previous: snapshot(game), deadTicks: game.deadTicks + 1, events: [] };
  }

  const tick = game.tick + 1;
  const time = game.tick * dt;
  const events = [];
  if (input.use && game.item) game = useItem(game, tick, dt, events);
  const result = stepPlayer(game.player, input, game.tower.platforms, p, dt, time);
  const { landing, wallBounce } = result.events;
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
    if (gained >= rules.bigJumpFloors) pop = { gained, tick };
    takeoff = { floor: index, speed: -result.player.vy };
    floor = Math.max(floor, index);
    if (landing.type === 'spring') events.push({ type: 'spring' });
    emitJump(events, result.player.vx, takeoff.speed, p);
    if (index > 0 && index % rules.milestoneEvery === 0 && !milestones.includes(index)) {
      milestones = [...milestones, index];
      events.push({ type: 'milestone', floor: index });
    }
  }

  let { player, coins, coinStreak, lastCoinTick, tower, item } =
    updatePlatforms(game, result.player, landing, dt, events);
  if (game.fireUntil === tick) events.push({ type: 'fire_end' });
  let immuneUntil = game.immuneUntil;
  if (tower.enemies.length) {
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
  const deathLine = cameraY + game.viewHeight;
  const danger = dangerAt(playerTop, deathLine, game.viewHeight);
  const state = playerTop > deathLine ? 'dead' : 'running';
  emitPlatformEvents(events, tower.platforms, time, tick * dt, cameraY, deathLine);
  if (state === 'dead') events.push({ type: 'death', floor });

  if (Math.abs(player.vx) <= p.maxSpeed * rules.trailSpeedFraction) {
    if (trail.length) trail = [];
  } else if (tick % rules.trailSampleSteps === 0) {
    trail = [...trail.slice(1 - rules.trailSamples), { x: game.player.x, y: game.player.y }];
  }

  return {
    ...game, state, player, item, immuneUntil, cameraY, floor, coins, coinStreak, lastCoinTick, milestones,
    takeoff, pop, kick, tick, trail, scroll, danger, events,
    best: Math.max(game.best, floor),
    tower: updateTower(tower, cameraY, game.viewHeight, p),
    previous: snapshot(game),
  };
}
