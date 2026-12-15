import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PROJECTILE_FRAMES, WARDEN_FRAMES } from '../src/boss-frames.js';
import { createFight, SPEED, stepFight } from '../src/boss/fight.js';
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
    assert.equal(left.frame, 'flap_2');
    assert.equal(right.frame, left.frame);
    assert.ok(left.tilt < 0 && right.tilt > 0);
    assert.ok(Math.abs(right.bob) < 1);
    dash = stepFight(game, { dash: true, right: true });
    assert.deepEqual(bossDragonPose(dash, 0.09), { frame: 'glide', tilt: 0, bob: 0 });
    while (dash.tick < dash.player.dashUntil)
        dash = stepFight(dash);
    assert.equal(bossDragonPose(dash, dash.tick * game.params.rules.step).frame, 'flap_3');
});

function wingChanges(speed)
{
    let game;
    let dt;
    let frames;
    let previous;
    let changes;
    let pose;

    game = createFight('wings', parseParams());
    dt = game.params.rules.step;
    frames = new Set();
    changes = 0;
    previous = bossDragonPose(game, 0).frame;
    while (game.tick * dt < 0.5)
    {
        game = stepFight(game, { dx: speed * dt });
        pose = bossDragonPose(game, game.tick * dt);
        assert.match(pose.frame, /^flap_[1-4]$/);
        frames.add(pose.frame);
        if (pose.frame !== previous)
            changes++;
        previous = pose.frame;
    }
    assert.equal(frames.size, 4);
    return (changes);
}

test('sideways wingbeats accelerate from hover to 1.6 times the rate at full speed', () =>
{
    assert.equal(wingChanges(100), 5);
    assert.equal(wingChanges(-270), 7);
    assert.equal(wingChanges(SPEED), 8);
});

test('crossing hover speed or reversing only advances the current tick of the wingbeat', () =>
{
    let game;
    let dt;
    let speed;
    let phase;
    let pose;

    game = createFight('threshold', parseParams());
    dt = game.params.rules.step;
    while (game.tick < 120)
        game = stepFight(game);
    phase = 1;
    for (speed of [99, 101, 270, SPEED, -SPEED, -101, -99, 0])
    {
        game = stepFight(game, { dx: speed * dt });
        phase += dt * (1 + 0.6 * Math.max(0, Math.abs(speed) - 100) / (SPEED - 100));
        pose = bossDragonPose(game, game.tick * dt);
        assert.equal(pose.frame, 'flap_' + (1 + Math.floor(phase / 0.09) % 4));
        assert.ok(Math.abs(game.player.flap_phase - phase) < 1e-9);
    }
});
