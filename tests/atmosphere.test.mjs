import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParams } from '../src/params.js';
import { BACKDROP_LAYERS } from '../src/render/backdrop-layout.js';
import { createArenaSky, createSky } from '../src/render/sky.js';
import { farGeometry, zoneId } from '../src/theme.js';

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
            getContext()
            {
                return ({
                    canvas: tile, createLinearGradient: gradient, createRadialGradient: gradient,
                    translate() {}, scale() {}, setTransform() {}, fillRect() {}, drawImage() {},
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
    ctx = {
        canvas: { width: 540, clientWidth: 390 },
        globalAlpha: 1,
        createLinearGradient: gradient,
        save()
        {
            stack.push(this.globalAlpha);
        },
        restore()
        {
            this.globalAlpha = stack.pop();
        },
        drawImage(image, ...args)
        {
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
        return (function frame(time, camera = -900)
        {
            calls = [];
            if (boss)
                paint(game, time);
            else
                paint(game, camera, time);
            assert.equal(stack.length, 0);
            assert.equal(ctx.globalAlpha, 1);
            return (calls);
        });
    }

    return ({ painter, motion, allocations: () => allocations });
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
            assert.ok(banks >= 5 && banks <= 10);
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
        shifts.add(Math.round((wind[i][2] - first[i][2]) * 100));
        depths.add(Math.round((climb[i][3] - first[i][3]) * 1000));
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
