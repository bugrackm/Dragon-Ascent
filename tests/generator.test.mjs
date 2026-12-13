import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floorAtHeight } from '../src/height.js';
import { clamp, parseParams } from '../src/params.js';
import { stepPlayer } from '../src/physics.js';
import { hashString } from '../src/rng.js';
import { backboneWidth, nextIntroduction } from '../src/world/generator.js';
import { platformRange, platformX } from '../src/world/platforms.js';
import { createTower, ensureFloors } from '../src/world/tower.js';

const p = parseParams();
const dt = p.rules.step;
const phaseSamples = 8;
const floorCount = 400;
const seedCount = 1000;

function descendingCrossingStep(params) {
  const target = { x: 0, y: -params.floorGap, width: params.rules.width };
  let player = { x: params.rules.width / 2, y: 0, vx: 0, vy: -params.jumpBase };
  for (let tick = 0; ; tick++) {
    const step = stepPlayer(player, {}, [target], params, dt);
    if (step.events.landing) return tick;
    player = step.player;
  }
}

const crossingTick = descendingCrossingStep(p);

function attemptsToReach(from, to, startTime, moving, params, crossing) {
  const halfWidth = params.rules.playerWidth / 2;
  const targetX = platformX(to, startTime + crossing * dt);
  const center = targetX + to.width / 2;
  const fromX = platformX(from, startTime);
  const nearest = clamp(center, fromX, fromX + from.width);
  const x = params.walls ? clamp(nearest, halfWidth, params.rules.width - halfWidth) : nearest;
  const input = { left: center < x, right: center > x };
  let player = { x, y: from.y, vx: 0, vy: -params.jumpBase };
  let attempts = 1;
  const platforms = [from, to];
  const idle = {};
  for (let tick = 0; tick < 1000; tick++) {
    // For a moving pair, aim for the slab's position at the actual descending
    // crossing and release once the player's center is over its inner half.
    // Static pairs retain the original M1 hold-through-the-jump check.
    const driving = !moving || Math.abs(player.x - center) > to.width / 4;
    const step = stepPlayer(player, driving ? input : idle, platforms, params, dt, startTime + tick * dt);
    player = step.player;
    if (step.events.landing === to) return attempts;
    if (step.events.landing === from) attempts++;
    if (attempts > (moving ? 1 : 2) || player.y > from.y) break;
  }
  return Infinity;
}

function checkReachability(from, to, params, crossing) {
  const moving = to.type === 'moving' ? to : from.type === 'moving' ? from : null;
  if (!moving) return attemptsToReach(from, to, 0, false, params, crossing);

  let worst = 0;
  for (let sample = 0; sample < phaseSamples; sample++) {
    // This grid includes the leftmost and rightmost x of the rail. Sample a
    // moving source at launch, and a moving destination at landing.
    const phase = 2 * Math.PI * sample / phaseSamples;
    const phaseTime = ((phase - moving.phase) / (2 * Math.PI) + 2) * moving.period;
    const launchTime = phaseTime - (moving === to ? crossing * dt : 0);
    worst = Math.max(worst, attemptsToReach(from, to, launchTime, true, params, crossing));
  }
  return worst;
}

test('400,000 backbone pairs are reachable, including eight phases of every moving pair', (t) => {
  let worst = { seed: '', floor: 0, attempts: 0 };
  let longShifts = 0;
  let secondAttempts = 0;
  let movingPairs = 0;
  for (let i = 0; i < seedCount; i++) {
    const seed = `tower-${i}`;
    const { platforms } = ensureFloors(createTower(hashString(seed), p), floorCount);
    const backbone = platforms.filter((platform) => platform.backbone);
    assert.equal(backbone.length, floorCount + 1);
    for (let n = 1; n <= floorCount; n++) {
      const from = backbone[n - 1];
      const to = backbone[n];
      const centerShift = Math.abs(to.x + to.width / 2 - from.x - from.width / 2);
      const amplitude = from.amplitude ?? to.amplitude ?? 0;
      if (centerShift + amplitude >= 120) longShifts++;
      if (amplitude) movingPairs++;
      const attempts = checkReachability(from, to, p, crossingTick);
      if (attempts === 2) secondAttempts++;
      if (attempts > worst.attempts) worst = { seed, floor: n, attempts };
      if (!Number.isFinite(attempts)) {
        assert.fail(`Seed ${seed}, floor ${n}, ${from.type} to ${to.type} is unreachable`);
      }
    }
  }
  assert.ok(longShifts >= 100_000, `Only ${longShifts} pairs can shift at least one floor height horizontally`);
  t.diagnostic(`Worst pair: ${worst.seed}, floor ${worst.floor}, ${worst.attempts} bounce(s). `
    + `${secondAttempts} second bounces. ${movingPairs * phaseSamples} moving phase checks. ${longShifts} shifts ≥ 120 units.`);
});

