import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULTS, parseParams } from '../src/params.js';
import { jumpHeight, jumpSpeed, stepPlayer } from '../src/physics.js';

const p = parseParams();
const dt = p.rules.step;
const idle = { left: false, right: false };
const right = { left: false, right: true };
const airborne = { x: 270, y: 0, vx: 0, vy: 0, boostLeft: 0 };

function close(actual, expected, epsilon = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `expected ${actual} to be within ${epsilon} of ${expected}`);
}

test('jumpSpeed has a base, a momentum range, and a cap', () => {
  assert.equal(p.floorGap, 150);
  assert.equal(jumpSpeed(299, parseParams('?kat=120')), 1020);
  assert.equal(jumpSpeed(299, p), p.jumpBase);
  assert.equal(jumpSpeed(300, p), p.jumpBase);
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
