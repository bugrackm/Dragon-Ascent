import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createFight, stepFight } from '../src/boss/fight.js';
import { chooseRigState, createRigPose, RIGS, sampleRig } from '../src/boss/rig.js';
import { parseParams } from '../src/params.js';
import { PROJECTILE_FRAMES } from '../src/boss-frames.js';
import { createRigPainter } from '../src/render/boss/rig.js';

const ATTACKS = [
    ['meander', 'fist', 96],
    ['meander', 'rock', 72],
    ['meander', 'ember', 72, 2],
    ['sailwing', 'wind', 72],
    ['sailwing', 'chain', 84],
    ['sailwing', 'spiral', 72, 2],
    ['thunderanvil', 'lightning', 96],
    ['thunderanvil', 'gear', 78],
    ['thunderanvil', 'bolt', 60, 2],
];

function warning(id, kind, phase = 1)
{
    let game;

    game = createFight('poses', parseParams(), 960, id);
    game.nextKind = kind === 'spiral' ? 'wind' : kind;
    game.boss.phase = phase;
    game.nextAttack = 1;
    return (stepFight(game));
}

function near(a, b)
{
    assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b);
}

test('all nine windups cover exactly the live warning and strike on boss_attack', () =>
{
    let id;
    let kind;
    let ticks;
    let phase;
    let game;
    let state;
    let pose;
    let event;
    let i;

    pose = createRigPose();
    for ([id, kind, ticks, phase] of ATTACKS)
    {
        game = warning(id, kind, phase);
        assert.equal(game.tick, game.attack.start);
        assert.equal(game.attack.launch - game.tick, ticks);
        assert.equal(chooseRigState(game).age, -1);
        for (i = 0; i < ticks; i++)
        {
            state = chooseRigState(game);
            assert.equal(state.clip, kind);
            assert.equal(state.stage, 'anticipation');
            near(state.age, i / ticks - 1);
            assert.equal(sampleRig(game, 0, true, pose), pose);
            assert.deepEqual(pose, sampleRig(game));
            game = stepFight(game);
        }
        assert.equal(chooseRigState(game).stage, 'strike');
        assert.equal(chooseRigState(game).age, 0);
        event = game.events[0];
        assert.equal(event.type, 'boss_attack');
        assert.equal(event.kind, kind);
    }
});

test('fist accelerates through the sweep, holds, then eases out to idle on either side', () =>
{
    let game;
    let start;
    let pose;
    let idle;

    game = warning('meander', 'fist');
    game.attack.fromLeft = true;
    start = game.attack.launch;
    game.tick = start;
    assert.equal(sampleRig(game).parts[0].angle, 110);
    game.tick += 9;
    near(sampleRig(game).parts[0].angle, 110 - 120 * 0.25);
    game.tick = start + 18;
    pose = sampleRig(game);
    assert.equal(pose.state.stage, 'hold');
    assert.equal(pose.parts[0].angle, -10);
    game.tick = start + 41;
    assert.deepEqual(sampleRig(game).parts, pose.parts);
    game.tick = start + 72;
    pose = sampleRig(game);
    idle = sampleRig({ ...game, attack: null });
    assert.equal(pose.state.stage, 'recovery');
    near(pose.parts[0].angle, -10 * 0.25 + idle.parts[0].angle * 0.75);
    game.tick = start + 102;
    assert.equal(chooseRigState(game).stage, 'idle');
    game.attack.fromLeft = false;
    game.tick = start;
    assert.equal(sampleRig(game).parts[1].angle, -110);
});

