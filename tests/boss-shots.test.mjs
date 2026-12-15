import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFight, resizeFight, stepFight } from '../src/boss/fight.js';
import { DEFAULTS as p } from '../src/params.js';
import { createShotPainter } from '../src/render/boss/shots.js';
import { createSparkGlow, FRONT_FRAMES } from '../src/render/fire.js';
import { advance } from '../src/sim.js';

function canvas()
{
    return ({
        gradients: 0, fills: 0, strokes: 0, flips: 0, frames: [], positions: [],
        save() {},
        restore() {},
        beginPath() {},
        arc() {},
        fill() {},
        createRadialGradient()
        {
            this.gradients++;
            return ({ addColorStop() {} });
        },
        fillRect()
        {
            this.fills++;
        },
        stroke()
        {
            this.strokes++;
        },
        scale(x, y)
        {
            if (y < 0)
                this.flips++;
        },
        translate(x, y)
        {
            this.positions.push([x, y]);
        },
        drawImage(atlas, x, y, w, h, left, top, width, height)
        {
            assert.equal(atlas, 'fire');
            assert.ok(width >= 26 && width <= 32);
            assert.ok(height >= 41 && height <= 52);
            this.frames.push([x, y]);
        },
    });
}

test('bolts loop at 18 fps by birth tick across resize and removal of an earlier shot', () =>
{
    let game;
    let ctx;
    let paint;
    let shot;
    let frame;
    let i;

    ctx = canvas();
    paint = createShotPainter(ctx, 'fire', createSparkGlow(ctx));
    game = createFight('stream', p);
    while (game.tick < 35)
        game = stepFight(game);
    game = resizeFight(game, 1170);
    assert.equal(game.shots.length, 2);
    shot = game.shots[0];
    assert.equal(shot.born, 27);
    game.shots.reverse();
    paint.drawShots(game, true);
    assert.notDeepEqual(ctx.frames[0], ctx.frames[1]);
    game.shots.shift();
    paint.drawShots(game, true);
    assert.deepEqual(ctx.frames[2], ctx.frames[1]);
    for (i = 0; i <= 40; i++)
    {
        game.tick = shot.born + i;
        paint.drawShots(game, true);
        frame = FRONT_FRAMES[Math.floor(i * 18 / 120) % 6];
        assert.deepEqual(ctx.frames.at(-1), [frame.x, frame.y]);
    }
    assert.equal(ctx.flips, ctx.frames.length);
});

test('muzzle follows facing for 0.08 seconds and reduced motion draws only a steady bolt', () =>
{
    let ctx;
    let paint;
    let game;
    let frame;
    let before;
    let i;

    ctx = canvas();
    paint = createShotPainter(ctx, 'fire', createSparkGlow(ctx));
    game = createFight('flash', p);
    frame = { w: 100, anchor_x: 40 };
    for (i = 0; i <= 10; i++)
    {
        game = stepFight(game, { left: true });
        paint.drawShots(game, true);
        before = ctx.fills;
        paint.drawMuzzle(game, frame, 0.5, game.player.facing);
        if (i < 10)
        {
            assert.equal(ctx.fills, before + 1);
            assert.equal(ctx.positions.at(-1)[0], -30);
        }
        else
            assert.equal(ctx.fills, before);
    }
    game = createFight('reduced', p);
    game.shots.push({ x: game.boss.x, y: game.boss.y });
    before = ctx.fills;
    for (i = 0; i < 20; i++)
    {
        game = stepFight(game);
        paint.drawShots(game, false);
        paint.drawMuzzle(game, frame, 0.5, 1);
        assert.deepEqual(ctx.frames.at(-1), [FRONT_FRAMES[0].x, FRONT_FRAMES[0].y]);
    }
    assert.equal(ctx.fills, before);
    assert.equal(ctx.strokes, 0);
});

test('each boss_hit leaves a ring and eight sparks at contact even between paints', () =>
{
    let ctx;
    let paint;
    let game;
    let result;
    let y;

    ctx = canvas();
    paint = createShotPainter(ctx, 'fire', createSparkGlow(ctx));
    game = createFight('impact', p);
    game.fired = 10;
    y = game.boss.y + 1020 * p.rules.step;
    game.shots.push({ x: 245, y }, { x: 288, y });
    result = advance(game, 0.1, {});
    assert.equal(result.events.length, 2);
    assert.equal(result.events[0].type, 'boss_hit');
    assert.equal(result.events[1].type, 'boss_hit');
    assert.equal(game.boss.impacts.length, 0);
    game = result.game;
    assert.equal(game.events.length, 0);
    paint.drawShots(game, true);
    assert.deepEqual(ctx.positions[0], [245, game.boss.y]);
    assert.deepEqual(ctx.positions[10], [288, game.boss.y]);
    assert.equal(ctx.fills, 2 * (1 + 8));
    assert.ok(ctx.strokes >= 2);
    game.tick = 37;
    paint.drawShots(game, true);
    assert.equal(ctx.fills, 18);
});

test('long fights reuse the spark pool and gradients, and the last burst fades on victory', () =>
{
    let game;
    let ctx;
    let paint;
    let sparks;
    let gradients;
    let i;
    let before;

    game = createFight('pool', p);
    ctx = canvas();
    paint = createShotPainter(ctx, 'fire', createSparkGlow(ctx));
    sparks = paint.sparks.slice();
    gradients = ctx.gradients;
    assert.equal(sparks.length, 8);
    while (game.state === 'running')
    {
        game.shots = [{ x: game.boss.x, y: game.boss.y }];
        game = stepFight(game);
        paint.drawShots(game, true);
        assert.ok(game.boss.impacts.length <= 4);
    }
    assert.equal(game.state, 'victory');
    assert.equal(paint.sparks.length, sparks.length);
    for (i = 0; i < sparks.length; i++)
        assert.equal(paint.sparks[i], sparks[i]);
    assert.equal(ctx.gradients, gradients);
    before = ctx.strokes;
    paint.drawShots(game, true, 0.3);
    assert.equal(ctx.strokes, before);
});
