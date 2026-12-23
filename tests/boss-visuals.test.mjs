import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createFight, stepFight } from '../src/boss/fight.js';
import { DEFAULTS } from '../src/params.js';
import { ROCK_FRAMES } from '../src/rock-frames.js';
import { RIGS } from '../src/boss/rig.js';
import { createHazardEffects, drawProjectiles } from '../src/render/boss/hazards.js';
import { createBolt, sampleBolt } from '../src/render/boss/lightning.js';
import { drawWarning } from '../src/render/boss/warnings.js';

function canvas()
{
    function gradient()
    {
        this.gradients++;
        return ({ addColorStop() {} });
    }

    return ({
        gradients: 0, images: [], rotations: [],
        createLinearGradient: gradient,
        createRadialGradient: gradient,
        save() {},
        restore() {},
        beginPath() {},
        closePath() {},
        arc() {},
        clip() {},
        ellipse() {},
        fill() {},
        fillRect() {},
        lineTo() {},
        moveTo() {},
        quadraticCurveTo() {},
        rect() {},
        scale() {},
        stroke() {},
        strokeRect() {},
        translate() {},
        rotate(angle)
        {
            this.rotations.push(angle);
        },
        drawImage(image, x, y)
        {
            this.images.push([image, x, y]);
        },
    });
}

function prepare(id, kind, seed = 'art')
{
    let game;

    game = createFight(seed, DEFAULTS, 960, id);
    game.nextKind = kind;
    game.nextAttack = 1;
    return (stepFight(game));
}

function advance(game, tick)
{
    while (game.tick < tick)
        game = stepFight(game);
    return (game);
}

test('rock atlas contains the three stones, aligned crack masks and debris', async () =>
{
    let png;
    let frame;
    let i;
    let stone;
    let cracks;

    png = await readFile(new URL('../assets/boss/rocks.png', import.meta.url));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.ok(ROCK_FRAMES.debris);
    for (frame of Object.values(ROCK_FRAMES))
    {
        assert.ok(frame.x >= 0 && frame.y >= 0 && frame.w > 0 && frame.h > 0);
        assert.ok(frame.x + frame.w <= png.readUInt32BE(16));
        assert.ok(frame.y + frame.h <= png.readUInt32BE(20));
    }
    for (i = 1; i <= 3; i++)
    {
        stone = ROCK_FRAMES['stone' + i];
        cracks = ROCK_FRAMES['cracks' + i];
        assert.equal(stone.w, cracks.w);
        assert.equal(stone.h, cracks.h);
    }
});

test('the same lightning seed repeats two to four forks inside the warned column', () =>
{
    let a;
    let b;
    let i;
    let j;

    a = createBolt();
    b = createBolt();
    for (i = 0; i < 120; i++)
    {
        sampleBolt(a, i);
        sampleBolt(b, i);
        assert.deepEqual(a, b);
        assert.ok(a.count >= 2 && a.count <= 4);
        for (j = 0; j < a.main.length; j++)
            assert.ok(Math.abs(a.main[j]) < 27);
        for (j = 0; j < a.forks.length; j++)
            assert.ok(Math.abs(a.forks[j]) < 27);
    }
});

test('bolts refresh after 60 ms without changing the fight and stay fixed with reduced motion', () =>
{
    let game;
    let ctx;
    let fx;
    let before;
    let main;

    ctx = canvas();
    fx = createHazardEffects(ctx);
    game = prepare('thunderanvil', 'lightning');
    game = advance(game, game.attack.launch);
    before = structuredClone(game);
    drawProjectiles(ctx, 'atlas', game, {}, true, fx);
    assert.deepEqual(game, before);
    main = fx.bolts[0].main.slice();
    assert.notDeepEqual(fx.bolts[1].main, main);
    game = advance(game, game.tick + 7);
    drawProjectiles(ctx, 'atlas', game, {}, true, fx);
    assert.deepEqual(fx.bolts[0].main, main);
    game = stepFight(game);
    drawProjectiles(ctx, 'atlas', game, {}, true, fx);
    assert.notDeepEqual(fx.bolts[0].main, main);
    drawProjectiles(ctx, 'atlas', game, {}, false, fx);
    assert.deepEqual(fx.bolts[0].main, main);
});

