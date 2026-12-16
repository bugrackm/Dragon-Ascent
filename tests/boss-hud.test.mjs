import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createFight, resizeFight, stepFight } from '../src/boss/fight.js';
import { HEART_FRAMES } from '../src/heart-frames.js';
import { DEFAULTS } from '../src/params.js';
import { drawProjectiles } from '../src/render/boss/hazards.js';
import { createHeartPainter } from '../src/render/boss/hearts.js';
import { warningPhase } from '../src/render/boss/warnings.js';

function canvas()
{
    return ({
        lanes: [], sweeps: [], images: [], rotations: [], fills: 0,
        save() {},
        restore() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        arc() {},
        ellipse() {},
        clip() {},
        stroke() {},
        strokeRect() {},
        translate() {},
        scale() {},
        rotate(angle)
        {
            this.rotations.push(angle);
        },
        createLinearGradient()
        {
            return ({ addColorStop() {} });
        },
        fill()
        {
            this.fills++;
        },
        rect(x, y, length, width)
        {
            this.lanes.push([length, width]);
        },
        fillRect(x, y, w, h)
        {
            if (this.fillStyle === '#ffffdf')
                this.sweeps.push(x + w / 2);
        },
        drawImage(image, ...args)
        {
            this.images.push([image, ...args]);
        },
    });
}

function prepare(id, kind, height = 960)
{
    let game;

    game = createFight('hud', DEFAULTS, height, id);
    game.nextKind = kind;
    game.nextAttack = 1;
    if (kind === 'spiral')
    {
        game.boss.phase = 2;
        game.nextKind = 'wind';
    }
    return (stepFight(game));
}

test('every warning spans its original lane and ends at the strike alongside live hazards', () =>
{
    let id;
    let kind;
    let ticks;
    let length;
    let width;
    let game;
    let ctx;
    let count;
    let i;
    let j;
    let badges;
    let before;

    for ([id, kind, ticks, length, width] of [
        ['meander', 'fist', 96, 444, 320],
        ['meander', 'rock', 72, 960 - 0.12 * 960, 42],
        ['meander', 'ember', 72, 125, 5],
        ['sailwing', 'wind', 72, 540, 0.484 * 960],
        ['sailwing', 'chain', 84, 444, 34],
        ['sailwing', 'spiral', 72, 540, 0.484 * 960],
        ['thunderanvil', 'lightning', 96, 960, 54],
        ['thunderanvil', 'gear', 78, 165, 6],
        ['thunderanvil', 'bolt', 60, 1152, 6],
    ])
    {
        game = prepare(id, kind);
        count = Math.max(1, game.threats.length);
        badges = { wind: 'wind', [kind]: kind };
        for (i = 0; i <= ticks; i++)
        {
            ctx = canvas();
            before = structuredClone(game);
            drawProjectiles(ctx, 'atlas', game, badges, true);
            assert.deepEqual(game, before);
            assert.equal(ctx.lanes.length, count, kind);
            assert.equal(ctx.sweeps.length, count);
            for (j = 0; j < count; j++)
            {
                assert.deepEqual(ctx.lanes[j], [length, width], kind);
                assert.ok(Math.abs(ctx.sweeps[j] - length * i / ticks) < 1e-8, kind);
            }
            if (i < ticks)
                assert.equal(ctx.images.at(-1)[0], kind);
            else
            {
                assert.equal(game.events[0].type, 'boss_attack');
                if (kind !== 'wind' && kind !== 'chain')
                    assert.equal(ctx.images[0][0], 'atlas');
            }
            game = stepFight(game);
        }
        ctx = canvas();
        drawProjectiles(ctx, 'atlas', game, badges, true);
        assert.equal(ctx.lanes.length, 0);
    }
});

test('the spring warning tracks all three live aim angles after resizing', () =>
{
    let game;
    let ctx;
    let i;

    game = resizeFight(prepare('thunderanvil', 'bolt'), 1470);
    game = stepFight(game, { left: true });
    ctx = canvas();
    drawProjectiles(ctx, 'atlas', game, { bolt: 'bolt' }, false);
    for (i = 0; i < 3; i++)
    {
        assert.equal(ctx.rotations[i], Math.PI / 2 - game.threats[i].angle);
        assert.equal(ctx.lanes[i][0], 1470 * 1.2);
    }
});

