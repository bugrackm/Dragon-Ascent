import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createGame, stepGame } from '../src/game.js';
import { createTower, ensureFloors } from '../src/generator.js';
import { DEFAULTS, clamp, parseParams, tuningEntries } from '../src/params.js';
import { jumpHeight, jumpSpeed, stepPlayer } from '../src/physics.js';
import { hashString } from '../src/rng.js';
import { advance } from '../src/sim.js';

const p = parseParams();
const dt = p.rules.step;
const idle = { left: false, right: false };
const right = { left: false, right: true };
const start = { ...idle, start: true };
const airborne = { x: 270, y: 0, vx: 0, vy: 0, boostLeft: 0 };

function close(actual, expected, epsilon = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `expected ${actual} to be within ${epsilon} of ${expected}`);
}

test('jumpSpeed has a base, a momentum range, and a cap', () => {
  assert.equal(jumpSpeed(299, p), 1020);
  assert.equal(jumpSpeed(300, p), 1020);
  assert.equal(jumpSpeed(-400, p), 1360);
  assert.equal(jumpSpeed(560, p), 1900);
  assert.equal(jumpSpeed(-1000, p), 1900);
});

test('a base jump clears floor spacing plus 20 units after URL clamping', () => {
  const extremes = [''];
  for (const g of [1200, 6000]) {
    for (const kat of [60, 200]) {
      for (const taban of [400, 2300]) extremes.push(`?g=${g}&kat=${kat}&taban=${taban}&tavan=400`);
    }
  }
  for (const query of extremes) {
    const params = parseParams(query);
    let player = { ...airborne, vy: -jumpSpeed(0, params) };
    const target = { x: 0, y: -params.floorGap, width: params.rules.width };
    let apex = 0;
    let landing;
    while (!landing && player.y <= 0) {
      const step = stepPlayer(player, idle, [target], params, dt);
      player = step.player;
      apex = Math.max(apex, -player.y);
      landing = step.events.landing;
    }
    assert.equal(landing, target, query);
    assert.ok(apex > params.floorGap + params.rules.baseClearance, `${query}: apex ${apex}`);
    close(apex, jumpHeight(params.jumpBase, params));
    assert.ok(params.jumpMax >= params.jumpBase);
  }
});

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

function attemptsToReach(from, to, params) {
  const center = to.x + to.width / 2;
  const x = clamp(center,
    Math.max(from.x, params.walls ? params.rules.playerWidth / 2 : 0),
    Math.min(from.x + from.width, params.rules.width - (params.walls ? params.rules.playerWidth / 2 : 0)));
  const input = { left: center < x, right: center > x };
  let player = { ...airborne, x, y: from.y, vy: -params.jumpBase };
  let attempts = 1;
  for (let tick = 0; tick < 1000; tick++) {
    const step = stepPlayer(player, input, [from, to], params, dt);
    player = step.player;
    if (step.events.landing === to) return attempts;
    if (step.events.landing === from) attempts++;
    if (attempts > 2 || player.y > from.y) break;
  }
  return Infinity;
}

test('all 400,000 consecutive floor pairs are reachable within two attempts', (t) => {
  let worst = { seed: '', floor: 0, attempts: 0 };
  let longShifts = 0;
  let secondAttempts = 0;
  for (let i = 0; i < 1000; i++) {
    const seed = `tower-${i}`;
    const { floors } = ensureFloors(createTower(hashString(seed), p), 400);
    assert.equal(floors.length, 401);
    for (let n = 1; n <= 400; n++) {
      const from = floors[n - 1];
      const to = floors[n];
      assert.equal(to.y, -n * p.floorGap);
      assert.ok(to.x >= 0 && to.x + to.width <= p.rules.width);
      if (n % 50 === 0) assert.equal(to.width, p.rules.width);
      if (Math.abs(to.x + to.width / 2 - from.x - from.width / 2) >= 120) longShifts++;
      const attempts = attemptsToReach(from, to, p);
      if (attempts === 2) secondAttempts++;
      if (attempts > worst.attempts) worst = { seed, floor: n, attempts };
    }
  }
  assert.ok(worst.attempts <= 2, `Worst seed ${worst.seed}, floor ${worst.floor}: unreachable`);
  assert.ok(longShifts >= 100_000, `Only ${longShifts} shifts moved at least a floor's height horizontally`);
  t.diagnostic(`Worst case: ${worst.seed}, floor ${worst.floor}, ${worst.attempts} bounce(s). ${secondAttempts} pairs used a second bounce. ${longShifts} shifts ≥ 120 units.`);
});

