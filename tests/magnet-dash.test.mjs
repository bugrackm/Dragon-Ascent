import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launch } from './launch.mjs';
import { stepGame } from '../src/game.js';
import { createInventory } from '../src/inventory.js';
import { parseParams } from '../src/params.js';
import { advance } from '../src/sim.js';

const p = parseParams();
const dt = p.rules.step;

function scene(params = p)
{
    let game;

    game = launch('magnet-dash', params);
    return ({
        ...game, player: { ...game.player, x: 270, y: -120, vy: 0 },
        tower: { ...game.tower, platforms: [], enemies: [] },
    });
}

function place(game, x, y, extras)
{
    let platform;

    platform = { type: 'solid', x, y, width: 40, index: 1, ...extras };
    return ({ ...game, tower: { ...game.tower, platforms: [...game.tower.platforms, platform] } });
}

function step(game, input = {})
{
    return (stepGame(game, input, dt));
}

function close(actual, expected)
{
    assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
}

test('magnet activates on touch, restarts its timer and leaves a full slot alone', () =>
{
    let game;
    let pickup;
    let coin;
    let ends;

    game = { ...scene(), inventory: createInventory(p.rules.itemSlots, 'dash') };
    pickup = { kind: 'magnet', offset: 20, y: -140, size: p.rules.boostSize };
    coin = { offset: 20, y: -140, size: p.rules.coinSize };
    game = place(game, 320, -100, { coin });
    game = step(place(game, 250, -100, { pickup }));
    ends = game.tick + Math.ceil(p.magnetTime / dt);
    assert.equal(game.effects.magnetUntil, ends);
    assert.equal(game.inventory.slots[0], 'dash');
    assert.equal(game.tower.platforms[1].pickup, undefined);
    assert.equal(game.tower.platforms[0].coin, undefined);
    assert.equal(game.flyingCoins.length, 1);
    assert.deepEqual(game.events, [{ type: 'magnet' }]);
    game = step(place(game, 250, -100, { pickup }));
    assert.equal(game.effects.magnetUntil, ends + 1);
    assert.equal(game.inventory.slots[0], 'dash');
    assert.deepEqual(game.events, [{ type: 'magnet' }]);
});

test('in-range coins launch, then arrive on schedule even after magnet expiry', () =>
{
    let params;
    let game;
    let inside;
    let outside;
    let start_tick;
    let ticks;
    let i;

    params = { ...p, gravity: 0 };
    game = { ...scene(), params };
    start_tick = game.tick;
    game.effects = { magnetUntil: start_tick + 2 };
    inside = { offset: 20, y: -140, size: p.rules.coinSize };
    outside = { offset: 20, y: -430, size: p.rules.coinSize };
    game = place(game, 350, -100, { coin: inside });
    game = place(game, 250, -400, { coin: outside });
    ticks = Math.ceil((100 - (p.rules.coinSize + p.rules.playerWidth) / 2) / (p.rules.magnetSpeed * dt));

    game = step(game);
    assert.equal(game.tower.platforms[0].coin, undefined);
    assert.equal(game.tower.platforms[1].coin, outside);
    assert.equal(game.flyingCoins.length, 1);
    close(game.flyingCoins[0].x, 370 - p.rules.magnetSpeed * dt);
    for (i = 1; i < ticks; i++)
    {
        assert.equal(game.coins, 0);
        game = step(game);
    }
    assert.equal(game.tick - start_tick, ticks);
    assert.ok(game.tick > game.effects.magnetUntil);
    assert.equal(game.coins, 1);
    assert.equal(game.coinStreak, 1);
    assert.equal(game.flyingCoins.length, 0);
    assert.equal(game.tower.platforms[1].coin, outside);
    assert.deepEqual(game.events, [{ type: 'coin', streak: 1 }]);
});

test('magnet launches across a wrap seam and follows the shortest path', () =>
{
    let params;
    let game;
    let coin;

    params = { ...p, walls: false, gravity: 0 };
    game = { ...scene({ ...p, walls: false }), params };
    game.player = { ...game.player, x: 32 };
    game.effects = { magnetUntil: 20 };
    coin = { offset: 20, y: -140, size: p.rules.coinSize };
    game = place(game, 519, -100, { coin });
    game = step(game);
    assert.equal(game.tower.platforms[0].coin, undefined);
    close(game.flyingCoins[0].x, 539 + p.rules.magnetSpeed * dt - p.rules.width);
    game = step(game);
    assert.equal(game.coins, 1);
    assert.deepEqual(game.events, [{ type: 'coin', streak: 1 }]);
});

