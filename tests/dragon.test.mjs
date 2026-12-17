import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { launch } from './launch.mjs';
import { dragonPose, dragonSpritePlacement } from '../src/dragon.js';
import { DRAGON_FOOT_SPAN_EMERALD, DRAGON_FRAMES_EMERALD } from '../src/dragon-frames-emerald.js';
import { DRAGON_SKINS, DRAGON_STAGES } from '../src/dragon-skins.js';
import { createGame, stepGame } from '../src/game.js';
import { parseParams, wingThreshold } from '../src/params.js';

function checkFrame(game, frame, time = game.tick * game.params.rules.step)
{
    let pose;

    pose = dragonPose(game, game.params, time);
    assert.equal(pose.frame, frame);
    assert.ok(Object.hasOwn(DRAGON_FRAMES_EMERALD, pose.frame));
    assert.ok(DRAGON_FRAMES_EMERALD[pose.frame].foot_y > 0);
}

test('ready, rise, apex and fall use the corresponding atlas frames', () =>
{
    let p;
    let game;
    let band;

    p = parseParams();
    game = createGame('phases', p);
    band = p.rules.apexBand;
    checkFrame(game, 'stand');
    game = stepGame(game, { start: true }, p.rules.step);
    checkFrame(game, 'stand');
    game = stepGame(game, { use: true }, p.rules.step);
    checkFrame(game, 'rise_folded');
    game.player.vy = -band;
    checkFrame(game, 'apex_folded');
    game.player.vy = band;
    checkFrame(game, 'apex_folded');
    game.player.vy = band + 1;
    checkFrame(game, 'fall_folded');

    game.dragon.wing_open = 0.5;
    game.player.vy = -band - 1;
    checkFrame(game, 'rise_open');
    game.player.vy = -band;
    checkFrame(game, 'apex_open');
    game.player.vy = band;
    checkFrame(game, 'apex_open');
    game.player.vy = band + 1;
    checkFrame(game, 'fall_open');
});

test('wings ease open at the tuned threshold and close below it', () =>
{
    let p;
    let game;
    let threshold;
    let opening;

    p = parseParams('?taban=1200&katsayi=5');
    threshold = wingThreshold(p);
    game = launch('easing', p);
    while (game.dragon.wing_open < 0.5)
    {
        checkFrame(game, 'rise_folded');
        game.player.vx = -threshold + p.accel * p.rules.step;
        game = stepGame(game, { left: true }, p.rules.step);
        assert.equal(game.player.vx, -threshold);
        assert.ok(game.dragon.wing_open > 0);
        assert.ok(game.tick < 12);
    }
    checkFrame(game, 'rise_open');

    while (game.dragon.wing_open >= 0.5)
    {
        opening = game.dragon.wing_open;
        game.player.vx = 0;
        game = stepGame(game, {}, p.rules.step);
        assert.ok(game.dragon.wing_open > 0 && game.dragon.wing_open < opening);
    }
    checkFrame(game, 'rise_folded');
});

test('glide requires open wings, 95 percent speed and a non-rising phase', () =>
{
    let p;
    let game;
    let glide_speed;

    p = parseParams();
    game = launch('glide', p);
    glide_speed = 0.95 * p.maxSpeed;
    game.player.vx = -glide_speed;
    game.dragon.wing_open = 1;
    checkFrame(game, 'rise_open');
    game.player.vy = 0;
    game.player.vx = 1 - glide_speed;
    checkFrame(game, 'apex_open');
    game.player.vx = -glide_speed;
    checkFrame(game, 'glide');
    game.player.vy = p.rules.apexBand + 1;
    checkFrame(game, 'glide');
    game.dragon.wing_open = 0.49;
    checkFrame(game, 'fall_folded');
});

test('a boost cycles through four flap frames until its timer expires', () =>
{
    let p;
    let game;
    let platform;
    let start_time;
    let sample_time;
    let frames;
    let index;

    p = parseParams();
    game = launch('boost-poses', p);
    game.tick = 1200;
    platform = {
        type: 'solid', x: 0, y: 0, width: p.rules.width, index: 0,
        pickup: { kind: 'boost', offset: game.player.x, y: -30, size: p.rules.boostSize },
    };
    game.tower = { ...game.tower, platforms: [platform], enemies: [] };
    game = stepGame(game, {}, p.rules.step);
    assert.equal(game.player.boostLeft, p.boost[1]);
    start_time = game.tick * p.rules.step;
    frames = ['flap_1', 'flap_2', 'flap_3', 'flap_4', 'flap_1'];
    checkFrame(game, 'flap_1', start_time - p.rules.step);
    for (index = 0; index < frames.length; index++)
    {
        sample_time = start_time + index * 0.09;
        while (game.tick * p.rules.step < sample_time)
            game = stepGame(game, {}, p.rules.step);
        checkFrame(game, frames[index], sample_time);
    }
    while (game.player.boostLeft > 0)
        game = stepGame(game, {}, p.rules.step);
    checkFrame(game, 'rise_folded');
});

