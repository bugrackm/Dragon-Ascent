import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launch } from './launch.mjs';
import { createGame, stepGame } from '../src/game.js';
import { createInventory } from '../src/inventory.js';
import { parseParams } from '../src/params.js';
import { hashString } from '../src/rng.js';
import { enemyPosition } from '../src/world/enemies.js';
import { advance } from '../src/sim.js';
import { platformX } from '../src/world/platforms.js';
import { createTower, ensureFloors, updateTower } from '../src/world/tower.js';

const p = parseParams();
const dt = p.rules.step;
const y = -40 * p.floorGap;
const step = (game, input = {}) => stepGame(game, input, dt);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);

function scene({ params = p, held = null, player, pickup, offset = 270, enemies = [], ...overrides } = {}) {
  const game = launch('obstacles', params);
  const platform = { type: 'solid', x: 0, y, width: 540, index: 40, backbone: true };
  const item = { kind: pickup, offset, y: y - 30, size: 28 };
  const tower = ensureFloors(game.tower, 60);
  return {
    ...game, inventory: createInventory(params.rules.itemSlots, held), ...overrides,
    cameraY: y - 400, takeoff: { floor: 40, speed: p.jumpBase },
    player: { ...game.player, x: 270, y: y - 20, vx: 0, vy: 0, ...player },
    tower: { ...tower, platforms: pickup ? [{ ...platform, pickup: item }] : [], enemies },
  };
}

function flyer(x, centerY) {
  return { kind: 'flyer', floor: 40, y: centerY, phase: (x - 22) / (2 * (540 - 44)), speed: 0 };
}

test('pickups require overlap; boost applies immediately and usable items fill the slot', () => {
  for (const kind of ['boost', 'wings', 'fire']) {
    const missed = step(scene({ pickup: kind, offset: 100 }));
    assert.equal(missed.tower.platforms[0].pickup.kind, kind);
    assert.deepEqual(missed.events, []);

    const collected = step(scene({ pickup: kind }));
    assert.equal(collected.tower.platforms[0].pickup, undefined);
    if (kind === 'boost') {
      assert.deepEqual(collected.events, [{ type: 'boost' }]);
      assert.equal(collected.player.vy, -p.boost[0]);
      assert.equal(collected.player.boostLeft, p.boost[1]);
      assert.equal(collected.inventory.slots[0], null);
    } else {
      assert.deepEqual(collected.events, [{ type: 'pickup', kind }]);
      assert.equal(collected.inventory.slots[0], kind);
      assert.equal(collected.fireUntil, 0);
      assert.equal(collected.flap, null);
    }
    assert.deepEqual(step(collected).events, []);
  }
});

test('a pickup follows the current selection and fills the other slot when needed', () =>
{
  let game;
  let collected;

  game = scene({ pickup: 'dash' });
  collected = step(game, { slot: 1 });
  assert.deepEqual(collected.inventory, { slots: [null, 'dash'], selected: 1 });
  game = scene({ pickup: 'fire', inventory: collected.inventory });
  collected = step(game);
  assert.deepEqual(collected.inventory, { slots: ['fire', 'dash'], selected: 1 });
  assert.deepEqual(collected.events, [{ type: 'pickup', kind: 'fire' }]);
  assert.equal(collected.coins, 0);
});

test('a full inventory keeps both items and converts the new pickup into coins', () =>
{
  let inventory;
  let collected;
  let boosted;

  inventory = { slots: ['wings', 'dash'], selected: 1 };
  collected = step(scene({ inventory, pickup: 'fire' }));
  assert.deepEqual(collected.inventory, inventory);
  assert.equal(collected.coins, p.rules.itemCoins);
  assert.deepEqual(collected.events, [{ type: 'item_full', kind: 'fire' }]);
  assert.equal(collected.tower.platforms[0].pickup, undefined);
  assert.equal(step(collected).coins, collected.coins);

  boosted = step(scene({ inventory, pickup: 'boost' }));
  assert.deepEqual(boosted.inventory, inventory);
  assert.equal(boosted.player.boostLeft, p.boost[1]);
  assert.deepEqual(boosted.events, [{ type: 'boost' }]);
});

