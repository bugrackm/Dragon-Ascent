import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParams } from '../src/params.js';
import { BACKDROP_LAYERS } from '../src/render/backdrop-layout.js';
import { createArenaSky, createSky } from '../src/render/sky.js';
import { drawMist } from '../src/render/atmosphere.js';
import { skyTextures } from '../src/render/sky-textures.js';
import { farGeometry, zoneId, zonePalette } from '../src/theme.js';

function backdrop(zone)
{
    let images;
    let spec;

    images = {};
    for (spec of BACKDROP_LAYERS[zoneId(zone)])
        images[spec[0]] = { name: spec[0] };
    return ({ images });
}

function recorder(t)
{
    let motion;
    let cache;
    let allocations;
    let ctx;
    let calls;
    let stack;
    let name;
    let gradients;
    let ellipses;

    function method(key)
    {
        return (function record(...args)
        {
            calls.push([key, this.globalAlpha, ...args]);
        });
    }

    function gradient()
    {
        allocations++;
        return ({ addColorStop() {} });
    }

    function canvas()
    {
        let tile;

        allocations++;
        tile = {
            getContext(type, options)
            {
                return ({
                    canvas: tile, createLinearGradient: gradient, createRadialGradient: gradient,
                    translate() {}, scale() {}, drawImage() {},
                    setTransform(...args)
                    {
                        this.transform = args;
                    },
                    fillRect(...args)
                    {
                        if (options?.alpha === false)
                            gradients.push([tile.width, tile.height, ...args]);
                        if (tile.width === 320 && tile.height === 96)
                            ellipses.push([tile, ...this.transform]);
                    },
                    rotate() {}, save() {}, restore() {},
                    beginPath() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {},
                });
            },
        };
        return (tile);
    }

    motion = { matches: false };
    globalThis.Path2D = class
    {
        rect() {}
        moveTo() {}
        arc() {}
    };
    globalThis.window = { matchMedia: () => motion };
    globalThis.document = { createElement: canvas };
    t.after(() =>
    {
        delete globalThis.Path2D;
        delete globalThis.document;
        delete globalThis.window;
    });
    allocations = 0;
    cache = { get: backdrop, select() {} };
    stack = [];
    gradients = [];
    ellipses = [];
    ctx = {
        canvas: { width: 540, height: 1080, clientWidth: 390 },
        globalAlpha: 1,
        imageSmoothingEnabled: true,
        createLinearGradient: gradient,
        save()
        {
            stack.push([this.globalAlpha, this.imageSmoothingEnabled]);
        },
        restore()
        {
            [this.globalAlpha, this.imageSmoothingEnabled] = stack.pop();
        },
        drawImage(image, ...args)
        {
            if (image.height === this.canvas.height && image.width === this.canvas.width)
                assert.equal(this.imageSmoothingEnabled, false);
            calls.push([image.name ?? image.width, this.globalAlpha, ...args]);
        },
    };
    for (name of ['fillRect', 'beginPath', 'moveTo', 'lineTo', 'ellipse', 'quadraticCurveTo',
        'stroke', 'fill', 'translate', 'scale', 'rotate'])
        ctx[name] = method(name);

    function painter(zone, seed, boss = false)
    {
        let p;
        let paint;
        let game;

        p = parseParams('?duvar=0&bolge=' + zone);
        game = { params: p, seed, zone, viewHeight: 1080, tick: 1 };
        if (boss)
            paint = createArenaSky(ctx, cache);
        else
            paint = createSky(ctx, p, cache, 'en');
        return (function frame(time, camera = -900, shaken = false)
        {
            calls = [];
            if (boss)
                paint(game, time, shaken);
            else
                paint(game, camera, time, shaken);
            assert.equal(stack.length, 0);
            assert.equal(ctx.globalAlpha, 1);
            return (calls);
        });
    }

    return ({ painter, motion, ctx, gradients, ellipses, reset: () => calls = [], allocations: () => allocations });
}

test('all skies replay by seed and time independently of intervening frames', t =>
{
    let rig;
    let zone;
    let draw;
    let first;

    rig = recorder(t);
    for (zone = 0; zone < 8; zone++)
    {
        draw = rig.painter(zone, 'a');
        first = draw(4);
        assert.notDeepEqual(draw(8), first);
        assert.notDeepEqual(draw(4, -1300), first);
        assert.deepEqual(draw(4), first);
        assert.deepEqual(rig.painter(zone, 'a')(4), first);
        assert.notDeepEqual(rig.painter(zone, 'b')(4), first);
    }
});