test('moving rail peak speed stays within 60% of player speed across 400,000 floors', (t) => {
  for (const params of [p, parseParams('?hiz=350')]) {
    let fastest = { speed: 0, seed: '', floor: 0 };
    for (let i = 0; i < seedCount; i++) {
      const seed = `speed-${i}`;
      const { platforms } = ensureFloors(createTower(hashString(seed), params), floorCount);
      for (const platform of platforms) {
        if (platform.type !== 'moving') continue;
        const speed = platform.amplitude * 2 * Math.PI / platform.period;
        if (speed > fastest.speed) fastest = { speed, seed, floor: platform.index };
        assert.ok(speed <= 0.6 * params.maxSpeed + 1e-10,
          `${seed} floor ${platform.index}: rail speed ${speed} exceeds ${0.6 * params.maxSpeed}`);
      }
    }
    t.diagnostic(`hiz=${params.maxSpeed}: fastest rail ${fastest.speed.toFixed(2)} u/s at ${fastest.seed} floor ${fastest.floor}; cap ${(0.6 * params.maxSpeed).toFixed(2)} u/s.`);
  }
});

test('the introduction schedule, risk clearance, widths and forbidden combinations hold for 400,000 floors', (t) => {
  let lateMoving = 0;
  let sameDirection = 0;
  let smallGaps = 0;
  let longGaps = 0;
  let lateSides = 0;
  let lateSprings = 0;
  for (let i = 0; i < seedCount; i++) {
    const { platforms, travel } = ensureFloors(createTower(hashString(`tower-${i}`), p), floorCount);
    let lastSpring = -Infinity;
    let lastDirection = 0;
    let previous = platforms[0];
    for (let j = 1; j < platforms.length; j++) {
      const backbone = platforms[j];
      const side = platforms[j + 1]?.backbone === false ? platforms[++j] : null;
      const { index, type, width, y, milestone } = backbone;
      const normalWidth = backboneWidth(index, p);
      assert.ok(backbone.backbone);
      assert.ok(['solid', 'moving', 'spring'].includes(type));
      assert.equal(index, previous.index + 1);
      assert.equal(y, -index * p.floorGap);
      const range = platformRange(backbone);
      assert.ok(range.left >= -1e-10 && range.right <= p.rules.width + 1e-10);
      if (index % 50 === 0) {
        assert.ok(milestone && type === 'solid' && backbone.x === 0 && width === p.rules.width);
        assert.equal(side, null);
      } else {
        assert.equal(width, normalWidth * (type === 'moving' ? 0.85 : 1));
      }
      if (-y >= 720 && !milestone && !previous.milestone) {
        const prior = platformRange(previous);
        const nearest = Math.max(range.left - prior.right, prior.left - range.right);
        const farthest = nearest + 2 * ((previous.amplitude ?? 0) + (backbone.amplitude ?? 0));
        assert.ok(nearest >= p.rules.playerWidth - 1e-9, `floor ${index} rail gap ${nearest}`);
        assert.ok(farthest <= travel * p.rules.jumpTravelFraction + 1e-9);
        const direction = Math.sign(backbone.x - previous.x);
        if (direction === lastDirection) sameDirection++;
        lastDirection = direction;
        if (nearest < 45) smallGaps++;
        if (nearest > 80) longGaps++;
      } else {
        lastDirection = 0;
      }
      if (index < p.rules.movingFirst) assert.equal(type, 'solid');
      if (index === p.rules.movingFirst) {
        assert.equal(type, 'moving');
        assert.ok(backbone.amplitude > 0 && backbone.amplitude <= p.rules.railAmplitude[0] + 60 * ((-y - 1920) / 22080));
        assert.equal(side, null);
      }
      if (type === 'moving') {
        if (-y < 12000) assert.notEqual(previous.type, 'moving');
        const difficulty = Math.min((-y - 1920) / 22080, 1);
        const amplitude = backbone.amplitude;
        assert.ok(amplitude > 0 && amplitude <= 50 + 60 * difficulty);
        const period = Math.max(2.8 - 0.6 * difficulty, 2 * Math.PI * amplitude / (0.6 * p.maxSpeed));
        assert.ok(Math.abs(backbone.period - period) < 1e-12);
        if (-y >= 24000) lateMoving++;
      }
      if (index === p.rules.springFirst) assert.equal(type, 'spring');
      if (type === 'spring') {
        assert.ok(-y >= 2400 && (index - lastSpring) * p.floorGap >= 1200);
        assert.notEqual((index + 1) % 50, 0);
        assert.notEqual(previous.amplitude, 110);
        lastSpring = index;
        if (-y >= 24000) lateSprings++;
      }
      if (index === p.rules.crumblingFirst) assert.ok(side?.type === 'crumbling' && side.coin);
      if (index === p.rules.vanishingFirst) assert.ok(side?.type === 'vanishing' && type === 'solid');
      if (side) {
        assert.equal(side.index, index);
        assert.equal(side.y, y);
        assert.ok(side.x >= 0 && side.x + side.width <= p.rules.width + 1e-10);
        assert.ok(range.left - side.x - side.width >= 40 - 1e-10 || side.x - range.right >= 40 - 1e-10);
        assert.ok(['crumbling', 'vanishing'].includes(side.type) && side.coin);
        if (side.type === 'crumbling') assert.ok(-y >= 3600);
        if (side.type === 'vanishing') assert.ok(-y >= 6120);
        assert.equal(side.pickup, undefined);
        if (-y >= 24000) lateSides++;
      }
      previous = backbone;
    }
    assert.equal(previous.index, floorCount);
  }
  const count = seedCount * (1 + floorCount - floorAtHeight(24000, p.floorGap));
  assert.ok(sameDirection > seedCount && smallGaps > seedCount && longGaps > seedCount);
  assert.ok(Math.abs(lateMoving / count - 0.30) < 0.015);
  assert.ok(Math.abs(lateSides / count - 0.12) < 0.01);
  assert.ok(Math.abs(lateSprings / count - 0.04) < 0.01);
  t.diagnostic(`Shares above 24,000 units: moving ${(100 * lateMoving / count).toFixed(1)}%, `
    + `side ${(100 * lateSides / count).toFixed(1)}%, spring ${(100 * lateSprings / count).toFixed(1)}%.`);
});