test('wings apply before integration, preserve faster ascent and grant at least 0.6 seconds of immunity', () => {
  const game = scene({ held: 'wings', player: { vx: 165, vy: 150 }, enemies: [flyer(285, y - 40)] });
  const launched = step(game, { use: true });
  const vy = -p.wingLaunch + p.gravity * dt;
  close(launched.player.vy, vy);
  close(launched.player.y, game.player.y + vy * dt);
  assert.equal(launched.player.vx, step({ ...game, tower: { ...game.tower, enemies: [] } }).player.vx);
  assert.equal(launched.inventory.slots[0], null);
  assert.equal(launched.immuneUntil, launched.tick + Math.ceil(p.rules.wingImmunity / dt));
  assert.deepEqual(launched.flap, { tick: launched.tick });
  assert.deepEqual(launched.events, [{ type: 'wings' }]);

  const rising = scene({ held: 'wings', immuneUntil: 200, player: { vy: -2400 } });
  const faster = step(rising, { use: true });
  assert.deepEqual(faster.player, step(rising).player);
  assert.equal(faster.immuneUntil, 200);

  const boosting = scene({ held: 'wings', player: { boostLeft: 0.1 } });
  assert.equal(step(boosting, { use: true }).player.boostLeft, step(boosting).player.boostLeft);
});

test('use has no effect with an empty slot or outside an active run', () => {
  const empty = scene();
  assert.deepEqual(step(empty, { use: true }), step(empty));
  for (const kind of ['wings', 'fire', 'dash']) {
    const params = parseParams(`?esya=${kind}`);
    const ready = createGame('start-item', params);
    assert.deepEqual(ready.inventory, { slots: [kind, null], selected: 0 });
    assert.equal(step(ready, { use: true }), ready);
    const started = step(ready, { use: true, start: true });
    assert.deepEqual(started.inventory, { slots: [kind, null], selected: 0 });
    const dead = { ...started, inventory: { slots: [null, 'dash'], selected: 1 },
      state: 'dead', deadTicks: Math.ceil(p.rules.retryDelay / dt) };
    assert.deepEqual(step(dead, { use: true }), step(dead));
    const retry = step(dead, { use: true, start: true });
    assert.equal(retry.state, 'running');
    assert.deepEqual(retry.inventory, { slots: [kind, null], selected: 0 });
  }
});

test('one use press cannot consume a second item collected in the same frame', () => {
  const initial = scene({ held: 'wings', pickup: 'fire' });
  const first = advance(initial, 4 * dt, { use: true });
  assert.equal(first.steps, 4);
  assert.deepEqual(first.events, [{ type: 'wings' }, { type: 'pickup', kind: 'fire' }]);
  assert.equal(first.game.inventory.slots[0], 'fire');
  const second = advance(first.game, dt, { use: true });
  assert.equal(second.game.inventory.slots[0], null);
  assert.deepEqual(second.events, [{ type: 'fire_burst', burned: 0 }, { type: 'fire_start' }]);
});

test('fire burst uses the current screen, position and enemy render margins', () => {
  const top = y - 400;
  const above = flyer(400, top - p.rules.bobberRadius - 1);
  const below = flyer(400, top + p.rules.minViewHeight + p.rules.bobberRadius + 1);
  const bobbingIntoView = { kind: 'bobber', floor: 40, x: 135, y: above.y, phase: 0.25 };
  const game = scene({ held: 'fire', enemies: [above, bobbingIntoView, flyer(70, y), flyer(500, y), below] });
  const heated = step(game, { use: true });
  assert.equal(heated.inventory.slots[0], null);
  assert.equal(heated.coins, 3 * p.rules.enemyCoins);
  assert.deepEqual(heated.tower.enemies, [above, below]);
  assert.deepEqual(heated.events, [
    { type: 'enemy_burned' }, { type: 'enemy_burned' }, { type: 'enemy_burned' },
    { type: 'fire_burst', burned: 3 }, { type: 'fire_start' },
  ]);
  assert.deepEqual(heated.burst, { tick: heated.tick, x: game.player.x, y: game.player.y - p.rules.playerHeight / 2 });
  assert.equal(step(heated).coins, heated.coins);
});

test('active fire burns on contact within the aura without knockback, including at a wrap seam', () => {
  const game = scene({ fireUntil: 10, player: { vx: 120 } });
  const enemies = [flyer(280, y - 40), flyer(218, y - 40), flyer(332, y - 40)];
  const heated = step({ ...game, tower: { ...game.tower, enemies } });
  assert.deepEqual(heated.player, step(game).player);
  assert.equal(heated.immuneUntil, 0);
  assert.deepEqual(heated.events, [{ type: 'enemy_burned' }, { type: 'enemy_burned' }]);
  assert.deepEqual(heated.tower.enemies, [enemies[2]]);
  assert.equal(heated.coins, 2 * p.rules.enemyCoins);
  const wrap = step(scene({ params: parseParams('?duvar=0'), player: { x: 520 },
    fireUntil: 10, enemies: [flyer(30, y - 40)] }));
  assert.equal(wrap.coins, p.rules.enemyCoins);
});

