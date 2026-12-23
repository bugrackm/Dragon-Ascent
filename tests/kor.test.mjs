import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { deathLineAt } from '../src/fire-warning.js';
import { KOR_FRAMES } from '../src/kor-frames.js';
import { createKor, deathSurge, FIRE_RISE_TIME, fireIntensity, flameRise, stepKor } from '../src/kor-motion.js';
import { createKorPainter } from '../src/render/kor.js';

const HEIGHT = 960;
const WIDTH = 540;

function near(actual, expected)
{
    assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' differs from ' + expected);
}

function visible(pool)
{
    let count;
    let item;

    count = 0;
    for (item of pool)
    {
        if (item.alpha > 0)
            count++;
    }
    return (count);
}

function recorder()
{
    let ctx;
    let offset;
    let saved;

    offset = 0;
    saved = [];
    ctx = {
        beds: [], tongues: [], rects: [], sparks: 0, gradients: 0, globalAlpha: 1,
        createLinearGradient()
        {
            ctx.gradients++;
            return ({ addColorStop() {} });
        },
        drawImage(atlas, sx, sy, sw, sh, left, top, width, height)
        {
            if (sy === KOR_FRAMES.bed.y || sy === KOR_FRAMES.deep_bed.y)
                ctx.beds.push({ left, top: top + offset, width, height });
            else
                ctx.tongues.push({ top: top + offset, foot: offset, height, alpha: ctx.globalAlpha });
        },
        save() { saved.push([offset, ctx.globalAlpha]); },
        restore() { [offset, ctx.globalAlpha] = saved.pop(); },
        translate(x, y) { offset += y; },
        transform(a, b, c, d, x, y) { offset += y; },
        scale() {},
        fillRect(x, y)
        {
            if (x === -1)
                ctx.sparks++;
            else
                ctx.rects.push({ top: y + offset, alpha: ctx.globalAlpha });
        },
    };
    return (ctx);
}

function reset(ctx)
{
    ctx.beds = [];
    ctx.tongues = [];
    ctx.rects = [];
    ctx.sparks = 0;
}

function paintAt(times, age_of = (time) => time)
{
    let ctx;
    let paint;
    let time;

    ctx = recorder();
    paint = createKorPainter(ctx, {}, WIDTH);
    for (time of times)
    {
        reset(ctx);
        paint(HEIGHT, HEIGHT, time, 0, false, 7, age_of(time));
    }
    return (ctx);
}

function highest(items)
{
    let top;
    let item;

    top = HEIGHT;
    for (item of items)
        top = Math.min(top, item.top);
    return (HEIGHT - top);
}

test('the painted atlas is small and holds every frame', async () =>
{
    let webp;
    let frame;

    webp = await readFile(new URL('../assets/fire/kor.webp', import.meta.url));
    assert.ok(webp.length <= 80_000);
    assert.equal(webp.toString('ascii', 8, 12), 'WEBP');
    assert.equal(Object.keys(KOR_FRAMES).length, 14);
    for (frame of Object.values(KOR_FRAMES))
        assert.ok(frame.x >= 0 && frame.y >= 0 && frame.w > 0 && frame.h > 0);
});

function bedRows(beds)
{
    let back;
    let front;
    let bed;

    back = [];
    front = [];
    for (bed of beds)
    {
        if (bed.top === beds[0].top)
            back.push(bed);
        else
            front.push(bed);
    }
    assert.ok(back.length && front.length);
    return ([back, front]);
}

test('both ember beds always cover the whole width, at any camera position and time', () =>
{
    let ctx;
    let paint;
    let camera_y;
    let height;
    let time;
    let row;
    let right;
    let bed;

    ctx = recorder();
    paint = createKorPainter(ctx, {}, WIDTH);
    for (camera_y of [650, 0, -15_000, -800_000])
    {
        for (height of [640, 906.5, 1280])
        {
            for (time of [0, 0.4, 7.3, 48.9, 300])
            {
                reset(ctx);
                paint(height, deathLineAt(camera_y, height) - camera_y, time);
                for (row of bedRows(ctx.beds))
                {
                    right = 0;
                    for (bed of row)
                    {
                        assert.ok(bed.left <= right + 1e-9, 'gap in the bed');
                        right = Math.max(right, bed.left + bed.width);
                        assert.ok(bed.top < height && bed.top > height - 90);
                    }
                    assert.ok(right >= WIDTH - 1e-9);
                }
            }
        }
    }
});

test('the painter bounds its draw calls, builds its gradient once and skips a fire below the screen', () =>
{
    let ctx;
    let paint;
    let time;

    ctx = recorder();
    paint = createKorPainter(ctx, {}, WIDTH);
    for (time = 0; time < 6; time += 1 / 60)
    {
        reset(ctx);
        paint(HEIGHT, HEIGHT, time, 1, true, 7);
        assert.ok(ctx.beds.length + ctx.tongues.length <= 19);
        assert.ok(ctx.sparks <= 24);
    }
    reset(ctx);
    paint(900, 1100, 6);
    assert.equal(ctx.beds.length + ctx.tongues.length + ctx.rects.length, 0);
    assert.equal(ctx.gradients, 1);
});

