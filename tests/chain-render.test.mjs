import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dragonPose, dragonSpritePlacement } from '../src/dragon.js';
import { dragonSkin } from '../src/dragon-skins.js';
import { parseParams } from '../src/params.js';
import { drawChainHud } from '../src/render/chain-hud.js';
import { createChainTrail } from '../src/render/chain-trail.js';
import { WAKE_FRAMES } from '../src/wake-frames.js';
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

function trail(species, stage = 3)
{
    let ctx;
    let p;
    let game;
    let skin;
    let draw;
    let pose;
    let placement;

    ctx = canvas();
    p = parseParams('?duvar=0&soy=' + species + '&evre=' + stage);
    game = launch('ribbon', p);
    game.chain.links = 6;
    game.player.vx = 450;
    game.player.vy = -1500;
    skin = dragonSkin(p);
    pose = dragonPose(game, p, 0.5);
    placement = dragonSpritePlacement(skin.frames[pose.frame], skin, p.rules.playerWidth);
    draw = createChainTrail(ctx, 'wakes');

    function paint(time, x, y, camera = 0)
    {
        ctx.images.length = 0;
        ctx.positions.length = 0;
        ctx.angles.length = 0;
        ctx.fills = 0;
        draw(game, x, y, camera, time, pose, placement);
    }

    return ({ ctx, game, pose, paint });
}

function cell(image)
{
    return (image[1] + ',' + image[2]);
}

test('every species leaves its own painted wisps that lie along the flight and burn out in order', () =>
{
    let species;
    let ctx;
    let game;
    let paint;
    let gradients;
    let flight;
    let own;
    let seen;
    let i;
    let image;
    let angle;
    let before;

    for (species of ['zeryn', 'orhun', 'sema', 'bora'])
    {
        ({ ctx, game, paint } = trail(species));
        gradients = ctx.gradients;
        flight = Math.atan2(game.player.vy, game.player.vx);
        own = [];
        for (i = 0; i < 6; i++)
            own.push(WAKE_FRAMES[species + '_' + i].x + ',' + WAKE_FRAMES[species + '_' + i].y);
        seen = new Set();
        for (i = 0; i <= 120; i++)
        {
            paint(i / 120, 95 + i * 3, 600 - i * 12);
            if (i === 0)
                assert.ok(ctx.positions[1][0] < 95 - 10);
            else
                assert.ok(ctx.fills > 0);
            assert.ok(ctx.images.length <= 40);
            assert.equal(ctx.angles.length, ctx.images.length);
            for (angle of ctx.angles)
                assert.ok(Math.abs(angle - flight) < 0.6, species + ' wisp stands ' + angle + ' off the flight ' + flight);
            for (image of ctx.images)
                seen.add(cell(image));
            if (i === 1)
                assert.deepEqual([...seen], [own[0]]);
        }
        assert.deepEqual([...seen].sort(), own.sort());
        before = structuredClone(ctx.images);
        paint(1, 455, -840);
        assert.deepEqual(ctx.images, before);
        assert.equal(ctx.gradients, gradients);
    }
});

test('the wake grows with the dragon, from sparse small puffs to the full Legend wake', () =>
{
    let species;
    let stage;
    let ctx;
    let paint;
    let area;
    let last;
    let widest;
    let i;
    let image;

    for (species of ['zeryn', 'orhun', 'sema', 'bora'])
    {
        last = 0;
        widest = 0;
        for (stage = 0; stage <= 3; stage++)
        {
            ({ ctx, paint } = trail(species, stage));
            area = 0;
            for (i = 0; i <= 120; i++)
            {
                paint(i / 120, 95 + i * 3, 600 - i * 10);
                for (image of ctx.images)
                {
                    area += image[7] * image[8];
                    if (stage === 0)
                        widest = Math.max(widest, image[7]);
                }
            }
            assert.ok(area > last * 1.5, species + ' stage ' + stage + ' covers ' + area + ' after ' + last);
            last = area;
        }
        assert.ok(widest < 40, species + ' hatchling wisp is ' + widest + ' px wide');
    }
});

test('wrap and teleport break the ribbon without joining distant samples', () =>
{
    let ctx;
    let paint;

    ({ ctx, paint } = trail('zeryn'));
    paint(0, 528, 100);
    paint(0.02, 538, 90);
    assert.ok(ctx.fills > 0);
    paint(0.04, 4, 80);
    assert.equal(ctx.fills, 0);
    paint(0.06, 10, 70);
    assert.ok(ctx.fills > 0);
    paint(0.08, 12, 610);
    assert.equal(ctx.fills, 0);
});

function fly(wake, from, to)
{
    let i;

    for (i = from; i < to; i++)
        wake.paint(i / 120, 60 + i * 2, 850 - i * 3);
}

