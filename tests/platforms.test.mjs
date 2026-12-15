import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launch } from './launch.mjs';
import { stepGame } from '../src/game.js';
import { DEFAULTS as p } from '../src/params.js';
import { jumpSpeed, stepPlayer } from '../src/physics.js';
import {
  CRUMBLE_DELAY, CRUMBLE_FALL, isLandable, platformState, platformX, VANISH_CYCLE,
} from '../src/world/platforms.js';

const dt = p.rules.step;
const slab = { index: 1, x: 200, y: -120, width: 140, backbone: true };
const falling = { x: 270, y: -121, vx: 0, vy: 180 };

test('crumbling kicks off a normal jump before shaking, falling, and staying gone', () => {
  const crumble = { ...slab, type: 'crumbling', backbone: false };
  let game = launch('crumble', p);
  game = { ...game, player: falling, tower: { ...game.tower, platforms: [crumble] } };
  game = stepGame(game, {}, dt);
  const [landed] = game.tower.platforms;
  assert.equal(game.player.vy, -p.jumpBase);
  assert.equal(game.player.y, slab.y);
  assert.equal(crumble.landedAt, undefined);
  assert.equal(landed.landedAt, game.tick * dt);
  assert.equal(platformState(landed, landed.landedAt + CRUMBLE_DELAY - 0.001), 'shaking');
  assert.ok(isLandable(landed, landed.landedAt + CRUMBLE_DELAY - 0.001));
  assert.equal(platformState(landed, landed.landedAt + CRUMBLE_DELAY), 'falling');
  assert.equal(stepPlayer(falling, {}, [landed], p, dt, landed.landedAt + CRUMBLE_DELAY).events.landing, null);
  assert.equal(platformState(landed, landed.landedAt + CRUMBLE_DELAY + CRUMBLE_FALL), 'gone');
  assert.equal(platformState(landed, 40), 'gone');
});

test('vanishing slabs are one-way and stay landable through the warning step', () => {
  const vanish = { ...slab, type: 'vanishing', phase: 0.4 };
  assert.equal(platformState(vanish, 0), 'solid');
  assert.equal(platformState(vanish, 1.41), 'warning');
  assert.equal(platformState(vanish, 2.01), 'gone');
  assert.equal(platformState(vanish, VANISH_CYCLE), 'solid');
  const warning = stepPlayer(falling, {}, [vanish], p, dt, 1.999);
  assert.equal(warning.events.landing, vanish);
  assert.equal(warning.player.vy, -p.jumpBase);
  assert.equal(stepPlayer(falling, {}, [vanish], p, dt, 2.01).events.landing, null);
  const rising = { ...falling, y: -119, vy: -180 };
  assert.equal(stepPlayer(rising, {}, [vanish], p, dt, 1.7).events.landing, null);
});

test('spring launch applies the floor and speed multiplier without changing horizontal motion', () => {
  const spring = { ...slab, type: 'spring' };
  for (const vx of [0, p.maxSpeed]) {
    const step = stepPlayer({ ...falling, vx }, { right: vx > 0 }, [spring], p, dt);
    assert.equal(step.events.landing, spring);
    assert.equal(step.player.vx, vx);
    assert.equal(step.player.vy, -Math.max(jumpSpeed(vx, p) * 1.35, p.jumpBase * 1.9));
  }
});

test('moving collision uses the start-of-step position on the seeded sine rail', () => {
  const moving = { ...slab, type: 'moving', width: 80, amplitude: 100, period: 2, phase: Math.PI / 2 };
  assert.equal(platformX(moving, 0), 300);
  assert.equal(platformX(moving, 0.5), 200);
  assert.equal(platformX(moving, 1), 100);
  assert.equal(platformX(moving, 2), 300);
  const aligned = stepPlayer({ ...falling, x: 340 }, {}, [moving], p, dt, 0);
  assert.equal(aligned.events.landing, moving);
  assert.equal(stepPlayer({ ...falling, x: 340 }, {}, [moving], p, dt, 1).events.landing, null);

  const edge = { ...moving, phase: 0 };
  const near = { ...falling, x: edge.x - p.rules.playerWidth / 2 + 0.1 };
  assert.equal(stepPlayer(near, {}, [edge], p, dt, 0).events.landing, edge);
  assert.equal(stepPlayer(near, {}, [edge], p, dt, dt).events.landing, null);
});