test('only the final 150 ms flash and reduced motion keeps a steady warning with a live countdown', () =>
{
    let game;
    let phase;
    let quiet;
    let start;
    let left;

    game = prepare('meander', 'rock');
    start = warningPhase(game, false);
    while (game.tick <= game.attack.launch)
    {
        left = game.attack.launch - game.tick;
        phase = warningPhase(game, true);
        quiet = warningPhase(game, false);
        assert.equal(phase.flash > 0, left < 18 && left > 0);
        assert.equal(quiet.flash, 0);
        assert.equal(quiet.glow, start.glow);
        assert.equal(quiet.offset, 0);
        assert.equal(quiet.progress, phase.progress);
        game = stepFight(game);
    }
});

test('painted hearts stay centred on the three HUD slots at every health level', () =>
{
    let game;
    let ctx;
    let hp;
    let frame;
    let draw;
    let i;

    game = createFight('hud', DEFAULTS, 1170);
    for (hp = 0; hp <= 3; hp++)
    {
        ctx = canvas();
        game.player.hearts = hp;
        createHeartPainter(ctx, 'hearts').drawHearts(game, false);
        assert.equal(ctx.images.length, 3);
        for (i = 0; i < 3; i++)
        {
            frame = i < hp ? HEART_FRAMES.full : HEART_FRAMES.empty;
            draw = ctx.images[i];
            assert.deepEqual(draw.slice(0, 5), ['hearts', frame.x, frame.y, frame.w, frame.h]);
            assert.equal(draw[5] + draw[7] / 2, 43 + 44 * i);
            assert.equal(draw[6] + draw[8] / 2, 1170 - 53);
        }
    }
});

function hit(hp)
{
    let game;

    game = createFight('hit', DEFAULTS, 960, 'thunderanvil');
    game.player.hearts = hp;
    game.attack = { kind: 'lightning', columns: [game.player.x], start: -95, launch: 1, duration: 30 };
    return (stepFight(game));
}

test('a hit cracks the correct heart for 36 ticks and reuses six shards across fights', () =>
{
    let ctx;
    let painter;
    let game;
    let shards;
    let i;
    let j;

    ctx = canvas();
    painter = createHeartPainter(ctx, 'hearts');
    shards = painter.shards.slice();
    assert.equal(shards.length, 6);
    for (i = 0; i < 50; i++)
    {
        game = hit(3);
        ctx.images.length = 0;
        ctx.fills = 0;
        painter.drawHearts(game, true);
        assert.equal(ctx.images[2][1], HEART_FRAMES.breaking.x);
        assert.equal(ctx.rotations.length, 6);
        ctx.rotations.length = 0;
        game = resizeFight(game, 1210);
        for (j = 0; j < 35; j++)
            game = stepFight(game);
        painter.drawHearts(game, false);
        assert.equal(ctx.images.at(-1)[1], HEART_FRAMES.breaking.x);
        painter.drawHearts(stepFight(game), true);
        assert.equal(ctx.images.at(-1)[1], HEART_FRAMES.empty.x);
        assert.equal(ctx.rotations.length, 0);
        assert.equal(painter.shards.length, shards.length);
        for (j = 0; j < shards.length; j++)
            assert.equal(painter.shards[j], shards[j]);
    }
});

test('last heart pulses only with motion and the final break completes on a frozen defeat tick', () =>
{
    let game;
    let ctx;
    let painter;

    ctx = canvas();
    painter = createHeartPainter(ctx, 'hearts');
    game = hit(2);
    game.tick = 52;
    painter.drawHearts(game, true);
    assert.ok(ctx.images[0][8] > 42);
    painter.drawHearts(game, false);
    assert.equal(ctx.images[3][8], 40);
    game = hit(1);
    assert.equal(game.state, 'defeat');
    painter.drawHearts(game, true, 0.29);
    assert.equal(ctx.images[6][1], HEART_FRAMES.breaking.x);
    painter.drawHearts(game, true, 0.01);
    assert.equal(ctx.images[9][1], HEART_FRAMES.empty.x);
});

test('all three painted frames fit inside the heart atlas', async () =>
{
    let png;
    let frame;

    png = await readFile(new URL('../assets/hud/hearts.png', import.meta.url));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual(Object.keys(HEART_FRAMES), ['full', 'empty', 'breaking']);
    for (frame of Object.values(HEART_FRAMES))
    {
        assert.ok(frame.x >= 0 && frame.y >= 0 && frame.w > 0 && frame.h > 0);
        assert.ok(frame.x + frame.w <= png.readUInt32BE(16));
        assert.ok(frame.y + frame.h <= png.readUInt32BE(20));
    }
});