test('tongues are seeded and change shape only while they are under the lava', () =>
{
    let a;
    let b;
    let other;
    let tongue;
    let before;
    let time;

    a = createKor(WIDTH);
    b = createKor(WIDTH);
    other = createKor(WIDTH);
    tongue = a.front[3];
    before = null;
    for (time = 0; time < 5; time += 1 / 120)
    {
        stepKor(a, time, 0, false, 15);
        if (before && (before.shape !== tongue.shape || before.flip !== tongue.flip))
            assert.ok(before.rise < 0.05 && tongue.rise < 0.05, 'a visible tongue changed shape');
        before = { ...tongue };
    }
    stepKor(a, 5, 0, false, 15);
    stepKor(b, 5, 0, false, 15);
    stepKor(other, 5, 0, false, 16);
    near(a.front[3].x, b.front[3].x);
    assert.equal(a.front[3].shape, b.front[3].shape);
    assert.notEqual(a.front[3].x, other.front[3].x);
});

test('pressure ramps both ways, freezes on pause and resets on retry', () =>
{
    let kor;
    let clock;

    assert.equal(fireIntensity(0, false), 0);
    near(fireIntensity(0.675, false), 0.5);
    assert.equal(fireIntensity(0.95, false), 1);
    assert.equal(fireIntensity(0, true), 1);
    kor = createKor(WIDTH);
    stepKor(kor, 0.15, 0, true, 1);
    near(kor.intensity, 0.5);
    stepKor(kor, 0.41, 0, true, 1);
    assert.equal(kor.intensity, 1);
    assert.equal(visible(kor.sparks), 24);
    clock = kor.clock;
    assert.ok(clock > 0.41);
    stepKor(kor, 0.41, 0, false, 1);
    assert.equal(kor.clock, clock);
    stepKor(kor, 0.635, 0, false, 1);
    near(kor.intensity, 0.5);
    stepKor(kor, 0.01, 0, false, 1);
    assert.equal(kor.intensity, 0);
    near(kor.clock, 0.01);
});

test('nothing of the fire is on screen in its first frame', () =>
{
    let ctx;
    let rect;

    ctx = paintAt([0]);
    assert.equal(highest(ctx.tongues), 0);
    assert.equal(highest(ctx.beds), 0);
    assert.equal(ctx.sparks, 0);
    for (rect of ctx.rects)
        assert.ok(rect.top >= HEIGHT || rect.alpha === 0, 'a glow band shows before the fire rises');
});

test('the bed climbs from the bottom edge without a jump between frames', () =>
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
        height = highest(paintAt(times).beds);
        assert.ok(height - previous < 4, `the bed jumps ${height - previous} units at ${i / 60}s`);
        previous = height;
    }
    assert.ok(previous > 40);
});

test('every tongue is allowed its full height once the fire has risen, and the picture is then the steady one', () =>
{
    let phase;
    let time;
    let risen;
    let steady;

    for (phase = 0; phase < 1; phase += 0.05)
    {
        assert.equal(flameRise(0, phase), 0);
        assert.equal(flameRise(FIRE_RISE_TIME, phase), 1);
        assert.equal(flameRise(Infinity, phase), 1);
    }
    time = FIRE_RISE_TIME + 0.01;
    risen = paintAt([0, time]);
    steady = paintAt([0, time], () => Infinity);
    assert.deepEqual(risen.tongues, steady.tongues);
    assert.deepEqual(risen.beds, steady.beds);
    assert.deepEqual(risen.rects, steady.rects);
    assert.equal(risen.sparks, steady.sparks);
});

test('Kor lunges over the fallen dragon without a jump, then settles above the edge', () =>
{
    let time;
    let surge;
    let previous;
    let peak;

    assert.equal(deathSurge(0), 0);
    previous = 0;
    peak = 0;
    for (time = 1 / 60; time < 2; time += 1 / 60)
    {
        surge = deathSurge(time);
        assert.ok(Math.abs(surge - previous) < 26);
        peak = Math.max(peak, surge);
        previous = surge;
    }
    assert.ok(peak > 150);
    near(previous, 110);
});

test('the fire stays low enough to leave the lowest platforms readable', () =>
{
    let ctx;
    let paint;
    let time;
    let calm;
    let urgent;

    ctx = recorder();
    paint = createKorPainter(ctx, {}, WIDTH);
    calm = 0;
    urgent = 0;
    for (time = 0; time < 20; time += 1 / 30)
    {
        reset(ctx);
        paint(HEIGHT, HEIGHT, time, 0, time > 10, 7);
        if (time <= 10)
            calm = Math.max(calm, highest(ctx.tongues));
        else
            urgent = Math.max(urgent, highest(ctx.tongues));
    }
    assert.ok(calm > 50 && calm < 82, 'calm ' + calm);
    assert.ok(urgent > calm && urgent < 108, 'urgent ' + urgent);
});
