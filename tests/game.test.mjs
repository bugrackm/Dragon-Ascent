import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createGame, stepGame } from '../src/game.js';
import { parseParams } from '../src/params.js';
import { hashString } from '../src/rng.js';
import { advance } from '../src/sim.js';
import { createTower, ensureFloors } from '../src/world/tower.js';
import { runBot } from './bot.mjs';

const p = parseParams();
const dt = p.rules.step;
const idle = { left: false, right: false };
const right = { left: false, right: true };
const start = { ...idle, start: true };
const airborne = { x: 270, y: 0, vx: 0, vy: 0, boostLeft: 0 };

function close(actual, expected, epsilon = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `expected ${actual} to be within ${epsilon} of ${expected}`);
}

function scriptedInput(time) {
  const tick = Math.round(time / dt);
  if (tick < 65 || tick >= 225) return right;
  if (tick < 150) return { left: true, right: false };
  return idle;
}

function play(seed, params, durations, seconds) {
  let game = stepGame(createGame(seed, params), start, dt);
  let elapsed = 0;
  for (let i = 0; elapsed < seconds - 1e-12; i++) {
    const frameDt = Math.min(durations[i % durations.length], seconds - elapsed);
    ({ game } = advance(game, frameDt, scriptedInput, params));
    elapsed += frameDt;
  }
  return game;
}

test('a three-second input script is frame-rate independent at 30, 60, 144 Hz and jitter', () => {
  const reference = play('frame-rate', p, [1 / 60], 3);
  assert.equal(reference.tick, 360);
  for (const durations of [[1 / 30], [1 / 144], [0.005, 0.042, 0.011, 0.019]]) {
    const actual = play('frame-rate', p, durations, 3);
    assert.equal(actual.tick, reference.tick);
    close(actual.player.x, reference.player.x, 1);
    close(actual.player.y, reference.player.y, 1);
    assert.deepEqual(actual.player, reference.player);
  }
  const result = advance(createGame('clamp', p), 1, idle);
  assert.equal(result.steps, 12);
  assert.equal(result.alpha, 0);
});

test('a collected boost rises at constant speed through floors and then restores gravity', () => {
  const params = parseParams('?sicrama=1200,0.1');
  let game = stepGame(createGame('boost', params), start, dt);
  const pickup = { offset: 270, y: -20, size: params.rules.boostSize };
  const coin = { offset: 270, y: -30, size: params.rules.coinSize };
  const [ground, ...rest] = game.tower.platforms;
  game = {
    ...game,
    tower: { ...game.tower, platforms: [{ ...ground, pickup, coin }, ...rest] },
  };
  game = stepGame(game, right, dt);
  assert.equal(game.player.boostLeft, 0.1);
  assert.equal(game.player.vy, -1200);
  assert.equal(game.coins, 1);
  assert.equal(game.tower.platforms[0].pickup, undefined);
  assert.equal(game.tower.platforms[0].coin, undefined);

  const initial = game.player;
  for (let i = 0; i < 12; i++) game = stepGame(game, right, dt);
  close(game.player.y, initial.y - 120);
  close(game.player.boostLeft, 0);
  close(game.player.vy, -1200);
  assert.ok(game.player.vx > initial.vx);
  assert.equal(game.floor, 0);
  game = stepGame(game, idle, dt);
  close(game.player.vy, -1200 + params.gravity * dt);
  assert.equal(game.coins, 1);
});

test('death uses the player top, and retry is locked for 0.4 seconds', () => {
  let game = stepGame(createGame('first', p), start, dt);
  const bottom = game.cameraY + game.viewHeight;
  game = { ...game, floor: 12, player: { ...airborne, y: bottom + 20 } };
  game = stepGame(game, idle, dt);
  assert.equal(game.state, 'running');
  game = { ...game, player: { ...airborne, y: bottom + p.rules.playerHeight + 1 } };
  game = stepGame(game, idle, dt);
  assert.equal(game.state, 'dead');
  assert.equal(game.best, 12);

  const lockTicks = p.rules.retryDelay / dt;
  for (let i = 0; i < lockTicks; i++) {
    game = stepGame(game, { ...start, seed: 'early' }, dt);
    assert.equal(game.state, 'dead');
  }
  game = stepGame(game, { ...start, seed: 'second' }, dt);
  assert.equal(game.state, 'running');
  assert.equal(game.seed, 'second');
  assert.equal(game.floor, 0);
  assert.equal(game.best, 12);
  const seeded = parseParams('?seed=fixed');
  const dead = { ...createGame(seeded.seed, seeded), state: 'dead', deadTicks: lockTicks };
  assert.equal(stepGame(dead, { ...start, seed: 'ignored' }, dt).seed, seeded.seed);
});

