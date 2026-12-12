import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseParams } from '../src/params.js';
import { SLABS, WORLD_FRAMES } from '../src/world-frames.js';
import { coinPose, enemyPose, platformPose, slabSlices, springPlacement } from '../src/world-sprites.js';
import { CRUMBLE_DELAY, CRUMBLE_FALL, SPRING_ANIMATION, VANISH_CYCLE, VANISH_SOLID,
    VANISH_WARNING } from '../src/world/platforms.js';

test('three-slice slabs cover every width with natural cap widths and contiguous blocks', () =>
{
    let slab;
    let width;
    let height;
    let scale;
    let count;
    let parts;
    let i;
    let x;

    x = 37.125;
    for (slab of Object.values(SLABS))
    {
        height = 20;
        if (slab === SLABS.slate_tall)
            height = 36;
        scale = height / slab.block.h;
        for (width = 90; width <= 240; width++)
        {
            parts = slabSlices(slab, x, width, height);
            assert.ok(Math.abs(parts.length - 2 - Math.max(1, (width / scale - slab.left.w - slab.right.w) / slab.block.w)) <= 0.50000001);
            count = parts.length - 2;
            assert.equal(parts[0].start, x);
            assert.equal(parts.at(-1).end, x + width);
            assert.equal(parts[0].frame, slab.left);
            assert.equal(parts.at(-1).frame, slab.right);
            assert.ok(Math.abs(parts[0].end - x - slab.left.w * scale) < 1e-10);
            assert.ok(Math.abs(parts.at(-1).end - parts.at(-1).start - slab.right.w * scale) < 1e-10);
            for (i = 1; i < parts.length; i++)
            {
                assert.ok(Math.abs(parts[i].start - parts[i - 1].end) < 1e-10);
                assert.ok(parts[i].end > parts[i].start);
                if (i <= count)
                    assert.equal(parts[i].frame, slab.block);
            }
        }
    }
});

test('coins cycle through four deterministic poses with a short periodic glint', () =>
{
    let names;
    let pose;
    let time;
    let i;

    names = ['coin_front', 'coin_turn', 'coin_edge', 'coin_turn'];
    for (i = 0; i < 4; i++)
    {
        time = (i + 0.5) * 0.9 / 4;
        pose = coinPose(time, 0, 0, 540);
        assert.ok(pose.frame);
        assert.equal(pose.frame, WORLD_FRAMES[names[i]]);
        assert.equal(pose.flip, i === 3);
        assert.deepEqual(pose, coinPose(time, 0, 0, 540));
        assert.equal(pose.frame, coinPose(time + 0.9, 0, 0, 540).frame);
    }
    assert.ok(coinPose(0.12, 0, 0, 540).glint > 0.9);
    assert.equal(coinPose(0.5, 0, 0, 540).glint, 0);
    assert.notEqual(coinPose(0.1, 0, 0, 540).frame, coinPose(0.1, 135, 0, 540).frame);
});

test('enemies keep a body anchor and face the outgoing direction through both turns', () =>
{
    let p;
    let kind;
    let enemy;
    let pose;
    let duration;
    let time;
    let i;
    let crossing;

    p = parseParams();
    for (kind of ['flyer', 'bobber'])
    {
        enemy = { kind, x: 123, y: -510, phase: 0, speed: 100 };
        duration = 0.11;
        if (kind === 'bobber')
            duration = 0.22;
        for (i = 0; i <= 4; i++)
        {
            time = (i + 0.5) * duration;
            pose = enemyPose(enemy, time, p);
            assert.ok(pose.frame);
            assert.equal(pose.frame, WORLD_FRAMES[kind + '_' + (i % 4 + 1)]);
            assert.deepEqual(pose, enemyPose(enemy, time, p));
            assert.ok(pose.frame.anchor_x > 0 && pose.frame.anchor_x < pose.frame.w);
            assert.ok(pose.frame.anchor_y > 0 && pose.frame.anchor_y < pose.frame.h);
            assert.equal(pose.flip, false);
        }
        crossing = (p.rules.width - p.rules.flyerWidth) / enemy.speed;
        assert.equal(enemyPose(enemy, crossing, p).flip, kind === 'flyer');
        assert.equal(enemyPose(enemy, crossing + 0.1, p).flip, kind === 'flyer');
        assert.equal(enemyPose(enemy, 2 * crossing, p).flip, false);
    }
});

