import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stepGame } from '../src/game.js';
import { DEFAULTS as p } from '../src/params.js';
import { createImpact, drawImpact, nudgeWorld, platformDip, stepImpact } from '../src/render/impact.js';
import { drawPlatform } from '../src/render/platforms.js';
import { SLABS } from '../src/world-frames.js';
import { launch } from './launch.mjs';

function recorder()
{
    let ctx;

    ctx = {
        calls: [], depth: 0, gradients: 0,
        createRadialGradient()
        {
            this.gradients++;
            return ({ addColorStop() {} });
        },
        save()
        {
            this.depth++;
        },
        restore()
        {
            assert.ok(this.depth > 0);
            this.depth--;
        },
    };
    for (const name of ['translate', 'scale', 'rotate', 'beginPath', 'moveTo', 'lineTo', 'closePath',
        'ellipse', 'fill', 'stroke', 'fillRect', 'drawImage'])
    {
        ctx[name] = function (...args)
        {
            this.calls.push([name, ...args]);
        };
    }
    return (ctx);
}

function countCalls(calls, name)
{
    let call;
    let count;

    count = 0;
    for (call of calls)
    {
        if (call[0] === name)
            count++;
    }
    return (count);
}

function landing(drop = 0.2, stage = 2)
{
    let game;
    let slab;

    game = launch('stone', { ...p, dragonStage: stage });
    slab = game.tower.platforms[1];
    game.tick = 120;
    game.player.x = slab.x + slab.width / 2;
    game.player.y = slab.y;
    game.takeoff = { tick: game.tick, floor: slab.index, speed: p.jumpBase };
    game.deathHistory.peaks = [{ tick: 84, y: slab.y - drop * p.floorGap }, { tick: 120, y: slab.y }];
    return (game);
}

function wall(game, speed = 1, side = 1)
{
    game.player.vx = -side * speed * p.maxSpeed * p.wallBounce;
    game.kick = { tick: game.tick, side, y: game.player.y };
}

function paint(ctx, impact, game, time, reduced = false)
{
    ctx.calls = [];
    stepImpact(impact, game, time, reduced);
    ctx.save();
    nudgeWorld(ctx, impact, game);
    drawImpact(ctx, impact, game, game.cameraY);
    ctx.restore();
    assert.equal(ctx.depth, 0);
    return (ctx.calls);
}

test('dip singles out the landed slab, overshoots once and leaves collision data intact', () =>
{
    let game;
    let impact;
    let original;
    let slab;
    let other;
    let drop;
    let maximum;
    let minimum;
    let depth;
    let i;

    for (drop of [0.2, 2])
    {
        game = landing(drop);
        slab = game.tower.platforms[1];
        other = { ...slab, backbone: false, x: slab.x + slab.width + 40, width: 60 };
        game.tower.platforms.push(other);
        original = structuredClone(game);
        impact = createImpact(recorder(), 0);
        maximum = 0;
        minimum = 0;
        for (i = 0; i <= 260; i++)
        {
            stepImpact(impact, game, 1 + i / 1000, false);
            depth = platformDip(impact, slab);
            if (!i || i === 260)
                assert.equal(depth, 0);
            if (minimum < 0)
                assert.ok(depth <= 0);
            maximum = Math.max(maximum, depth);
            minimum = Math.min(minimum, depth);
            assert.equal(platformDip(impact, other), 0);
        }
        assert.ok(Math.abs(maximum - (drop === 2 ? 7 : 5)) < 0.01);
        assert.ok(minimum < 0 && minimum > -2);
        assert.deepEqual(game, original);
    }
});

test('landing chips scale with stage and fall height and use the slab material', () =>
{
    let impact;
    let game;
    let stage;
    let size;

    size = 0;
    for (stage = 0; stage <= 3; stage++)
    {
        impact = createImpact(recorder(), 0);
        game = landing(3, stage);
        game.params.zoneOffset = 2;
        wall(game);
        stepImpact(impact, game, 1.05, false);
        assert.equal(impact.landing.count, [4, 6, 7, 8][stage]);
        assert.equal(impact.wall.count, [5, 7, 9, 11][stage]);
        assert.equal(impact.landing.light, SLABS.sunset.light);
        assert.ok(impact.landing.chips[0].size > size);
        size = impact.landing.chips[0].size;
    }
    game = landing();
    impact = createImpact(recorder(), 0);
    stepImpact(impact, game, 1.05, false);
    assert.equal(impact.landing.count, 4);
    assert.equal(impact.dy, 0);
    assert.ok(impact.landing.chips[0].vx * impact.landing.chips[1].vx < 0);
});