test('both phases use rig knuckles and only motion adds afterimages', () =>
{
    let game;
    let ctx;
    let fx;
    let part;
    let frame;
    let phase;
    let image;
    let count;

    ctx = canvas();
    fx = createHazardEffects(ctx, 'arm', 'stones');
    part = RIGS.meander.parts[1];
    game = prepare('meander', 'fist');
    game = advance(game, game.attack.launch + 33);
    for (phase of [1, 2])
    {
        game.boss.phase = phase;
        frame = phase === 1 ? part.file : part.rage;
        ctx.images.length = 0;
        drawProjectiles(ctx, 'atlas', game, {}, false, fx);
        assert.deepEqual(ctx.images, [['arm', frame.x, frame.y]]);
        ctx.images.length = 0;
        drawProjectiles(ctx, 'atlas', game, {}, true, fx);
        count = 0;
        for (image of ctx.images)
        {
            if (image[0] === 'arm')
                count++;
        }
        assert.equal(count, 3);
    }
});

test('rock contact between paints shatters once and the remaining columns break at the bottom', () =>
{
    let game;
    let ctx;
    let fx;
    let i;
    let tick;
    let before;

    game = prepare('meander', 'rock');
    game.player.x = game.threats[1].x;
    game = advance(game, game.attack.launch + 134);
    tick = game.player.hitTick;
    assert.ok(tick > game.attack.launch && tick < game.tick);
    ctx = canvas();
    fx = createHazardEffects(ctx, 'arm', 'stones');
    before = structuredClone(game);
    drawProjectiles(ctx, 'atlas', game, {}, true, fx);
    assert.deepEqual(game, before);
    assert.equal(fx.impacts[1].tick, tick);
    assert.equal(fx.impacts[0].tick, -Infinity);
    assert.equal(ctx.images[0][1], ROCK_FRAMES.debris.x);
    game = advance(game, game.attack.launch + 184);
    drawProjectiles(ctx, 'atlas', game, {}, true, fx);
    for (i = 0; i < game.threats.length; i++)
        assert.equal(fx.impacts[i].tick, i === 1 ? tick : game.tick);
    ctx.images.length = 0;
    drawProjectiles(ctx, 'atlas', game, {}, false, fx);
    assert.equal(ctx.images.length, 0);
});

test('warning gradients and debris slots are reused across heights and fights', () =>
{
    let ctx;
    let fx;
    let chips;
    let gradients;
    let game;
    let i;
    let j;

    ctx = canvas();
    fx = createHazardEffects(ctx, 'arm', 'stones');
    chips = fx.debris.slice();
    assert.equal(chips.length, 16);
    assert.equal(fx.impacts.length, 4);
    for (i = 0; i < 30; i++)
    {
        game = createFight('pool' + i, DEFAULTS, 960 + 15 * i);
        game.nextKind = 'fist';
        game.nextAttack = 1;
        game = stepFight(game);
        drawProjectiles(ctx, 'atlas', game, { fist: 'badge' }, true, fx);
        gradients ??= ctx.gradients;
        game = advance(game, game.attack.launch + 40);
        drawProjectiles(ctx, 'atlas', game, {}, true, fx);
        assert.equal(ctx.gradients, gradients);
        assert.equal(fx.debris.length, chips.length);
        for (j = 0; j < chips.length; j++)
            assert.equal(fx.debris[j], chips[j]);
    }
});

test('boss warnings submit the white flash rectangle only at positive alpha', () =>
{
    let ctx;
    let game;
    let flashes;

    ctx = canvas();
    flashes = [];
    ctx.fillRect = function fillRect()
    {
        if (this.fillStyle === '#fff')
            flashes.push(this.globalAlpha);
    };
    game = prepare('meander', 'fist');
    drawWarning(ctx, game, {}, false);
    assert.deepEqual(flashes, []);
    game = advance(game, game.attack.launch - 8);
    drawWarning(ctx, game, {}, true);
    assert.equal(flashes.length, 1);
    assert.ok(flashes[0] > 0);
});