test('platform sprites follow the landing, crumble and vanish timers', () =>
{
    let spring;
    let crystal;
    let stone;
    let pose;
    let coils;

    spring = { type: 'spring', x: 10, landedAt: 1 };
    assert.equal(platformPose(spring, 0).spring, WORLD_FRAMES.spring_up);
    pose = platformPose(spring, 1 + SPRING_ANIMATION / 2);
    assert.equal(pose.spring, WORLD_FRAMES.spring_down);
    assert.ok(pose.dip > 3.9);
    coils = springPlacement(pose, 90);
    assert.ok(coils.top >= pose.height / 2);
    assert.ok(coils.left > pose.x && coils.right + coils.w < pose.x + 90);
    assert.ok(coils.left + coils.w < coils.right);
    assert.equal(platformPose(spring, 1 + SPRING_ANIMATION + 0.001).dip, 0);
    crystal = { type: 'vanishing', x: 10, phase: 0 };
    assert.equal(platformPose(crystal, 0).alpha, 1);
    assert.ok(platformPose(crystal, VANISH_SOLID).alpha < 1);
    assert.ok(platformPose(crystal, VANISH_SOLID + VANISH_WARNING + 0.1).alpha < 0.2);
    assert.equal(platformPose(crystal, VANISH_CYCLE).alpha, 1);
    stone = { type: 'crumbling', x: 10, landedAt: 0 };
    pose = platformPose(stone, CRUMBLE_DELAY / 2);
    assert.notEqual(pose.x, stone.x);
    assert.equal(pose.landing_x, stone.x);
    pose = platformPose(stone, CRUMBLE_DELAY + CRUMBLE_FALL / 2);
    assert.ok(pose.tilt > 0 && pose.dip > 0 && pose.alpha < 1);
    assert.equal(platformPose(stone, CRUMBLE_DELAY + CRUMBLE_FALL), null);
});

test('all world frames and the measured landing strips lie inside the shipped PNG', async () =>
{
    let png;
    let width;
    let height;
    let frame;
    let name;
    let type;
    let material;
    let slab;

    png = await readFile(new URL('../assets/world/world.png', import.meta.url));
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    width = png.readUInt32BE(16);
    height = png.readUInt32BE(20);
    for (name of Object.keys(WORLD_FRAMES))
    {
        frame = WORLD_FRAMES[name];
        assert.ok(frame.x >= 0 && frame.y >= 0 && frame.w > 0 && frame.h > 0, name);
        assert.ok(frame.x + frame.w <= width && frame.y + frame.h <= height, name);
    }
    for (name of ['coin_front', 'coin_turn', 'coin_edge', 'sparkle', 'spring_up', 'spring_down'])
        assert.ok(WORLD_FRAMES[name], name);
    for ([type, material] of Object.entries({ solid: 'slate', moving: 'slate_brass',
        crumbling: 'sandstone', vanishing: 'crystal', spring: 'slate', milestone: 'slate_tall' }))
    {
        slab = SLABS[material];
        assert.ok(slab);
        assert.equal(platformPose({ type, milestone: type === 'milestone' }, 0).slab, slab);
        for (name of ['left', 'block', 'right'])
        {
            frame = WORLD_FRAMES[material + '_' + name];
            assert.ok(frame);
            assert.equal(slab[name], frame);
            assert.ok(slab.top >= frame.y && slab.top < frame.y + frame.h);
        }
    }
});

test('all atlas frames preserve their source crop aspect ratio within two percent', () =>
{
    let name;
    let frame;
    let ratio;

    for (name of Object.keys(WORLD_FRAMES))
    {
        frame = WORLD_FRAMES[name];
        ratio = frame.w * frame.source_h / (frame.h * frame.source_w);
        assert.ok(Math.abs(ratio - 1) <= 0.02, name + ' aspect ratio ' + ratio);
    }
});

test('flyer anchors follow a shared torso landmark through changing wing bounds', () =>
{
    let frame;
    let i;
    let p;
    let pose;

    p = parseParams();
    for (i = 1; i <= 4; i++)
    {
        frame = WORLD_FRAMES['flyer_' + i];
        pose = enemyPose({ kind: 'flyer', phase: 0, speed: 100, y: 0 }, (i - 0.5) * 0.11, p);
        assert.ok(frame.w * pose.scale >= 85 && frame.w * pose.scale <= 95);
        assert.ok(Math.abs(frame.source_x + frame.anchor_x * frame.source_w / frame.w - 230) < 0.02);
        assert.ok(Math.abs(frame.source_y + frame.anchor_y * frame.source_h / frame.h - 225) < 0.02);
    }
});