test('same seed and script reproduce the full state, including lazy tower generation', () => {
  const params = parseParams('?duvar=0&pickup=7&coin=0.6');
  const first = play('determinism', params, [1 / 60], 3);
  const repeat = play('determinism', params, [1 / 60], 3);
  assert.deepEqual(first, repeat);
  assert.notDeepEqual(first.tower.platforms, play('other', params, [1 / 60], 3).tower.platforms);
  const tower = createTower(hashString('determinism'), params);
  const whole = ensureFloors(tower, 110);
  const chunks = ensureFloors(ensureFloors(tower, 53), 110);
  assert.deepEqual(whole, chunks);
  assert.equal(tower.platforms.length, 1);
  const pickupFloors = [0, ...whole.platforms.filter((floor) => floor.pickup).map((floor) => floor.index)];
  assert.ok(pickupFloors.length > 10);
  for (let i = 1; i < pickupFloors.length; i++) {
    const gap = pickupFloors[i] - pickupFloors[i - 1];
    assert.ok(gap >= 5 && gap <= 9, `Pickup interval was ${gap}`);
  }
});

test('camera follows upward and eases scroll on a timed start or floor milestones', () => {
  const ready = createGame('scroll', p);
  const running = stepGame(ready, start, dt);
  let game = { ...running, tick: 358 };
  game = stepGame(game, idle, dt);
  assert.equal(game.scroll.speed, 0);
  game = stepGame(game, idle, dt);
  assert.ok(game.scroll.speed > 0 && game.scroll.speed < p.scroll0);

  game = { ...running, floor: 5, player: { ...airborne, y: -800 } };
  game = stepGame(game, idle, dt);
  assert.equal(game.scroll.target, p.scroll0);
  close(game.player.y - p.rules.playerHeight - game.cameraY, 0.35 * game.viewHeight);
  for (let i = 1; i < 120; i++) {
    const previousY = game.cameraY;
    game = stepGame(game, idle, dt);
    assert.ok(game.cameraY <= previousY);
  }
  assert.equal(game.scroll.speed, p.scroll0);
  game = stepGame({ ...game, floor: 25 }, idle, dt);
  assert.ok(game.scroll.speed > p.scroll0 && game.scroll.speed < p.scrollSpeeds[0]);
  assert.equal(game.scroll.target, p.scrollSpeeds[0]);
});

test('every scroll increase eases for one second and flashes the HUD for 1.2 seconds', () => {
  const stages = [[5, 45], [25, 80], [50, 110], [100, 150], [150, 185],
    [200, 215], [300, 250], [400, 280], [500, 310]];
  let game = stepGame(createGame('hurry', p), start, dt);
  for (const [floor, target] of stages) {
    game = stepGame({ ...game, floor }, idle, dt);
    const until = game.scroll.hurryUntil;
    assert.equal(game.scroll.target, target);
    assert.ok(game.scroll.speed > game.scroll.from && game.scroll.speed < target);
    assert.equal(until - game.tick, Math.round(1.2 / dt));
    for (let i = 1; i <= Math.round(1.2 / dt); i++) {
      // Hold a safe altitude in this clock test, including the late stages.
      game = stepGame({ ...game, player: { ...airborne, y: game.cameraY + 500 } }, idle, dt);
      if (i === 119) assert.equal(game.scroll.speed, target);
      assert.equal(game.scroll.hurryUntil, until);
    }
    assert.equal(game.tick, until);
  }
});

test('a delayed controller and tower reproduce the same run', () => {
  assert.deepEqual(runBot('repeat', p, 'momentum'), runBot('repeat', p, 'momentum'));
});

for (const mode of ['idle', 'base', 'momentum']) {
  for (const params of [p, parseParams('?dusman=0')]) {
    const enemies = params.enemies ? 'enemies on' : 'enemies off';
    test(`${mode} difficulty gate over 200 seeds with 0.15 s steering latency, ${enemies}`, (t) => {
      const results = Array.from({ length: 200 }, (_, i) => runBot(`bot-${i}`, params, mode));
      assert.ok(results.every((r) => r.state === 'dead'));
      const floors = results.map((r) => r.floor).sort((a, b) => a - b);
      const median = (floors[99] + floors[100]) / 2;
      const reached = floors.filter((floor) => floor >= 250).length;
      t.diagnostic(`Death floors min/Q1/median/Q3/max: ${floors[0]}/${floors[49]}/${median}/${floors[149]}/${floors[199]}; reached 250: ${reached}/200.`);
      if (mode === 'idle') assert.ok(floors[199] < 12);
      if (mode === 'base') {
        assert.ok(results.every((r) => r.maxSpeed <= params.jumpBase / params.k));
        assert.ok(floors[199] < 120, `Base-only bot reached floor ${floors[199]} without speed jumps`);
      }
      if (mode === 'momentum') {
        const launches = results.reduce((n, r) => n + r.launches, 0);
        const higher = results.reduce((n, r) => n + r.landedHigher, 0);
        const bumps = results.reduce((n, r) => n + r.bumps, 0);
        assert.ok(launches > 0);
        assert.equal(bumps > 0, params.enemies);
        t.diagnostic(`Speed jumps with a 3+ floor apex landing higher: ${higher}/${launches} (${(100 * higher / launches).toFixed(2)}%), excluding spring and pickup-assisted flights. Enemy bumps: ${bumps}.`);
        assert.ok(reached >= 140 && median >= 300);
      }
    });
  }
}