function wakeLengths(wake, tick, dead)
{
    let lengths;
    let spot;
    let reach;
    let x;
    let y;
    let i;

    lengths = [];
    x = 60 + tick * 2;
    y = 850 - tick * 3;
    for (i = 0; i < 120; i++)
    {
        if (dead)
        {
            wake.game.deadTicks = i;
            wake.paint(tick / 120, x, y);
        }
        else
        {
            x = 60 + (tick + i) * 2;
            y = 850 - (tick + i) * 3;
            wake.paint((tick + i) / 120, x, y);
        }
        reach = 0;
        for (spot of wake.ctx.positions.slice(1))
            reach = Math.max(reach, Math.hypot(spot[0] - x, spot[1] - y));
        lengths.push(reach);
    }
    return (lengths);
}

test('a broken chain burns its wake out from the far tip to the tail instead of cutting it off', () =>
{
    let species;
    let stage;
    let wake;
    let lengths;
    let parts;
    let i;

    for (species of ['zeryn', 'orhun', 'sema', 'bora'])
    {
        for (stage of [0, 3])
        {
            wake = trail(species, stage);
            fly(wake, 0, 90);
            assert.ok(wake.ctx.images.length > 0);
            wake.game.chain.links = 0;
            lengths = wakeLengths(wake, 90, false);
            parts = [];
            for (i = 0; i < 4; i++)
                parts.push(Math.max(...lengths.slice(i * 23, i * 23 + 23)));
            for (i = 1; i < 4; i++)
                assert.ok(parts[i] < parts[i - 1], species + ' ' + stage + ' wake lengths ' + parts);
            assert.equal(Math.max(...lengths.slice(92)), 0);
            assert.equal(wake.ctx.fills, 0);
        }
    }
});

test('a new chain relights a dying wake without reviving burnt wisps', () =>
{
    let wake;
    let before;

    wake = trail('zeryn');
    fly(wake, 0, 90);
    wake.game.chain.links = 0;
    fly(wake, 90, 130);
    before = wake.ctx.images.length;
    assert.ok(before > 0);
    wake.game.chain.links = 1;
    fly(wake, 130, 131);
    assert.ok(wake.ctx.images.length <= before + 2);
    fly(wake, 131, 220);
    assert.ok(wake.ctx.images.length > before);
    assert.equal(wake.ctx.fills, 4);
});

test('falling into the Kor with a live chain lets the wake burn out while the run clock stands still', () =>
{
    let wake;
    let lengths;

    wake = trail('zeryn');
    fly(wake, 0, 90);
    wake.game.chain.links = 0;
    wake.game.state = 'dead';
    lengths = wakeLengths(wake, 90, true);
    assert.ok(lengths[0] > 0);
    assert.ok(lengths[60] < lengths[0]);
    assert.equal(lengths.at(-1), 0);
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

test('turning keeps the ribbon and every wisp already in the air', () =>
{
    let wake;
    let i;
    let before;

    wake = trail('sema');
    for (i = 0; i < 18; i++)
        wake.paint(1 + i / 60, 200 + i * 5, 500 - i * 9);
    before = wake.ctx.images.length;
    assert.equal(wake.ctx.fills, 4);
    wake.pose.facing = -1;
    wake.game.facing = -1;
    wake.game.player.vx = -450;
    wake.paint(1 + 18 / 60, 283, 338);
    assert.equal(wake.ctx.fills, 4, 'the ribbon vanished');
    assert.ok(wake.ctx.images.length >= before - 2);
});

test('off-screen rotated wake pieces are skipped without changing the sampled wake', () =>
{
    let ctx;
    let game;
    let paint;
    let images;
    let angles;
    let positions;
    let visible;
    let edges;
    let cutoff;
    let i;

    ({ ctx, game, paint } = trail('zeryn'));
    paint(0, 100, 500);
    paint(0.03, 104, 480);
    images = structuredClone(ctx.images);
    angles = ctx.angles.slice();
    positions = structuredClone(ctx.positions);
    assert.ok(images.length > 1);

    paint(0.03, 104, 480 - 460, 460);
    assert.deepEqual(ctx.images, images);
    assert.deepEqual(ctx.angles, angles);
    assert.deepEqual(ctx.positions.slice(1), positions.slice(1));

    visible = [];
    edges = [];
    for (i = 0; i < images.length; i++)
        edges.push(positions[i + 1][1] + (Math.abs(Math.sin(angles[i])) * images[i][7]
            + Math.abs(Math.cos(angles[i])) * images[i][8]) / 2);
    cutoff = (Math.min(...edges) + Math.max(...edges)) / 2;
    for (i = 0; i < images.length; i++)
    {
        if (edges[i] > cutoff)
            visible.push(images[i]);
    }
    assert.ok(visible.length > 0 && visible.length < images.length);
    paint(0.03, 104, 480 - cutoff, cutoff);
    assert.deepEqual(ctx.images, visible);

    paint(0.03, 104, 480 - 800, 800);
    assert.deepEqual(ctx.images, []);
    paint(0.03, 104, 480, 0);
    assert.deepEqual(ctx.images, images);
    assert.deepEqual(ctx.angles, angles);
    assert.deepEqual(ctx.positions, positions);
});
