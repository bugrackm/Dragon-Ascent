import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BREATH_FRAMES } from '../src/breath-frames.js';
import { dragonPose, dragonSpritePlacement } from '../src/dragon.js';
import { dragonSkin } from '../src/dragon-skins.js';
import { parseParams } from '../src/params.js';
import { drawChainHud } from '../src/render/chain-hud.js';
import { createChainTrail } from '../src/render/chain-trail.js';
import { launch } from './launch.mjs';

function canvas()
{
    let ctx;
    let gradient;

    gradient = { addColorStop() {} };
    ctx = {
        images: [], labels: [], fills: 0, curves: 0, gradients: 0, positions: [], angles: [],
        save() {},
        restore() {},
        translate(x, y)
        {
            ctx.positions.push([x, y]);
        },
        scale() {},
        rotate(angle)
        {
            ctx.angles.push(angle);
        },
        transform() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo(x, y, end_x, end_y)
        {
            assert.ok(Number.isFinite(x + y + end_x + end_y));
            ctx.curves++;
        },
        fill()
        {
            ctx.fills++;
        },
        fillRect() {},
        drawImage(...args)
        {
            ctx.images.push(args);
        },
        createLinearGradient()
        {
            ctx.gradients++;
            return (gradient);
        },
        createRadialGradient()
        {
            ctx.gradients++;
            return (gradient);
        },
        strokeText() {},
        fillText(label)
        {
            ctx.labels.push(label);
        },
    };
    return (ctx);
}

function trail(species)
{
    let ctx;
    let p;
    let game;
    let skin;
    let draw;
    let pose;
    let placement;

    ctx = canvas();
    p = parseParams('?duvar=0&soy=' + species);
    game = launch('ribbon', p);
    game.chain.links = 6;
    game.player.vx = 450;
    game.player.vy = -1500;
    skin = dragonSkin(p);
    pose = dragonPose(game, p, 0.5);
    placement = dragonSpritePlacement(skin.frames[pose.frame], skin, p.rules.playerWidth);
    draw = createChainTrail(ctx, { breath: 'breath', projectiles: 'projectiles', rocks: 'rocks', clouds: 'clouds', world: 'world' });

    function paint(time, x, y)
    {
        ctx.images.length = 0;
        ctx.positions.length = 0;
        ctx.angles.length = 0;
        ctx.fills = 0;
        draw(game, x, y, 0, time, pose, placement);
    }

    return ({ ctx, game, paint });
}

test('each species draws bounded, deterministic painted pieces from behind the dragon, never loose dots', () =>
{
    let species;
    let atlas;
    let ctx;
    let paint;
    let gradients;
    let i;
    let sources;
    let image;
    let before;

    for ([species, atlas] of [['zeryn', 'breath'], ['orhun', 'rocks'], ['sema', 'clouds'], ['bora', 'projectiles']])
    {
        ({ ctx, paint } = trail(species));
        gradients = ctx.gradients;
        sources = new Set();
        for (i = 0; i <= 120; i++)
        {
            paint(i / 120, 95 + i * 3, 600 - i * 12);
            if (i === 0)
                assert.ok(ctx.positions[1][0] < 95 - 10);
            else
                assert.ok(ctx.fills > 0);
            assert.ok(ctx.images.length <= 40);
            for (image of ctx.images)
                sources.add(image[0]);
        }
        assert.ok(ctx.curves > 0);
        assert.ok(sources.has(atlas));
        if (species === 'bora')
            assert.ok(sources.has('clouds'));
        assert.ok(!sources.has('world'));
        before = structuredClone(ctx.images);
        paint(1, 455, -840);
        assert.deepEqual(ctx.images, before);
        assert.equal(ctx.gradients, gradients);
    }
});

test('Zeryn leaves burning wisps that lie along the flight and cool from flame to smoke', () =>
{
    let ctx;
    let game;
    let paint;
    let flight;
    let i;
    let image;
    let angle;
    let stages;

    ({ ctx, game, paint } = trail('zeryn'));
    flight = Math.atan2(game.player.vy, game.player.vx);
    stages = new Set();
    for (i = 0; i <= 120; i++)
    {
        paint(i / 120, 95 + i * 3, 600 - i * 10);
        assert.equal(ctx.angles.length, ctx.images.length);
        for (angle of ctx.angles)
            assert.ok(Math.abs(angle - flight) < 0.6, 'a wisp stands ' + angle + ' off the flight ' + flight);
        for (image of ctx.images)
            stages.add(image[1] + ',' + image[2]);
        if (i === 1)
            assert.deepEqual([...stages], [BREATH_FRAMES.breath_0.x + ',' + BREATH_FRAMES.breath_0.y]);
    }
    assert.equal(stages.size, 6);
});

test('wrap, teleport and death break the ribbon without joining distant samples', () =>
{
    let ctx;
    let game;
    let paint;

    ({ ctx, game, paint } = trail('zeryn'));
    paint(0, 528, 100);
    paint(0.02, 538, 90);
    assert.ok(ctx.fills > 0);
    paint(0.04, 4, 80);
    assert.equal(ctx.fills, 0);
    paint(0.06, 10, 70);
    assert.ok(ctx.fills > 0);
    paint(0.08, 12, 610);
    assert.equal(ctx.fills, 0);
    game.state = 'dead';
    paint(0.1, 15, 620);
    assert.equal(ctx.fills, 0);
    assert.equal(ctx.images.length, 0);
    game.state = 'running';
    paint(0.12, 18, 630);
    assert.equal(ctx.fills, 0);
});

test('only chains of five or more show a banner and only records get a second line', () =>
{
    let ctx;
    let game;

    ctx = canvas();
    game = launch('chain-hud', parseParams());
    game.chainEndPop = { tick: game.tick, links: 4, record: true };
    drawChainHud(ctx, game, 0, 'tr');
    assert.deepEqual(ctx.labels, ['ZİNCİR', '×4']);
    ctx.labels.length = 0;
    game.tick += 48;
    drawChainHud(ctx, game, 0, 'en');
    assert.deepEqual(ctx.labels, []);
    game.chainEndPop.links = 5;
    drawChainHud(ctx, game, 0, 'en');
    assert.deepEqual(ctx.labels, ['Elder Chain ×5', 'New record!']);
    ctx.labels.length = 0;
    game.chainEndPop.record = false;
    drawChainHud(ctx, game, 0, 'tr');
    assert.deepEqual(ctx.labels, ['Ata Zinciri ×5']);
    assert.deepEqual(ctx.images, []);
});
