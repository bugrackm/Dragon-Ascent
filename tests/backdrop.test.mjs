import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { BACKDROP_FRAMES } from '../src/backdrop-frames.js';
import { parseParams } from '../src/params.js';
import { backdropPixel } from '../src/render/backdrop-cache.js';
import { backdropKey, backdropLayout, drawBackdrop } from '../src/render/backdrop-layout.js';
import { farGeometry, zoneAtCamera, zoneEntryCamera, zonePalette } from '../src/theme.js';
import { SLABS } from '../src/world-frames.js';
import { slabContrast } from './contrast.mjs';

test('every painted element has a measured colour and fits its shipped alpha WebP', async () =>
{
    let zone;
    let key;
    let webp;
    let width;
    let height;
    let frame;
    let items;
    let names;
    let item;
    let total;

    total = 0;
    for (zone = 0; zone < 8; zone++)
    {
        key = backdropKey(zonePalette(zone));
        webp = await readFile(new URL('../assets/backdrop/' + key + '.webp', import.meta.url));
        total += webp.length;
        assert.equal(webp.toString('ascii', 8, 16), 'WEBPVP8X');
        assert.ok(webp[20] & 0x10);
        width = 1 + webp.readUIntLE(24, 3);
        height = 1 + webp.readUIntLE(27, 3);
        items = backdropLayout(key, farGeometry('atlas', zone));
        names = [];
        for (item of items)
        {
            names.push(item.name);
            frame = item.frame;
            assert.match(frame.color, /^#[0-9a-f]{6}$/);
            assert.ok(frame.w > 0 && frame.h > 0 && frame.x >= 0 && frame.y >= 0);
            assert.ok(frame.x + frame.w <= width && frame.y + frame.h <= height);
        }
        assert.deepEqual(names.sort(), Object.keys(BACKDROP_FRAMES[key]).sort());
    }
    assert.ok(total <= 600000, String(total));
});

test('every platform has a 3:1 edge against every tinted backdrop element in every hue lap', t =>
{
    let zone;
    let art;
    let rgb;
    let sky;
    let color;
    let item;
    let name;
    let ratio;
    let lowest;
    let pair;

    lowest = Infinity;
    for (zone = 0; zone <= 56; zone++)
    {
        art = zonePalette(zone);
        sky = parseInt(art.sky[1].slice(1), 16);
        for (item of backdropLayout(backdropKey(art), farGeometry('contrast', zone)))
        {
            rgb = parseInt(item.frame.color.slice(1), 16);
            rgb = backdropPixel(rgb >> 16, rgb >> 8 & 255, rgb & 255, art.rotation, sky, item.depth.tint);
            color = '#' + rgb.toString(16).padStart(6, '0');
            for (name of Object.keys(SLABS))
            {
                ratio = slabContrast(SLABS[name], color);
                assert.ok(ratio >= 3, name + ' over ' + item.name + ' in zone ' + zone);
                if (ratio < lowest)
                {
                    lowest = ratio;
                    pair = name + ' over ' + item.name + ' in ' + art.name + ' at +' + art.rotation + ' degrees';
                }
            }
        }
    }
    t.diagnostic('Lowest painted backdrop contrast ' + lowest.toFixed(4) + ':1, ' + pair);
});

test('hue laps preserve chroma and tint mixes toward the middle sky stop', () =>
{
    assert.equal(backdropPixel(92, 32, 52, 120, 0, 0), 0x345c20);
    assert.equal(backdropPixel(92, 32, 52, 240, 0, 0), 0x20345c);
    assert.equal(backdropPixel(255, 0, 0, 45, 0, 0), 0xffbf00);
    assert.equal(backdropPixel(64, 64, 64, 315, 0x808080, 0.5), 0x606060);
    assert.equal(backdropPixel(255, 0, 0, 45, 0x123456, 1), 0x123456);
});

test('panoramas enter at the zone boundary, pass below the viewport once and skip missing art', () =>
{
    let p;
    let zone;
    let origin;
    let entry;
    let art;
    let scene;
    let ctx;
    let draws;
    let images;
    let item;

    origin = -800;
    for (p of [parseParams(), parseParams('?bolge=2&bolgehiz=10&kat=120')])
    {
        for (zone = p.zoneOffset; zone < p.zoneOffset + 16; zone++)
        {
            entry = zoneEntryCamera(zone, origin, p);
            assert.equal(zoneAtCamera(entry, origin, p).zone, zone);
            if (zone > p.zoneOffset)
                assert.equal(zoneAtCamera(entry + 0.01, origin, p).zone, zone - 1);
        }
    }
    art = zonePalette(6);
    images = {};
    scene = { items: backdropLayout(backdropKey(art), farGeometry('tower', 6)), backdrop: { images } };
    draws = [];
    ctx = { drawImage(...args) { draws.push(args); } };
    drawBackdrop(ctx, scene, 540, 960, 0, 0, 0.5);
    assert.equal(draws.length, 0);
    item = scene.items[0];
    images[item.name] = {};
    drawBackdrop(ctx, scene, 540, 960, 0, 0, 0.5);
    assert.equal(ctx.globalAlpha, 0.5);
    drawBackdrop(ctx, scene, 540, 960, 100, 0, 1);
    assert.equal(draws[1][2] - draws[0][2], 15);
    drawBackdrop(ctx, scene, 540, 960, 30000, 0, 1);
    assert.equal(draws.length, 2);
});

test('portrait zone previews frame the panorama near mid-screen and hide its base', () =>
{
    let zone;
    let key;
    let items;
    let item;
    let scene;
    let height;
    let draws;
    let ctx;
    let x;
    let y;
    let width;
    let depth;

    for (zone of [0, 2, 6])
    {
        key = backdropKey(zonePalette(zone));
        items = backdropLayout(key, farGeometry('preview', zone));
        item = items.find(layer => layer.motion === 'panorama');
        scene = { items, backdrop: { images: { [item.name]: {} } } };
        for (height of [960, 540 * 844 / 390, 540 * 720 / 320])
        {
            draws = [];
            ctx = { drawImage(...args) { draws.push(args); } };
            drawBackdrop(ctx, scene, 540, height, 0, 0, 1);
            assert.equal(draws.length, 1);
            [, x, y, width, depth] = draws[0];
            assert.ok(y > 0.40 * height && y < 0.55 * height);
            assert.ok(x <= 0 && x + width >= 540 && y + depth > height);
            assert.ok(Math.abs(width / depth - item.frame.w / item.frame.h) < 1e-9);
            drawBackdrop(ctx, scene, 540, height, 100, 0, 1);
            assert.equal(draws[1][2] - y, 15);
        }
    }
});
