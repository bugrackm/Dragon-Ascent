import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { FIRE_FRAMES } from '../src/fire-frames.js';
import { deathLineAt } from '../src/fire-warning.js';
import { parseParams } from '../src/params.js';
import { createRisingFire, fireFrameIndex, fireLayout } from '../src/render/fire.js';

function assertCoverage(flames, width)
{
    let edge;
    let flame;

    edge = 0;
    for (flame of flames)
    {
        assert.ok(flame.left <= edge, 'gap between flames');
        edge = Math.max(edge, flame.left + flame.width);
    }
    assert.ok(edge >= width, 'flames stop short of the right wall');
}

test('both flame rows cover the entire playfield with and without walls', () =>
{
    let search;
    let width;

    for (search of ['', '?duvar=0'])
    {
        width = parseParams(search).rules.width;
        assertCoverage(fireLayout(width, false), width);
        assertCoverage(fireLayout(width, true), width);
    }
});

test('flame phases vary by index and row and deterministically loop on an 80 ms frame step', () =>
{
    let front;
    let back;
    let i;
    let time;
    let step;

    front = fireLayout(540, false);
    back = fireLayout(540, true);
    assert.deepEqual(front, fireLayout(540, false));
    assert.deepEqual(back, fireLayout(540, true));
    for (i = 0; i < front.length; i++)
    {
        assert.notEqual(front[i].phase, back[i].phase);
        if (i > 0)
            assert.notEqual(front[i].phase, front[i - 1].phase);
        for (step = 0; step < 12; step++)
        {
            time = (step + 0.5) * 0.08;
            assert.equal(fireFrameIndex(time, 0), step % 6);
            assert.equal(fireFrameIndex(time, front[i].phase),
                         fireFrameIndex(time + 0.48, front[i].phase));
        }
    }
});

test('all six frames and their shaded variants share one base and fit the shipped atlas', async () =>
{
    let png;
    let first;
    let width;
    let height;
    let layer;
    let frame;
    let i;

    png = await readFile(new URL('../assets/fire/fire.png', import.meta.url));
    assert.ok(png.length <= 80_000);
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    width = png.readUInt32BE(16);
    height = png.readUInt32BE(20);
    first = FIRE_FRAMES.front_0;
    for (layer of ['front', 'back'])
    {
        for (i = 0; i < 6; i++)
        {
            frame = FIRE_FRAMES[layer + '_' + i];
            assert.equal(frame.w, first.w);
            assert.equal(frame.h, first.h);
            assert.equal(frame.base_y, frame.h);
            assert.ok(frame.x >= 0 && frame.x + frame.w <= width);
            assert.ok(frame.y >= 0 && frame.y + frame.h <= height);
        }
    }
});

test('the painter keeps both rows aligned across camera positions and skips off-screen flames', () =>
{
    let draws;
    let operations;
    let gradients;
    let ctx;
    let paint;
    let camera_y;
    let height;
    let time;
    let front;
    let back;
    let draw;

    draws = [];
    operations = 0;
    gradients = 0;
    ctx = {
        createLinearGradient()
        {
            gradients++;
            return ({ addColorStop() {} });
        },
        drawImage(atlas, sx, sy, sw, sh, left, top, width, height)
        {
            draws.push({ left, top, width, height, sy });
        },
        save()
        {
            operations++;
        },
        restore() {},
        translate() {},
        scale() {},
        fillRect() {},
        beginPath() {},
        moveTo() {},
        bezierCurveTo() {},
        stroke() {},
    };
    paint = createRisingFire(ctx, {}, 540);
    for (camera_y of [650, 0, -220, -15_000, -800_000])
    {
        for (height of [640, 906.5, 1280])
        {
            for (time of [0, 0.11, 0.27, 0.45, 18])
            {
                draws.length = 0;
                paint(height, deathLineAt(camera_y, height) - camera_y, time);
                front = [];
                back = [];
                for (draw of draws)
                {
                    if (draw.sy >= FIRE_FRAMES.back_0.y)
                    {
                        back.push(draw);
                        assert.ok(Math.abs(draw.top + draw.height - (height - 12)) < 1e-9);
                    }
                    else
                    {
                        front.push(draw);
                        assert.ok(Math.abs(draw.top + draw.height - (height - 10)) < 1e-9);
                    }
                }
                assertCoverage(front, 540);
                assertCoverage(back, 540);
                assert.ok(draws.length <= 57);
            }
        }
    }
    draws.length = 0;
    paint(900, 990, 1);
    assert.equal(draws.length, 0);
    operations = 0;
    paint(900, 1040, 1);
    assert.equal(operations, 0);
    assert.equal(draws.length, 0);
    assert.equal(gradients, 3);
});
