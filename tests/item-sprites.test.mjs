import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { ITEM_FRAMES } from '../src/item-frames.js';
import { parseParams } from '../src/params.js';
import { PICKUP_DRAW_SIZE, drawPickup, pickupBob } from '../src/render/items.js';

test('the five item frames fit inside the shipped atlas and meet the size budget', async () =>
{
    let png;
    let width;
    let height;
    let frame;
    let kind;

    png = await readFile(new URL('../assets/items/items.png', import.meta.url));
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    assert.ok(png.length <= 60_000);
    width = png.readUInt32BE(16);
    height = png.readUInt32BE(20);
    assert.deepEqual(Object.keys(ITEM_FRAMES).sort(), ['boost', 'dash', 'fire', 'magnet', 'wings']);
    for (kind of Object.keys(ITEM_FRAMES))
    {
        frame = ITEM_FRAMES[kind];
        assert.ok(frame.x >= 0 && frame.y >= 0 && frame.w > 0 && frame.h > 0, kind);
        assert.ok(frame.x + frame.w <= width && frame.y + frame.h <= height, kind);
        assert.ok(Math.max(frame.w, frame.h) / PICKUP_DRAW_SIZE >= 3, kind);
    }
});

test('pickup art stays centred and keeps its size when the hitbox size changes', (t) =>
{
    let ctx;
    let atlas;
    let pickup;
    let frame;
    let scale;
    let args;

    ctx = {
        createRadialGradient: t.mock.fn(() => ({ addColorStop() {} })),
        drawImage: t.mock.fn(), translate: t.mock.fn(), fillRect() {}, save() {}, restore() {},
    };
    atlas = {};
    pickup = { kind: 'wings', y: -100, size: parseParams().rules.boostSize };
    assert.ok(Math.abs(PICKUP_DRAW_SIZE / pickup.size - 1.3) < 0.05);
    frame = ITEM_FRAMES.wings;
    scale = PICKUP_DRAW_SIZE / frame.w;
    drawPickup(ctx, atlas, pickup, 200, -190, 0.4, 200);
    drawPickup(ctx, atlas, { ...pickup, size: 90 }, 200, -190, 0.4, 200);
    args = ctx.drawImage.mock.calls[0].arguments;
    assert.deepEqual(args, [atlas, frame.x, frame.y, frame.w, frame.h,
        -PICKUP_DRAW_SIZE / 2, -frame.h / 2 * scale, PICKUP_DRAW_SIZE, frame.h * scale]);
    assert.deepEqual(ctx.drawImage.mock.calls[1].arguments, args);
    args = ctx.translate.mock.calls[0].arguments;
    assert.deepEqual(args, [200, 90 + pickupBob(0.4, 200, pickup.y)]);
    assert.deepEqual(ctx.createRadialGradient.mock.calls[0].arguments.slice(0, 2), args);
});

test('pickup bob has a position-dependent phase, a 1.6 second period and two unit amplitude', () =>
{
    let time;
    let y;
    let i;

    assert.equal(pickupBob(0.4, 0, 0), 2);
    assert.equal(pickupBob(1.2, 0, 0), -2);
    for (i = 0; i <= 64; i++)
    {
        time = i / 50;
        y = pickupBob(time, 112, -180);
        assert.equal(y, pickupBob(time, 112, -180));
        assert.ok(Math.abs(y - pickupBob(time + 1.6, 112, -180)) < 1e-12);
        assert.ok(Math.abs(y) <= 2);
    }
    assert.notEqual(pickupBob(0.4, 0, 0), pickupBob(0.4, 40, 0));
    assert.notEqual(pickupBob(0.4, 0, 0), pickupBob(0.4, 0, -60));
});