test('using wings plays three flap frames, then soars until half a second', () =>
{
    let p;
    let game;
    let start_time;

    p = parseParams('?esya=wings');
    game = launch('wings-poses', p);
    game.tick = 1200;
    game = stepGame(game, { use: true }, p.rules.step);
    start_time = game.flap.tick * p.rules.step;
    checkFrame(game, 'flap_1', start_time);
    checkFrame(game, 'flap_1', start_time + 0.089);
    checkFrame(game, 'flap_2', start_time + 0.09);
    checkFrame(game, 'flap_3', start_time + 0.18);
    checkFrame(game, 'flap_3', start_time + 0.269);
    checkFrame(game, 'soar', start_time + 0.27);
    checkFrame(game, 'soar', start_time + 0.499);
    checkFrame(game, 'rise_folded', start_time + 0.5);
});

test('death, dash, wings, boost and speed glide take priority in that order', () =>
{
    let p;
    let game;
    let start_time;

    p = parseParams();
    game = launch('actions', p);
    start_time = game.tick * p.rules.step;
    game.player.vy = 0;
    game.player.vx = p.maxSpeed;
    game.dragon.wing_open = 1;
    game.kick = { tick: game.tick };
    game.player.boostLeft = p.boost[1];
    game.flap = { tick: game.tick };
    game.dash = {};
    game.state = 'dead';
    checkFrame(game, 'fall_folded');
    game.state = 'running';
    checkFrame(game, 'glide');
    game.dash = null;
    game.state = 'dead';
    checkFrame(game, 'fall_folded');
    game.state = 'running';
    checkFrame(game, 'flap_1');
    checkFrame(game, 'soar', start_time + 0.4);
    game.dash = {};
    checkFrame(game, 'glide', start_time + 0.5);
    game.dash = null;
    checkFrame(game, 'flap_2', start_time + 0.5);
    game.player.boostLeft = 0;
    checkFrame(game, 'glide', start_time + 0.5);
    game.player.vx = 0;
    game.facing = -1;
    checkFrame(game, 'apex_open', start_time + 0.5);
    assert.equal(dragonPose(game, p, start_time + 0.5).facing, -1);
});

test('takeoff, tilt, immunity and death produce deterministic transforms', () =>
{
    let p;
    let game;
    let takeoff_time;
    let pose;

    p = parseParams();
    game = launch('transforms', p);
    game.takeoff.tick = 120;
    takeoff_time = game.takeoff.tick * p.rules.step;
    pose = dragonPose(game, p, takeoff_time - p.rules.step);
    assert.deepEqual(pose, dragonPose(game, p, takeoff_time));
    assert.deepEqual([pose.scale_x, pose.scale_y], [1.08, 0.92]);
    assert.equal(pose.tilt, -Math.PI / 30);

    pose = dragonPose(game, p, takeoff_time + 0.061);
    assert.ok(pose.scale_x < 1 && pose.scale_y > 1);
    pose = dragonPose(game, p, takeoff_time + 0.161);
    assert.deepEqual([pose.scale_x, pose.scale_y], [1, 1]);
    game.player.vy = p.jumpBase;
    assert.equal(dragonPose(game, p, takeoff_time).tilt, Math.PI / 30);

    game.immuneUntil = game.tick + 1;
    pose = dragonPose(game, p, takeoff_time);
    assert.equal(pose.alpha, 0.55);
    assert.equal(dragonPose(game, p, takeoff_time + 0.07).alpha, 1);
    assert.deepEqual(pose, dragonPose(game, p, takeoff_time));

    game.state = 'dead';
    pose = dragonPose(game, p, takeoff_time);
    game.deadTicks = 72;
    assert.ok(dragonPose(game, p, takeoff_time).tilt > pose.tilt);
    assert.equal(dragonPose(game, p, takeoff_time).alpha, 0.6);
});

async function checkAtlas(skin)
{
    let png;
    let width;
    let height;
    let names;
    let name;
    let frame;
    let index;

    png = await readFile(new URL(`../${skin.atlas}`, import.meta.url));
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    width = png.readUInt32BE(16);
    height = png.readUInt32BE(20);
    assert.ok(width <= 4096 && height <= 4096, skin.atlas);
    assert.ok(skin.foot_span > 0, skin.atlas);
    names = ['stand', 'stand_wings', 'glide', 'rise_folded', 'apex_folded', 'fall_folded',
        'rise_open', 'apex_open', 'fall_open', 'flap_1', 'flap_2', 'flap_3', 'flap_4', 'soar',
        'run_1', 'run_2', 'run_3', 'run_4', 'hover_1', 'hover_2', 'hover_3', 'hover_4', 'hover_5'];
    assert.equal(Object.keys(skin.frames).length, names.length, skin.atlas);
    for (index = 0; index < names.length; index++)
    {
        name = names[index];
        assert.ok(Object.hasOwn(skin.frames, name), `${skin.atlas} ${name}`);
        frame = skin.frames[name];
        assert.ok(frame.x >= 0 && frame.y >= 0 && frame.w > 0 && frame.h > 0, name);
        assert.ok(frame.x + frame.w <= width && frame.y + frame.h <= height, name);
        assert.ok(frame.anchor_x > 0 && frame.anchor_x < frame.w, name);
        assert.ok(Number.isFinite(frame.foot_y) && frame.foot_y > 0, name);
        if (name.startsWith('run_'))
            assert.equal(frame.h - frame.foot_y, skin.frames.stand.h - skin.frames.stand.foot_y, name);
    }
}