test('fire ends once after the configured duration', () => {
  const params = parseParams('?ates=1.005');
  const heated = step(scene({ params, held: 'fire' }), { use: true });
  assert.equal(heated.fireUntil - heated.tick, Math.ceil(params.fireTime / dt));
  const before = step(scene({ tick: heated.fireUntil - 2, fireUntil: heated.fireUntil }));
  assert.deepEqual(before.events, []);
  const expired = step(before);
  assert.deepEqual(expired.events, [{ type: 'fire_end' }]);
  assert.deepEqual(step(expired).events, []);
});

test('enemy contact pushes away and down, grants one second of immunity and never kills on contact', () => {
  const contact = flyer(285, y - 40);
  const bumped = step(scene({ enemies: [contact], player: { boostLeft: 0.1 } }));
  assert.deepEqual(bumped.events, [{ type: 'enemy_bump', kind: 'flyer' }]);
  assert.equal(bumped.player.vx, -380);
  assert.equal(bumped.player.vy, 500);
  assert.equal(bumped.player.boostLeft, 0);
  assert.equal((bumped.immuneUntil - bumped.tick) * dt, 1);
  assert.equal(bumped.state, 'running');
  assert.deepEqual(bumped.tower.enemies, [contact]);
  const otherSide = scene({ tick: bumped.immuneUntil - 2, immuneUntil: bumped.immuneUntil,
    enemies: [contact], player: { x: 300 } });
  assert.deepEqual(step(otherSide).events, []);
  const eligible = step({ ...otherSide, tick: bumped.immuneUntil - 1 });
  assert.equal(eligible.player.vx, 380);
  assert.deepEqual(eligible.events, [{ type: 'enemy_bump', kind: 'flyer' }]);
});

test('flyers patrol 44-unit-wide wall bounds and bobbers travel ±18 units in 1.8 seconds', () => {
  const fast = { ...flyer(22, y), speed: 220 };
  const crossing = (540 - 44) / fast.speed;
  assert.deepEqual(enemyPosition(fast, 0, p), { x: 22, y });
  close(enemyPosition(fast, 0.1, p).x, 44);
  close(enemyPosition(fast, crossing, p).x, 518);
  close(enemyPosition(fast, crossing + 0.1, p).x, 496);
  close(enemyPosition(fast, 2 * crossing, p).x, 22);
  const bobber = { kind: 'bobber', x: 90, y, phase: 0 };
  assert.deepEqual(enemyPosition(bobber, 0, p), { x: 90, y });
  close(enemyPosition(bobber, 0.45, p).y, y + 18);
  close(enemyPosition(bobber, 1.35, p).y, y - 18);
  close(enemyPosition(bobber, 1.8, p).y, y);
});

test('pickups honor seeded floor weights, backbone placement and all URL overrides', (t) => {
  const early = { boost: 0, magnet: 0, wings: 0, dash: 0, fire: 0 };
  const late = { ...early };
  const params = parseParams('?pickup=5');
  for (let i = 0; i < 300; i++) {
    const { platforms } = ensureFloors(createTower(hashString(`pickup-${i}`), params), 150);
    for (const platform of platforms) {
      if (!platform.pickup) continue;
      assert.ok(platform.backbone && !platform.milestone && ['moving', 'solid', 'spring'].includes(platform.type));
      assert.equal(platform.y - platform.pickup.y, 30);
      (-platform.y < params.rules.enemyFirstHeight ? early : late)[platform.pickup.kind]++;
    }
  }
  assert.equal(early.fire, 0);
  for (const [counts, weights] of [[early, [0.35, 0.15, 0.35, 0.15, 0]], [late, [0.35, 0.15, 0.20, 0.15, 0.15]]]) {
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    const shares = Object.values(counts).map((count) => count / total);
    assert.ok(shares.every((share, i) => Math.abs(share - weights[i]) < 0.025), JSON.stringify(counts));
    t.diagnostic(`Pickup shares (boost/magnet/wings/dash/fire): ${shares.map((share) => (100 * share).toFixed(1)).join('/')}%.`);
  }
  for (const kind of Object.keys(late)) {
    const forced = parseParams(`?pickup=1&pk=${kind}&dusman=0`);
    const tower = ensureFloors(createTower(hashString('forced'), forced), 110);
    assert.equal(tower.enemies.length, 0);
    assert.equal(tower.platforms[1].pickup.kind, kind);
    const items = tower.platforms.filter((platform) => platform.pickup);
    assert.equal(items.length, 108);
    assert.ok(items.every((platform) => platform.pickup.kind === kind && !platform.milestone));
  }
  assert.equal(parseParams('?pk=invalid').pickupKind, null);
  assert.equal(parseParams('?pk=glide').pickupKind, null);
});