test('the next-platform hint follows the first guaranteed appearance of each type', () => {
  for (const gap of [60, 120, 150, 200])
  {
    let rules;
    let floor;
    let previous;

    rules = parseParams(`?kat=${gap}`).rules;
    previous = 0;
    for (const [type, height] of [['moving', 1920], ['spring', 2400], ['crumbling', 3600], ['vanishing', 6120]])
    {
      floor = Math.ceil(height / gap);
      if (floor % 50 === 0)
        floor++;
      assert.deepEqual(nextIntroduction(previous, rules), { type, floor });
      previous = floor;
    }
    assert.equal(nextIntroduction(previous, rules), null);
  }
});

test('wide URL tuning keeps the introductory rail and risk platforms inside the tower', () => {
  const params = parseParams('?genis0=540&genis1=540');
  const { platforms } = ensureFloors(createTower(hashString('wide'), params), 51);
  const moving = platforms.find((platform) => platform.index === params.rules.movingFirst);
  assert.equal(moving.width, 540 * 0.85);
  assert.equal(moving.amplitude, (540 - moving.width) / 2);
  assert.deepEqual(platformRange(moving), { left: 0, right: 540 });
  for (const index of [params.rules.crumblingFirst, params.rules.vanishingFirst]) {
    const [backbone, side] = platforms.filter((platform) => platform.index === index);
    assert.equal(backbone.width, 444);
    assert.equal(side.width, 56);
    assert.ok(side.x === 0 || side.x + side.width === 540);
  }
});

test('normal width stays full through floor 24 and then never increases', () =>
{
  let params;
  let floor;
  let width;
  let previous_width;

  params = parseParams();
  assert.equal(params.floorGap, 150);
  for ([floor, width] of [[20, 240], [24, 240], [160, 140], [280, 100], [440, 90], [800, 90]])
    assert.equal(backboneWidth(floor, params), width);
  assert.ok(backboneWidth(25, params) < 240);
  previous_width = backboneWidth(0, params);
  for (floor = 1; floor <= 800; floor++)
  {
    width = backboneWidth(floor, params);
    assert.ok(width <= previous_width, `width increased at floor ${floor}`);
    previous_width = width;
  }
});

test('normal width follows the same world heights with a different floor gap', () =>
{
  let params;
  let height;
  let width;

  params = parseParams('?kat=120');
  for ([height, width] of [[120, 240], [3600, 240], [24000, 140], [33000, 120],
    [42000, 100], [54000, 95], [66000, 90], [120000, 90]])
    assert.equal(backboneWidth(height / params.floorGap, params), width);
});