test('wall speed drives wedge, inward chips and bounded camera recovery', () =>
{
    let game;
    let ctx;
    let impact;
    let side;
    let i;
    let calls;

    ctx = recorder();
    for (side of [-1, 1])
    {
        game = landing();
        game.takeoff = null;
        impact = createImpact(ctx, 0);
        wall(game, 0.1, side);
        paint(ctx, impact, game, 1);
        assert.equal(impact.wall.count, 5);
        assert.equal(impact.dx, 0);
        game.tick += 120;
        wall(game, 1, side);
        for (i = 0; i <= 130; i++)
        {
            calls = paint(ctx, impact, game, 2 + i / 1000);
            assert.equal(impact.wall.count, 9);
            assert.ok(impact.wall.chips[0].vx * side < 0);
            assert.ok(Math.abs(impact.dx) <= 2.5);
            if (!i)
                assert.equal(Math.abs(impact.dx), 2.5);
            if (i === 130)
                assert.equal(impact.dx, 0);
            assert.equal(countCalls(calls, 'stroke'), i < 120 ? 10 : 9);
        }
        game.kick = null;
        assert.ok(paint(ctx, impact, game, 2.3).length);
        assert.deepEqual(paint(ctx, impact, game, 2.39), []);
    }
});

test('big jumps by height or speed widen the ring and settle exactly', () =>
{
    let ctx;
    let game;
    let impact;
    let first;
    let later;
    let speed;

    ctx = recorder();
    for (speed of [p.jumpBase, p.jumpMax])
    {
        game = landing();
        game.takeoff.speed = speed;
        if (speed === p.jumpBase)
            game.pop = { tick: game.tick, gained: 3 };
        impact = createImpact(ctx, 0);
        first = paint(ctx, impact, game, 1);
        assert.equal(impact.dy, 3);
        assert.equal(countCalls(first, 'stroke'), impact.landing.count + 2);
        assert.equal(countCalls(first, 'moveTo'), impact.landing.count * 2);
        later = paint(ctx, impact, game, 1.1);
        assert.ok(impact.dy > 0 && impact.dy < 3);
        assert.ok(later.find(call => call[0] === 'ellipse')[3] > first.find(call => call[0] === 'ellipse')[3]);
        paint(ctx, impact, game, 1.13);
        assert.equal(impact.dy, 0);
        assert.ok(!paint(ctx, impact, game, 1.23).some(call => call[0] === 'ellipse'));
        assert.deepEqual(paint(ctx, impact, game, 1.36), []);
    }
});

test('at the very edge of a platform the ring stays on the stone', () =>
{
    let ctx;
    let game;
    let impact;
    let slab;
    let side;
    let ring;

    ctx = recorder();
    for (side of [0, 1])
    {
        game = landing();
        slab = game.tower.platforms[1];
        game.player.x = slab.x + side * slab.width;
        game.pop = { tick: game.tick, gained: 3 };
        impact = createImpact(ctx, 0);
        ring = paint(ctx, impact, game, 1.19).find(call => call[0] === 'ellipse');
        assert.ok(ring[1] - ring[3] >= slab.x - 1e-9 && ring[1] + ring[3] <= slab.x + slab.width + 1e-9);
    }
});

test('skipped frames, pause and resize replay by seed and tick with balanced saves', () =>
{
    let ctx;
    let impact;
    let game;
    let calls;

    ctx = recorder();
    game = landing(2);
    wall(game);
    impact = createImpact(ctx, 0);
    paint(ctx, impact, game, 1);
    game.tick += 6;
    game.player.x += game.player.vx * 6 * p.rules.step;
    calls = paint(ctx, impact, game, 1.05);
    assert.deepEqual(paint(ctx, impact, game, 1.05), calls);
    assert.deepEqual(paint(ctx, createImpact(ctx, 0), game, 1.05), calls);
    game.viewHeight += 100;
    game.cameraY -= 100;
    assert.notDeepEqual(paint(ctx, impact, game, 1.05), calls);
    assert.deepEqual(paint(ctx, impact, game, 1.05), paint(ctx, createImpact(ctx, 0), game, 1.05));
});

test('reduced motion keeps only a small puff, ground and boss stay untouched', () =>
{
    let ctx;
    let impact;
    let game;
    let calls;

    ctx = recorder();
    impact = createImpact(ctx, 0);
    game = landing(3);
    game.takeoff.speed = p.jumpMax;
    wall(game);
    paint(ctx, impact, game, 1);
    calls = paint(ctx, impact, game, 1.04, true);
    assert.ok(calls.some(call => call[0] === 'fillRect'));
    assert.ok(!calls.some(call => call[0] === 'stroke' || call[0] === 'ellipse'));
    assert.equal(platformDip(impact, game.tower.platforms[1]), 0);
    assert.equal(impact.dx, 0);
    assert.equal(impact.dy, 0);
    game.mode = 'boss';
    assert.deepEqual(paint(ctx, impact, game, 1.05), []);
    game = launch('ground', p);
    game.takeoff.speed = p.jumpMax;
    assert.deepEqual(paint(ctx, impact, game, game.tick * p.rules.step), []);
});