test('400,000 generated floors honor the enemy ramp, spacing, and bobber path clearance', (t) => {
  const bands = [0, 0, 0];
  let bobbers = 0;
  let flyers = 0;
  for (let i = 0; i < 1000; i++) {
    const { platforms, enemies } = ensureFloors(createTower(hashString(`enemy-${i}`), p), 400);
    const backbone = platforms.filter((platform) => platform.backbone);
    let previous = -Infinity;
    for (const enemy of enemies) {
      const { floor } = enemy;
      assert.ok(floor * p.floorGap > 4800 && (floor - previous) * p.floorGap >= 360);
      const rest = floor % 50;
      assert.ok(rest > 2 && rest < 48);
      previous = floor;
      if (floor * p.floorGap < 12000)
        bands[0]++;
      else if (floor * p.floorGap < 24000)
        bands[1]++;
      else
        bands[2]++;
      assert.equal(enemy.y, -(floor - 0.5) * p.floorGap);
      if (enemy.kind === 'flyer') {
        flyers++;
        close(enemy.speed, 120 + 100 * Math.min(1, (floor * p.floorGap - 4800) / 25200));
        continue;
      }
      bobbers++;
      assert.ok(enemy.x >= 18 && enemy.x <= 522);
      const [a, b] = [backbone[floor - 1], backbone[floor]].sort((l, r) => l.x - r.x);
      for (let sample = 0; sample < 8; sample++) {
        const time = sample * 0.43;
        const from = platformX(a, time) + a.width;
        const to = platformX(b, time);
        // Check both endpoints' X range. Horizontal distance from this range
        // also bounds the distance from every point on the nearest-edge segment.
        assert.ok(enemy.x <= from - 60 || enemy.x >= to + 60);
      }
    }
  }
  const first = Math.ceil(4800 / p.floorGap);
  const mid_start = Math.ceil(12000 / p.floorGap);
  const late_start = Math.ceil(24000 / p.floorGap);
  const early = bands[0] / ((mid_start - first) * 1000);
  const mid = bands[1] / ((late_start - mid_start) * 1000);
  const late = bands[2] / ((401 - late_start) * 1000);
  assert.ok(early > 0.015 && early < mid && mid < late && late < 0.18);
  assert.ok(bobbers > 10_000 && flyers > 10_000);
  t.diagnostic(`${flyers} flyers, ${bobbers} bobbers. Spawn shares in the three height bands: ${[early, mid, late].map((x) => (100 * x).toFixed(1)).join('/')}%.`);
});

test('enemy generation is lazy, stable across chunks and independent of tower and pickup placement', () => {
  const seed = hashString('lazy-enemies');
  const initial = createTower(seed, p);
  const full = ensureFloors(initial, 400);
  assert.deepEqual(initial.enemies, []);
  assert.deepEqual(full, ensureFloors(ensureFloors(initial, 180), 400));
  const disabled = ensureFloors(createTower(seed, parseParams('?dusman=0')), 400);
  assert.ok(full.platforms.some((platform) => platform.pickup?.kind === 'fire'));
  const expected = full.platforms.map((platform) => platform.pickup?.kind === 'fire'
    ? { ...platform, pickup: { ...platform.pickup, kind: 'wings' } } : platform);
  assert.deepEqual(disabled.platforms, expected);
  assert.deepEqual(disabled.enemies, []);

  const camera = -350 * p.floorGap;
  const view = p.rules.minViewHeight;
  const bottom = camera + view + 2 * p.floorGap;
  const visible = updateTower(full, camera, view, p);
  assert.ok(visible.enemies.length > 0 && visible.enemies.length < full.enemies.length);
  assert.deepEqual(visible.enemies, full.enemies.filter((enemy) => enemy.y - 36 <= bottom));
  const jumped = updateTower(initial, camera, view, p);
  assert.deepEqual(jumped.enemies, visible.enemies.filter((enemy) => enemy.floor <= jumped.highest.index));
  const extended = ensureFloors(visible, 450);
  const uncropped = ensureFloors(full, 450);
  assert.deepEqual(extended.enemies.filter((enemy) => enemy.floor > 400),
    uncropped.enemies.filter((enemy) => enemy.floor > 400));
});