test('walls bounce by default and briefly ignore input toward the wall just hit', () => {
  assert.equal(DEFAULTS.wallBounce, 0.9);
  const q = parseParams('?fren=0');
  // Hit the right wall at speed while holding right.
  let player = stepPlayer({ ...airborne, x: 522, vx: 500 }, right, [], q, dt).player;
  assert.ok(player.vx < -400, `bounce should keep most speed, got ${player.vx}`);
  // Still holding right: during the lock the bounce is not eaten by the held input.
  const lockSteps = Math.floor((q.wallLock - 2 * dt) / dt);
  for (let i = 0; i < lockSteps; i++) player = stepPlayer(player, right, [], q, dt).player;
  assert.ok(player.vx < -400, `held input must not cancel the bounce during the lock, got ${player.vx}`);
  // After the lock, holding right turns the player around again.
  for (let i = 0; i < 30; i++) player = stepPlayer(player, right, [], q, dt).player;
  assert.ok(player.vx > -400, `input applies again after the lock, got ${player.vx}`);
  // Input away from the wall is never locked.
  let away = stepPlayer({ ...airborne, x: 522, vx: 500 }, idle, [], q, dt).player;
  const vxAfterBounce = away.vx;
  away = stepPlayer(away, { left: true, right: false }, [], q, dt).player;
  assert.ok(away.vx < vxAfterBounce, 'pressing away from the wall accelerates during the lock');
});

test('walls stop or bounce horizontal velocity, and wrap preserves it', () => {
  const player = { ...airborne, x: 522, vx: 500 };
  const coast = parseParams('?fren=0&sekme=0');
  const bounce = parseParams('?fren=0&sekme=0.5&sekmekilit=0');
  const wrap = parseParams('?fren=0&duvar=0');
  const stopped = stepPlayer(player, idle, [], coast, dt).player;
  assert.equal(stopped.x, 523);
  assert.equal(stopped.vx, 0);
  assert.equal(stepPlayer(player, idle, [], bounce, dt).player.vx, -250);
  const wrapped = stepPlayer({ ...player, x: 539 }, idle, [], wrap, dt).player;
  close(wrapped.x, 539 + 500 * dt - 540);
  assert.equal(wrapped.vx, 500);
  const noBoost = stepPlayer({ x: 270, y: 0, vx: -1, vy: 0 }, idle, [], p, dt).player;
  assert.equal(noBoost.vx, 0);
  assert.equal(noBoost.boostLeft, 0);
});

test('a collected boost rises at constant speed through floors and then restores gravity', () => {
  const params = parseParams('?sicrama=1200,0.1');
  let game = stepGame(createGame('boost', params), start, dt);
  const pickup = { x: 270, y: -20, size: params.rules.boostSize };
  const coin = { x: 270, y: -30, size: params.rules.coinSize };
  const [ground, ...rest] = game.tower.floors;
  game = {
    ...game,
    tower: { ...game.tower, floors: [{ ...ground, pickup, coin }, ...rest] },
  };
  game = stepGame(game, right, dt);
  assert.equal(game.player.boostLeft, 0.1);
  assert.equal(game.player.vy, -1200);
  assert.equal(game.coins, 1);
  assert.equal(game.tower.floors[0].pickup, undefined);
  assert.equal(game.tower.floors[0].coin, undefined);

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
  assert.notDeepEqual(first.tower.floors, play('other', params, [1 / 60], 3).tower.floors);
  const tower = createTower(hashString('determinism'), params);
  const whole = ensureFloors(tower, 110);
  const chunks = ensureFloors(ensureFloors(tower, 53), 110);
  assert.deepEqual(whole, chunks);
  assert.equal(tower.floors.length, 1);
  const pickupFloors = [0, ...whole.floors.filter((floor) => floor.pickup).map((floor) => floor.index)];
  assert.ok(pickupFloors.length > 10);
  for (let i = 1; i < pickupFloors.length; i++) {
    const gap = pickupFloors[i] - pickupFloors[i - 1];
    assert.ok(gap >= 5 && gap <= 9, `Pickup interval was ${gap}`);
  }
});

test('URL parsing ignores unknown and invalid input, clamps numbers, and parses lists', () => {
  assert.deepEqual(p, DEFAULTS);
  const params = parseParams('?g=invalid&kat=999&duvar=0&sekme=-1&pickup=4.7&hiz=&coin=9'
    + '&kayma=55,80,bad,999&sicrama=150,2.5&debug=1&seed=a%2Bb&unknown=42');
  assert.equal(params.gravity, p.gravity);
  assert.equal(params.floorGap, 200);
  assert.equal(params.walls, false);
  assert.equal(params.wallBounce, 0);
  assert.equal(params.pickupEvery, 5);
  assert.equal(params.maxSpeed, p.maxSpeed);
  assert.equal(params.coinChance, 1);
  assert.deepEqual(params.scrollSpeeds, [55, 80, 125, 500]);
  assert.deepEqual(params.boost, [300, 2.5]);
  assert.equal(params.debug, true);
  assert.equal(params.seed, 'a+b');
  assert.ok(!Object.hasOwn(params, 'unknown'));
  assert.deepEqual(parseParams('?kayma=1,2&sicrama=12').scrollSpeeds, p.scrollSpeeds);
  assert.equal(parseParams('?seed=').seed, '');
  assert.equal(tuningEntries(params).find(({ key }) => key === 'kat').changed, true);
  assert.equal(tuningEntries(params).find(({ key }) => key === 'g').changed, false);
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