test('all four stages have every pose and valid anchors in their atlases', async () =>
{
    let stage;

    assert.equal(DRAGON_STAGES.length, 4);
    for (stage = 0; stage < DRAGON_STAGES.length; stage++)
        await checkAtlas(DRAGON_STAGES[stage]);
});

test('standing sprites grow by stage around the same feet line and hitbox', () =>
{
    let adult;
    let adult_height;
    let rules;
    let expected;
    let stage;
    let skin;
    let stand;
    let placement;
    let height_ratio;
    let stage_rules;

    adult = DRAGON_STAGES[3];
    assert.equal(adult, DRAGON_SKINS.emerald);
    assert.deepEqual(adult, {
        atlas: 'assets/dragon/emerald.png',
        frames: DRAGON_FRAMES_EMERALD,
        foot_span: DRAGON_FOOT_SPAN_EMERALD,
        draw_scale: 1.15,
    });
    rules = parseParams().rules;
    adult_height = dragonSpritePlacement(adult.frames.stand, adult, rules.playerWidth).h;
    expected = [0.78, 0.88, 0.95];
    for (stage = 0; stage < expected.length; stage++)
    {
        skin = DRAGON_STAGES[stage];
        stand = skin.frames.stand;
        placement = dragonSpritePlacement(stand, skin, rules.playerWidth);
        height_ratio = placement.h / adult_height;
        assert.ok(Math.abs(height_ratio - expected[stage]) < 0.01, `stage ${stage}: ${height_ratio}`);
        assert.ok(skin.draw_scale < DRAGON_STAGES[stage + 1].draw_scale);
        assert.ok(Math.abs(placement.y + stand.foot_y * placement.h / stand.h) < 1e-9);
        stage_rules = parseParams(`?evre=${stage}`).rules;
        assert.deepEqual(stage_rules, { ...rules, fireAura: rules.fireAura * [0.7, 0.8, 0.9][stage] });
    }
});

test('every frame is 15 percent larger around the hitbox centre and feet line', () =>
{
    let skin;
    let width;
    let scale;
    let names;
    let index;
    let name;
    let frame;
    let placement;
    let foot_y;
    let x;
    let feet;

    skin = DRAGON_SKINS.emerald;
    width = parseParams().rules.playerWidth;
    scale = (width / DRAGON_FOOT_SPAN_EMERALD) * 1.15;
    x = 141;
    feet = 212;
    names = Object.keys(DRAGON_FRAMES_EMERALD);
    for (index = 0; index < names.length; index++)
    {
        name = names[index];
        frame = DRAGON_FRAMES_EMERALD[name];
        placement = dragonSpritePlacement(frame, skin, width);
        assert.equal(placement.w, frame.w * scale, name);
        assert.equal(placement.h, frame.h * scale, name);
        assert.equal(x + (placement.x + frame.anchor_x * scale), x, name);
        foot_y = feet + (placement.y + frame.foot_y * scale);
        assert.equal(foot_y, feet, name);
        if (name === 'flap_3')
            assert.ok(feet + placement.y + placement.h > foot_y);
    }
});

test('the wing threshold comes from the jump tuning', () =>
{
    let p;

    p = parseParams();
    assert.equal(wingThreshold(p), p.jumpBase / p.k);
    assert.equal(wingThreshold(parseParams('?taban=1200&katsayi=5')), 240);
    assert.equal(wingThreshold(parseParams('?taban=1500&katsayi=5')), 300);
    assert.equal(wingThreshold(parseParams('?katsayi=0')), Infinity);
    assert.equal(wingThreshold(parseParams('?tavan=400')), Infinity);
});

test('emerald is the default skin and unknown skins fall back to it', () =>
{
    assert.equal(parseParams().skin, 'emerald');
    assert.equal(parseParams('?skin=emerald').skin, 'emerald');
    assert.equal(parseParams('?skin=jade').skin, 'emerald');
    assert.equal(parseParams('?skin=constructor').skin, 'emerald');
});

test('evre accepts stages zero through three and falls back to three', () =>
{
    let stage;
    let value;

    assert.equal(parseParams().dragonStage, 3);
    for (stage = 0; stage < 4; stage++)
        assert.equal(parseParams(`?evre=${stage}`).dragonStage, stage);
    for (value of ['', '-1', '4', '1.5', '01', '0x1', 'true', 'constructor', '%202', '2%0A'])
        assert.equal(parseParams(`?evre=${value}`).dragonStage, 3, value);
    assert.equal(parseParams('?evre=3&skin=emerald').skin, 'emerald');
});