test('idle loops, breathing, wing beats and opposing shoulder gears are deterministic', () =>
{
    let game;
    let first;
    let pose;

    game = createFight('idle', parseParams());
    first = sampleRig(game);
    game.tick = 144;
    pose = sampleRig(game);
    assert.equal(pose.parts[2].scale_y, 1.02);
    assert.equal(pose.parts[0].angle, -6);
    game.tick = 288;
    assert.deepEqual(sampleRig(game).parts, first.parts);
    game = createFight('idle', parseParams(), 960, 'sailwing');
    first = sampleRig(game);
    game.tick = 96;
    pose = sampleRig(game);
    near(pose.parts[0].angle - first.parts[0].angle, 28);
    game.tick = 192;
    assert.deepEqual(sampleRig(game).parts, first.parts);
    game = createFight('idle', parseParams(), 960, 'thunderanvil');
    game.tick = 120;
    pose = sampleRig(game);
    assert.equal(pose.parts[3].angle, -108);
    assert.equal(pose.parts[4].angle, 108);
    assert.equal(sampleRig(game, 0, false).parts[3].angle, 0);
});

test('hits add a short recoil without resetting or mutating the attack', () =>
{
    let game;
    let before;
    let base;
    let recoil;

    game = warning('meander', 'rock');
    game.tick = game.attack.launch + 3;
    game.boss.hitTick = game.tick - 5;
    before = structuredClone(game);
    recoil = sampleRig(game);
    assert.deepEqual(game, before);
    assert.deepEqual(sampleRig(game), recoil);
    game.boss.hitTick = -100;
    base = sampleRig(game);
    assert.equal(recoil.state.stage, 'strike');
    assert.ok(recoil.parts[2].y < base.parts[2].y - 10);
    assert.ok(recoil.parts[0].angle > base.parts[0].angle + 4);
    game.boss.hitTick = game.tick - 20;
    assert.deepEqual(sampleRig(game).parts, base.parts);
});

test('a phase hit switches art at once, shudders for 0.6 s and preserves the launch', () =>
{
    let game;
    let state;

    game = warning('thunderanvil', 'gear');
    game.boss.hp = game.boss.maxHp / 2 + 1;
    game.shots.push({ x: game.boss.x, y: game.boss.y });
    assert.equal(chooseRigState(game).rage, false);
    game = stepFight(game);
    state = chooseRigState(game);
    assert.ok(state.rage && state.roar);
    assert.equal(state.phase, 0);
    game.tick += 14;
    assert.equal(sampleRig(game).shake, 0);
    game.tick += 57;
    assert.equal(chooseRigState(game).roar, true);
    game.tick++;
    state = chooseRigState(game);
    assert.equal(state.roar, false);
    assert.ok(state.rage && state.idle > state.time);
    assert.equal(state.stage, 'anticipation');
});

test('end clips finish on a frozen fight tick with distinct final poses', () =>
{
    let game;
    let pose;
    let result;

    game = warning('sailwing', 'wind');
    game.tick += 50;
    pose = sampleRig(game);
    for (result of ['victory', 'defeat'])
    {
        game.state = result;
        assert.equal(chooseRigState(game).ending, result);
        assert.deepEqual(sampleRig(game).parts, pose.parts);
        assert.notDeepEqual(sampleRig(game, 0.3).parts, pose.parts);
        assert.deepEqual(sampleRig(game, 1).parts, sampleRig(game, 0.72).parts);
    }
    assert.ok(sampleRig(game, 1).parts[2].y < 0);
    game.state = 'victory';
    assert.ok(sampleRig(game, 1).parts[2].y > 0);
});

