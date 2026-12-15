import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PROJECTILE_FRAMES, WARDEN_FRAMES } from '../src/boss-frames.js';
import { createFight, stepFight } from '../src/boss/fight.js';
import { bossDragonPose } from '../src/dragon.js';
import { parseParams } from '../src/params.js';

test('boss atlases contain every named frame within their PNG bounds and size budget', async () =>
{
    let file;
    let frames;
    let names;
    let png;
    let width;
    let height;
    let name;
    let frame;

    for ([file, frames, names] of [
        ['wardens', WARDEN_FRAMES, [
            'meander_idle', 'meander_attack', 'meander_rage',
            'sailwing_idle', 'sailwing_attack', 'sailwing_rage',
            'thunderanvil_idle', 'thunderanvil_attack', 'thunderanvil_rage',
        ]],
        ['projectiles', PROJECTILE_FRAMES, [
            'fist', 'rock', 'ember', 'shard', 'chain', 'gear', 'bolt', 'lightning', 'fireball',
        ]],
    ])
    {
        png = await readFile(new URL(`../assets/boss/${file}.png`, import.meta.url));
        assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
        assert.equal(png.toString('ascii', 12, 16), 'IHDR');
        assert.ok(png.length <= 400_000, file);
        width = png.readUInt32BE(16);
        height = png.readUInt32BE(20);
        assert.deepEqual(Object.keys(frames).sort(), names.sort());
        for (name of names)
        {
            frame = frames[name];
            assert.ok(frame.x >= 0 && frame.y >= 0 && frame.w > 0 && frame.h > 0, name);
            assert.ok(frame.x + frame.w <= width && frame.y + frame.h <= height, name);
        }
    }
});

test('Warden idles share a height and hurt boxes fit their local frames', () =>
{
    let heights;
    let name;
    let frame;
    let hurt_box;

    heights = [WARDEN_FRAMES.meander_idle.h, WARDEN_FRAMES.sailwing_idle.h, WARDEN_FRAMES.thunderanvil_idle.h];
    assert.ok(Math.max(...heights) - Math.min(...heights) <= 1);
    for ([name, frame] of Object.entries(WARDEN_FRAMES))
    {
        hurt_box = frame.hurt_box;
        assert.ok(hurt_box.x >= 0 && hurt_box.y >= 0 && hurt_box.w > 0 && hurt_box.h > 0, name);
        assert.ok(hurt_box.x + hurt_box.w <= frame.w && hurt_box.y + hurt_box.h <= frame.h, name);
    }
});

test('boss hover loops all four wingbeats and bobs while stationary or moving slowly', () =>
{
    let game;
    let pose;
    let i;

    game = createFight('hover', parseParams());
    for (i = 0; i < 9; i++)
    {
        pose = bossDragonPose(game, i * 0.09);
        assert.equal(pose.frame, 'flap_' + (i % 4 + 1));
        assert.equal(pose.tilt, 0);
        assert.ok(Math.abs(pose.bob) <= 2.5);
    }
    assert.ok(bossDragonPose(game, 0.09).bob < 0);
    assert.ok(bossDragonPose(game, 0.27).bob > 0);
    game = stepFight(game, { dx: 0.25 });
    assert.equal(bossDragonPose(game, 0.09).frame, 'flap_2');
});

test('boss pose tilts with actual sideways travel and switches to glide while dashing', () =>
{
    let game;
    let left;
    let right;
    let dash;

    game = createFight('lean', parseParams());
    left = bossDragonPose(stepFight(game, { left: true }), 0.09);
    right = bossDragonPose(stepFight(game, { right: true }), 0.09);
    assert.equal(left.frame, 'soar');
    assert.equal(right.frame, 'soar');
    assert.ok(left.tilt < 0 && right.tilt > 0);
    assert.equal(right.bob, 0);
    dash = stepFight(game, { dash: true, right: true });
    assert.deepEqual(bossDragonPose(dash, 0.09), { frame: 'glide', tilt: 0, bob: 0 });
    dash.tick = dash.player.dashUntil;
    assert.equal(bossDragonPose(stepFight(dash), 0.09).frame, 'flap_2');
});