test('per-zone particle limits and textures stay fixed over long climbs', t =>
{
    let rig;
    let zone;
    let draw;
    let allocations;
    let calls;
    let call;
    let particles;
    let peak;
    let twinkles;
    let banks;
    let i;

    rig = recorder(t);
    for (zone = 0; zone < 8; zone++)
    {
        draw = rig.painter(zone, 'budget');
        draw(0);
        allocations = rig.allocations();
        peak = 0;
        for (i = 0; i < 80; i++)
        {
            calls = draw(i * 73.1, -900 - i * 140);
            particles = 0;
            twinkles = 0;
            banks = 0;
            for (call of calls)
            {
                assert.ok(call[1] >= 0 && call[1] <= 1);
                if (call[0] === 24 || call[0] === 144 || call[0] === 'lineTo')
                    particles++;
                if (call[0] === 'stroke' && zone !== 3)
                    particles++;
                if (call[0] === 'fillRect' && call[4] === 8 && call[5] === 1.3)
                    twinkles++;
                if (call[0] === 'ellipse')
                    particles += 0.5;
                if (call[0] === 320)
                    banks++;
            }
            assert.ok(banks > 0 && banks <= 10);
            assert.ok(twinkles <= 9);
            peak = Math.max(peak, particles);
            assert.ok(calls.length < 125);
        }
        assert.equal(peak, [28, 0, 24, 35, 14, 0, 1, 16][zone]);
        assert.equal(rig.allocations(), allocations);
    }
});

test('both layers of mist travel sideways and scroll at distinct depths', t =>
{
    let draw;
    let first;
    let wind;
    let climb;
    let shifts;
    let depths;
    let i;

    draw = recorder(t).painter(0, 'breeze');
    first = draw(1);
    wind = draw(1.01);
    climb = draw(1, -901);
    shifts = new Set();
    depths = new Set();
    for (i = 0; i < first.length; i++)
    {
        if (first[i][0] !== 320)
            continue;
        shifts.add(Math.round((wind[i][6] - first[i][6]) * 100));
        depths.add(Math.round((climb[i][7] - first[i][7]) * 1000));
    }
    assert.ok(shifts.size >= 2);
    assert.deepEqual(depths, new Set([75, 240]));
});

test('the sunset to storm fade scales every draw in both scenes by its zone weight', t =>
{
    let rig;
    let p;
    let camera;
    let outgoing;
    let incoming;
    let mixed;
    let calls;
    let i;
    let weight;

    rig = recorder(t);
    p = parseParams();
    camera = -191 * p.floorGap;
    outgoing = rig.painter(2, 'fade')(5, -8000);
    incoming = rig.painter(3, 'fade')(5, 0);
    mixed = rig.painter(2, 'fade')(5, camera);
    calls = outgoing.slice(1).concat(incoming.slice(1));
    assert.equal(mixed.length, calls.length + 2);
    for (i = 0; i < calls.length; i++)
    {
        weight = 0.75;
        if (i >= outgoing.length - 1)
            weight = 0.25;
        assert.equal(mixed[i + 2][0], calls[i][0]);
        assert.ok(Math.abs(mixed[i + 2][1] - calls[i][1] * weight) < 1e-9);
    }
});

test('live reduced motion freezes climb and time, skipping transient effects in both modes', t =>
{
    let rig;
    let zone;
    let boss;
    let draw;
    let still;
    let call;

    rig = recorder(t);
    for (boss of [false, true])
    {
        for (zone of [0, 1, 2, 3, 4, 5, 6, 7])
        {
            draw = rig.painter(zone, 'still', boss);
            rig.motion.matches = true;
            still = draw(0);
            assert.deepEqual(draw(29, -8000), still);
            for (call of still)
                assert.ok(![24, 144, 'lineTo', 'stroke', 'ellipse', 'bolt', 'fork', 'meteor'].includes(call[0]));
            rig.motion.matches = false;
            assert.notDeepEqual(draw(29, -8000), still);
        }
    }
});

test('boss arenas share the endless zone sky and local storm flashes stay dim', t =>
{
    let rig;
    let zone;
    let time;
    let call;
    let flash;

    rig = recorder(t);
    for (zone of [0, 1, 3])
        assert.deepEqual(rig.painter(zone, 'boss', true)(0), rig.painter(zone, 'boss')(0, 0));
    time = 18.33 - farGeometry('boss', 3)[0].phase * 18;
    for (call of rig.painter(3, 'boss', true)(time))
    {
        if (call[0] === 'fork')
            flash = call[1];
    }
    assert.ok(flash > 0 && flash <= 0.55);
});

test('each scene paints an opaque sky once per backing size in endless play and arenas', t =>
{
    let rig;
    let draw;
    let boss;
    let width;

    rig = recorder(t);
    for (boss of [false, true])
    {
        rig.gradients.length = 0;
        rig.ctx.canvas.width = 828;
        rig.ctx.canvas.height = 1792;
        draw = rig.painter(2, 'bitmap', boss);
        for (width of [828, 826])
        {
            rig.ctx.canvas.width = width;
            assert.deepEqual(draw(0)[0], [width, 1, 0, 0, parseParams().rules.width, 1080]);
            assert.deepEqual(draw(1)[0], [width, 1, 0, 0, parseParams().rules.width, 1080]);
            assert.deepEqual(rig.gradients.at(-1), [width, 1792, 0, 0, width, 1792]);
            assert.equal(rig.ctx.imageSmoothingEnabled, true);
        }
        assert.equal(rig.gradients.length, 2);
        rig.ctx.canvas.height = 1794;
        draw(2);
        assert.equal(rig.gradients.length, 3);
    }
});