test('rig frames, pivots, hierarchy and runtime mirrors fit the atlas budget', async () =>
{
    let id;
    let rig;
    let png;
    let part;
    let frame;
    let variant;
    let right;

    for ([id, rig] of Object.entries(RIGS))
    {
        png = await readFile(new URL('../assets/boss/rig-' + id + '.png', import.meta.url));
        assert.ok(png.length <= 350000);
        assert.equal(png.toString('ascii', 12, 16), 'IHDR');
        assert.equal(rig.parts[rig.root].parent, null);
        for (part of rig.parts)
        {
            if (part.parent)
                assert.equal(part.parent, rig.parts[rig.root].name);
            if (part.frame)
            {
                assert.equal(part.frame, 'gear');
                assert.ok(PROJECTILE_FRAMES[part.frame]);
                continue;
            }
            assert.equal(part.mirror, part.name === 'arm_left' || part.name === 'wing_left');
            for (variant of ['file', 'rage'])
            {
                frame = part[variant];
                assert.ok(frame.x >= 0 && frame.x + frame.w <= png.readUInt32BE(16));
                assert.ok(frame.y >= 0 && frame.y + frame.h <= png.readUInt32BE(20));
                assert.ok(frame.px >= 0 && frame.px < frame.w);
                assert.ok(frame.py >= 0 && frame.py < frame.h);
                if (part.mirror)
                {
                    right = rig.parts[1][variant];
                    assert.equal(frame.x, right.x);
                    assert.equal(frame.y, right.y);
                    assert.equal(frame.w, right.w);
                    assert.equal(frame.h, right.h);
                }
            }
        }
    }
});

test('the bolt arm follows the player until launch and then recoils from the locked angle', () =>
{
    let game;
    let left;
    let right;
    let launch;
    let recoil;

    game = warning('thunderanvil', 'bolt', 2);
    game.tick = game.attack.launch - 1;
    game.player.x = 24;
    left = sampleRig(game).parts[1].angle;
    game.player.x = 516;
    right = sampleRig(game).parts[1].angle;
    assert.ok(left > right + 30);
    game = stepFight(game);
    launch = sampleRig(game).parts[1].angle;
    near(launch, right);
    game.tick += 10;
    recoil = sampleRig(game).parts[1].angle;
    assert.ok(recoil < launch - 20);
    game.player.x = 24;
    near(sampleRig(game).parts[1].angle, recoil);
});

test('the attack side mirrors only the directed motion, leaving the idle blend intact', () =>
{
    let game;
    let idle;
    let left;
    let right;

    game = warning('sailwing', 'chain');
    idle = sampleRig({ ...game, attack: null });
    game.attack.direction = -1;
    assert.deepEqual(sampleRig(game).parts, idle.parts);
    game.tick = game.attack.launch;
    right = sampleRig(game);
    game.attack.direction = 1;
    left = sampleRig(game);
    near(left.parts[2].angle, -right.parts[2].angle);
    near(left.parts[0].angle, -right.parts[1].angle);
    assert.ok(left.parts[0].angle < -40);
});

test('the painter flips a shared arm, swaps to rage and flashes each part for seven ticks', () =>
{
    let game;
    let ctx;
    let draws;
    let flips;
    let paint;
    let arm;
    let tick;

    draws = [];
    flips = 0;
    ctx = {
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        fillRect() {},
        scale(x)
        {
            if (x < 0)
                flips++;
        },
        createRadialGradient()
        {
            return ({ addColorStop() {} });
        },
        drawImage(image, x, y)
        {
            draws.push([image, x, y]);
        },
    };
    game = createFight('paint', parseParams());
    paint = createRigPainter(ctx, 'rig', 'flash', 'gears');
    paint(game, true);
    assert.equal(flips, 1);
    assert.equal(draws.length, 3);
    arm = RIGS.meander.parts[0].file;
    assert.deepEqual(draws[0], ['rig', arm.x, arm.y]);
    assert.deepEqual(draws[0], draws[1]);
    arm = RIGS.meander.parts[0].rage;
    game.boss.phase = 2;
    game.boss.phaseTick = 0;
    game.boss.hitTick = 0;
    for (tick = 0; tick <= 7; tick++)
    {
        game.tick = tick;
        draws.length = 0;
        paint(game, true);
        assert.equal(draws.length, tick < 7 ? 6 : 3);
        assert.deepEqual(draws[0], ['rig', arm.x, arm.y]);
        if (tick < 7)
            assert.deepEqual(draws[1], ['flash', arm.x, arm.y]);
    }
});
