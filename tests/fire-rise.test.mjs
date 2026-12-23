import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRE_RISE_TIME, fireLayout, flameRise } from '../src/fire-motion.js';
import { createRisingFire } from '../src/render/fire.js';

const HEIGHT = 960;

function recorder()
{
    let ctx;
    let offset;
    let saved;

    offset = 0;
    saved = [];
    ctx = {
        images: [], rects: [], sparks: 0, globalAlpha: 1,
        createLinearGradient() { return ({ addColorStop() {} }); },
        drawImage(atlas, sx, sy, sw, sh, left, top, width, height)
        {
            ctx.images.push({ left, top: top + offset, height, alpha: ctx.globalAlpha });
        },
        save() { saved.push([offset, ctx.globalAlpha]); },
        restore() { [offset, ctx.globalAlpha] = saved.pop(); },
        translate(x, y) { offset += y; },
        scale() {},
        fillRect(x, y, width, height)
        {
            if (x === -1)
                ctx.sparks++;
            else
                ctx.rects.push({ top: y + offset, alpha: ctx.globalAlpha });
        },
        beginPath() {}, moveTo() {}, bezierCurveTo() {}, stroke() {},
    };
    return (ctx);
}

function paintAt(times, age_of = (time) => time)
{
    let ctx;
    let paint;
    let time;

    ctx = recorder();
    paint = createRisingFire(ctx, {}, 540);
    for (time of times)
    {
        ctx.images = [];
        ctx.rects = [];
        ctx.sparks = 0;
        paint(HEIGHT, HEIGHT, time, 0, false, 7, age_of(time));
    }
    return (ctx);
}

function highestFlame(ctx)
{
    let top;
    let image;

    top = HEIGHT;
    for (image of ctx.images)
        top = Math.min(top, image.top);
    return (HEIGHT - top);
}

test('nothing of the fire is on screen in its first frame', () =>
{
    let ctx;
    let rect;

    ctx = paintAt([0]);
    assert.equal(highestFlame(ctx), 0);
    assert.equal(ctx.sparks, 0);
    for (rect of ctx.rects)
        assert.ok(rect.top >= HEIGHT || rect.alpha === 0, 'a glow band shows before the fire rises');
});

test('the fire climbs from the bottom edge without a jump between frames', () =>
{
    let times;
    let height;
    let previous;
    let i;

    times = [];
    previous = 0;
    for (i = 0; i <= FIRE_RISE_TIME * 60; i++)
    {
        times.push(i / 60);
        height = highestFlame(paintAt(times));
        assert.ok(height - previous < 14, `flames jump ${height - previous} units at ${i / 60}s`);
        previous = height;
    }
    assert.ok(highestFlame(paintAt([0, 0.4])) < 45);
    assert.ok(previous > 60);
});

test('every flame grows from nothing to its full height and then stays there', () =>
{
    let flame;

    for (flame of [...fireLayout(540, false), ...fireLayout(540, true)])
    {
        assert.equal(flameRise(0, flame.phase), 0);
        assert.ok(flameRise(FIRE_RISE_TIME / 2, flame.phase) > 0);
        assert.equal(flameRise(FIRE_RISE_TIME, flame.phase), 1);
        assert.equal(flameRise(Infinity, flame.phase), 1);
    }
});

test('a risen fire paints exactly what the fire always painted', () =>
{
    let time;
    let risen;
    let steady;

    time = FIRE_RISE_TIME + 0.01;
    risen = paintAt([0, time]);
    steady = paintAt([0, time], () => Infinity);
    assert.deepEqual(risen.images, steady.images);
    assert.deepEqual(risen.rects, steady.rects);
    assert.equal(risen.sparks, steady.sparks);
});