test('dash uses held direction, crosses enemies and resumes gravity at full speed', () =>
{
    let game;
    let ticks;
    let i;
    let bumped;

    game = { ...scene(), inventory: createInventory(p.rules.itemSlots, 'dash'), facing: -1 };
    game.player = { ...game.player, x: 250, vx: -150, vy: -500, boostLeft: 0.1 };
    game.tower.enemies = [{ kind: 'bobber', floor: 1, x: 350, y: -140, phase: 0 }];
    ticks = Math.ceil(p.rules.dashTime / dt);

    for (i = 1; i <= ticks; i++)
    {
        if (i === 1)
        {
            game = step(game, { right: true, use: true });
            assert.deepEqual(game.events, [{ type: 'dash' }]);
        }
        else
        {
            game = step(game, { left: true });
            assert.deepEqual(game.events, []);
        }
        assert.equal(game.inventory.slots[0], null);
        assert.equal(game.player.y, -120);
        assert.equal(game.player.vy, 0);
        assert.equal(game.immuneUntil, 0);
        close(game.player.x, 250 + i * p.dashSpeed * dt);
        if (i < ticks)
            assert.equal(game.player.vx, p.dashSpeed);
    }
    assert.equal(game.dash, null);
    assert.equal(game.player.vx, p.maxSpeed);
    assert.equal(game.tower.enemies.length, 1);
    bumped = step({
        ...game, tower: { ...game.tower, enemies: [{ ...game.tower.enemies[0], x: game.player.x }] },
    }, { right: true });
    assert.deepEqual(bumped.events, [{ type: 'enemy_bump', kind: 'bobber' }]);
    game = step(game, { right: true });
    close(game.player.vy, p.gravity * dt);
    assert.equal(game.player.vx, p.maxSpeed);
    game = step(place(game, 480, -119.5, {}), { right: true });
    assert.equal(game.takeoff.speed, p.jumpMax);
    assert.equal(game.player.vy, -p.jumpMax);
});

test('dash uses stationary facing and ends on a wall with a clamped bounce', () =>
{
    let game;

    game = { ...scene(), inventory: createInventory(p.rules.itemSlots, 'dash'), facing: -1 };
    game.player = { ...game.player, x: p.rules.playerWidth / 2 + 2 };
    game = step(game, { use: true });
    assert.equal(game.dash, null);
    assert.equal(game.player.x, p.rules.playerWidth / 2);
    assert.equal(game.player.vx, p.maxSpeed);
    assert.equal(game.player.vy, 0);
    assert.equal(game.player.wallSide, -1);
    assert.equal(game.player.wallLock, p.wallLock);
    assert.deepEqual(game.events, [{ type: 'dash' }, { type: 'wall_kick', speed: 1 }]);
    game = step(game, { left: true });
    assert.equal(game.player.vx, p.maxSpeed);
    close(game.player.vy, p.gravity * dt);
});

test('dash wraps and one press leaves a second collected dash in the slot', () =>
{
    let game;
    let result;
    let params;
    let pickup;

    params = { ...p, walls: false };
    game = { ...scene(params), inventory: createInventory(p.rules.itemSlots, 'dash') };
    game.player = { ...game.player, x: p.rules.width - 3 };
    pickup = { kind: 'dash', offset: 20, y: -140, size: p.rules.boostSize };
    game = place(game, 0, -100, { pickup });
    result = advance(game, 4 * dt, { use: true, right: true });
    assert.equal(result.game.inventory.slots[0], 'dash');
    assert.equal(result.game.dash.direction, 1);
    assert.equal(result.game.player.vx, p.dashSpeed);
    close(result.game.player.x, 4 * p.dashSpeed * dt - 3);
    assert.deepEqual(result.events, [{ type: 'dash' }, { type: 'pickup', kind: 'dash' }]);
});

test('a sideways swipe dashes that way over the held side and leaves other items alone', () =>
{
    let game;
    let other;

    game = { ...scene(), inventory: createInventory(p.rules.itemSlots, 'dash'), facing: 1 };
    game = step(game, { right: true, swipe: -1 });
    assert.deepEqual(game.events, [{ type: 'dash' }]);
    assert.equal(game.inventory.slots[0], null);
    assert.equal(game.dash.direction, -1);
    close(game.player.x, 270 - p.dashSpeed * dt);
    other = step({ ...scene(), inventory: createInventory(p.rules.itemSlots, 'wings') }, { swipe: 1 });
    assert.equal(other.inventory.slots[0], 'wings');
    assert.equal(other.dash, null);
    close(other.player.vy, p.gravity * dt);
});

test('one swipe in a long frame dashes once and keeps a second collected dash', () =>
{
    let game;
    let result;
    let params;
    let pickup;

    params = { ...p, walls: false };
    game = { ...scene(params), inventory: createInventory(p.rules.itemSlots, 'dash') };
    game.player = { ...game.player, x: p.rules.width - 3 };
    pickup = { kind: 'dash', offset: 20, y: -140, size: p.rules.boostSize };
    game = place(game, 0, -100, { pickup });
    result = advance(game, 4 * dt, { swipe: 1 });
    assert.equal(result.game.inventory.slots[0], 'dash');
    assert.equal(result.game.dash.direction, 1);
    assert.deepEqual(result.events, [{ type: 'dash' }, { type: 'pickup', kind: 'dash' }]);
});