test('fixed pools survive repeated hits and clear on retry and seed change', () =>
{
    let ctx;
    let impact;
    let game;
    let slots;
    let burst;
    let i;
    let j;

    ctx = recorder();
    impact = createImpact(ctx, 0);
    game = landing(3, 3);
    for (burst of [impact.wall, impact.landing])
    {
        slots = burst.chips.slice();
        for (i = 0; i < 100; i++)
        {
            game.tick++;
            game.takeoff.tick = game.tick;
            wall(game);
            stepImpact(impact, game, game.tick * p.rules.step, false);
        }
        assert.equal(burst.chips.length, slots.length);
        for (j = 0; j < slots.length; j++)
            assert.equal(burst.chips[j], slots[j]);
    }
    assert.equal(ctx.gradients, 1);
    game = launch(game.seed, p);
    assert.deepEqual(paint(ctx, impact, game, p.rules.step), []);
    game = landing(2);
    wall(game);
    paint(ctx, impact, game, 1);
    game.seed = 'new';
    game.takeoff = null;
    game.kick = null;
    assert.deepEqual(paint(ctx, impact, game, 1.04), []);
});

test('simulated hops and long drops retain their strength after skipped ticks', () =>
{
    let game;
    let impact;
    let slab;
    let hard;
    let i;

    for (hard of [false, true])
    {
        game = launch('fall', { ...p, dragonStage: 2 });
        slab = game.tower.platforms[1];
        game.tower.platforms = [slab];
        game.player.x = slab.x + slab.width / 2;
        if (hard)
        {
            game.player.y = slab.y - 2.5 * p.floorGap;
            game.player.vy = 0;
        }
        for (i = 0; i < 120 && !game.takeoff.floor; i++)
            game = stepGame(game, {}, p.rules.step);
        assert.equal(game.takeoff.floor, 1);
        for (i = 0; i < 6; i++)
            game = stepGame(game, {}, p.rules.step);
        impact = createImpact(recorder(), 0);
        stepImpact(impact, game, game.tick * p.rules.step, false);
        assert.equal(impact.landing.depth, hard ? 7 : 5);
        assert.equal(impact.landing.count, hard ? 7 : 4);
        assert.equal(impact.landing.x, game.player.x);
    }
});

test('overlapping impacts cover the viewport and stay within 24 shapes', () =>
{
    let game;
    let ctx;
    let impact;
    let calls;
    let side;
    let width;
    let height;
    let shapes;

    width = p.rules.width;
    ctx = recorder();
    for (side of [-1, 1])
    {
        game = landing(3, 3);
        game.takeoff.speed = p.jumpMax;
        wall(game, 1, side);
        impact = createImpact(ctx, 0);
        for (height of [960, 1450])
        {
            game.viewHeight = height;
            calls = paint(ctx, impact, game, 1.03);
            assert.equal(calls[0][0], 'translate');
            assert.equal(calls[1][0], 'scale');
            assert.ok(calls[0][1] <= 0 && calls[0][2] <= 0);
            assert.ok(calls[0][1] + calls[1][1] * width >= width - 1e-9);
            assert.ok(calls[0][2] + calls[1][2] * height >= height - 1e-9);
            assert.ok(Math.abs(calls[0][1]) <= 2.5);
            assert.ok(calls[0][1] + calls[1][1] * width <= width + 2.5);
            assert.ok(calls[0][2] + calls[1][2] * height <= height + 3);
            shapes = countCalls(calls, 'fillRect') + countCalls(calls, 'closePath') / 2 + 1;
            assert.ok(shapes <= 24);
        }
    }
});

test('spring coils, slab and pickup dip together', t =>
{
    let ctx;
    let game;
    let slab;
    let dip;
    let positions;
    let baseline;
    let call;
    let i;

    ctx = recorder();
    globalThis.document = { createElement: () => ({ getContext: () => recorder() }) };
    t.after(() =>
    {
        delete globalThis.document;
    });
    game = landing();
    slab = game.tower.platforms[1];
    slab.type = 'spring';
    slab.coin = null;
    slab.pickup = { kind: 'boost', offset: 22, y: slab.y - 30 };
    for (dip of [0, 5])
    {
        ctx.calls = [];
        drawPlatform(ctx, {}, {}, {}, slab, game.cameraY, 1.06, p, dip);
        positions = [];
        for (call of ctx.calls)
        {
            if (call[0] === 'drawImage' && positions.length < 3)
                positions.push(call.at(-3));
            if (call[0] === 'translate')
                positions.push(call[2]);
        }
        assert.equal(positions.length, 4);
        if (!dip)
            baseline = positions;
        for (i = 0; i < positions.length; i++)
            assert.ok(Math.abs(positions[i] - baseline[i] - dip) < 1e-9);
    }
});