test('cropped mist preserves the full texture mapping and keeps a gutter around every ellipse', t =>
{
    let rig;
    let art;
    let points;
    let scene;
    let call;
    let near;
    let calls;
    let source;
    let image;
    let width;
    let height;
    let x;
    let y;
    let dx;
    let i;
    let ellipse;
    let matches;
    let visible;
    let rect;
    let bank;
    let banks;
    let depth;
    let start;
    let count;
    let climb;
    let y_start;

    rig = recorder(t);
    art = zonePalette(0);
    points = farGeometry('crop', 0);
    points[24].x = 0;
    points[25].x = 0.409;
    points[26].x = 0.94;
    points[27].x = 0.499;
    points[0].size = 0.3;
    points[11].size = 0.3;
    scene = { art, points, textures: skyTextures(art, points) };
    for (near of [false, true])
    {
        calls = rig.reset();
        drawMist(rig.ctx, scene, 100, 100, 60, 0, 1, near);
        assert.ok(calls.length > 0);
        assert.equal(calls[0].length, 10);
        source = calls[0].slice(2, 6);
        image = rig.ellipses[near ? 24 : 0][0];
        for (ellipse of rig.ellipses)
        {
            if (ellipse[0] !== image)
                continue;
            assert.ok(source[0] <= Math.max(0, Math.floor(ellipse[5] - ellipse[1]) - 2));
            assert.ok(source[1] <= Math.max(0, Math.floor(ellipse[6] - ellipse[4]) - 2));
            assert.ok(source[0] + source[2] >= Math.min(320, Math.ceil(ellipse[5] + ellipse[1]) + 2));
            assert.ok(source[1] + source[3] >= Math.min(96, Math.ceil(ellipse[6] + ellipse[4]) + 2));
        }
        assert.ok(source[3] < 96);
        width = near ? 100 : 82;
        height = near ? 18 : 12;
        start = near ? 27 : 24;
        count = near ? 2 : 3;
        depth = near ? 0.24 : 0.075;
        y_start = near ? 0.16 : 0;
        y = ((0.12 + points[start].y * 0.4) / count + y_start) * 100;
        for (climb of [60, (100 + height / 2 - y + 0.25) / depth])
        {
            calls = rig.reset();
            drawMist(rig.ctx, scene, 100, 100, climb, 0, 1, near);
            banks = [];
            for (i = 0; i < count; i++)
            {
                bank = points[start + i];
                x = bank.x * 100 - width / 2;
                y = (i + 0.12 + bank.y * 0.4) / count + y_start;
                y = (y * 100 + climb * depth + height / 2) % (100 + height) - height;
                banks.push([x, y]);
                if (x < 0)
                    banks.push([x + 100, y]);
                else if (x + width > 100)
                    banks.push([x - 100, y]);
            }
            visible = 0;
            for ([x, y] of banks)
            {
                dx = x + source[0] * width / 320;
                rect = [dx, y + source[1] * height / 96, source[2] * width / 320, source[3] * height / 96];
                if (dx >= 100 || dx + rect[2] <= 0 || rect[1] >= 100 || rect[1] + rect[3] <= 0)
                    continue;
                matches = calls[visible++].slice(6);
                for (i = 0; i < 4; i++)
                    assert.ok(Math.abs(matches[i] - rect[i]) < 1e-10);
            }
            assert.equal(calls.length, visible);
            assert.ok(visible < banks.length);
            for (call of calls)
                assert.deepEqual(call.slice(2, 6), source);
        }
    }
});

test('world nudge preserves both sky gradients and blend weights without sampling the bitmap', t =>
{
    let rig;
    let draw;
    let camera;
    let calls;
    let allocations;

    rig = recorder(t);
    draw = rig.painter(2, 'jump');
    camera = -191 * parseParams().floorGap;
    calls = draw(1, camera, true);
    assert.deepEqual(calls[0], ['fillRect', 1, 0, 0, 540, 1080]);
    assert.deepEqual(calls[1], ['fillRect', 0.25, 0, 0, 540, 1080]);
    allocations = rig.allocations();
    draw(1.05, camera, true);
    assert.equal(rig.allocations(), allocations);
    assert.equal(draw(1.2, camera)[0][0], 540);
});

test('arena shake keeps the original gradient while the 1:1 sky bitmap is reused afterwards', t =>
{
    let rig;
    let draw;

    rig = recorder(t);
    draw = rig.painter(2, 'shake', true);
    assert.equal(draw(0)[0][0], 540);
    assert.equal(draw(1, 0, true)[0][0], 'fillRect');
    assert.equal(draw(2)[0][0], 540);
    assert.equal(rig.gradients.length, 1);
});
