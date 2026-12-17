import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFight } from '../src/boss/fight.js';
import { bossDragonPose, dragonPose } from '../src/dragon.js';
import { createGame, stepGame } from '../src/game.js';
import { DEFAULTS as p, parseParams } from '../src/params.js';
import { createDust, stepDust } from '../src/render/dust.js';
import { PRAISE_DELAY } from '../src/tutorial.js';

const dt = p.rules.step;
const right = { right: true };

function start(params = p, mode = 'normal')
{
    let game;

    game = createGame('footsteps', params, params.rules.minViewHeight, mode);
    return (stepGame(game, { start: true }, dt));
}

function paint(dust, game, time = game.tick * dt)
{
    let pose;

    pose = dragonPose(game, game.params, time);
    stepDust(dust, game, pose, time, game.player.x, game.player.y);
    return (pose.frame);
}

test('grounded motion goes from standing to a 6–18 fps loop facing the velocity', () =>
{
    let game;
    let speed;
    let fps;
    let pose;
    let i;

    game = start();
    game.dragon.wing_open = 1;
    game.player.vx = 0.079 * p.maxSpeed;
    assert.equal(dragonPose(game, p, 1).frame, 'stand');
    for ([speed, fps] of [[0.08, 6], [-0.54, 12], [1, 18]])
    {
        game.player.vx = speed * p.maxSpeed;
        for (i = 0; i < 9; i++)
        {
            pose = dragonPose(game, p, i / fps);
            assert.equal(pose.frame, 'run_' + (i % 4 + 1));
            assert.equal(pose.facing, Math.sign(speed));
            assert.ok(Math.abs(pose.bob) <= 1.5);
            assert.deepEqual(dragonPose(game, p, i / fps), pose);
        }
        assert.equal(dragonPose(game, p, 0).bob, -1.5);
        assert.equal(dragonPose(game, p, 2 / fps).bob, 1.5);
    }
    game = stepGame(game, { use: true, right: true }, dt);
    assert.equal(dragonPose(game, p, dt).frame, 'rise_open');
});

test('the tutorial runs before the first jump and holds its pose during feedback', () =>
{
    let game;
    let pose;
    let i;

    game = start(p, 'tutorial');
    game = stepGame(game, { continue: true, lineReady: true }, dt);
    for (i = 0; i < 40 + Math.round(PRAISE_DELAY / dt) && game.tutorial.lesson.beat === 'practice'; i++)
        game = stepGame(game, right, dt);
    assert.equal(game.tutorial.lesson.beat, 'success');
    pose = dragonPose(game, p, game.tick * dt);
    assert.match(pose.frame, /^run_[1-4]$/);
    game = stepGame(game, right, dt);
    assert.deepEqual(dragonPose(game, p, game.tick * dt), pose);
});

test('only a grounded boss pose runs, free flight uses the hover poses', () =>
{
    let game;

    game = createFight('boss', p);
    game.player.vx = -p.maxSpeed;
    assert.match(bossDragonPose(game, 1 / 18).frame, /^hover_[1-5]$/);
    game.grounded = true;
    assert.equal(bossDragonPose(game, 1 / 18).frame, 'run_2');
    assert.equal(bossDragonPose(game, 1 / 18).facing, -1);
});

test('each contact emits once, drifting back and up before fading', () =>
{
    let game;
    let dust;
    let puff;
    let x;
    let y;
    let alpha;
    let count;

    game = start();
    dust = createDust();
    game.player.vx = p.maxSpeed;
    assert.equal(paint(dust, game), 'run_1');
    assert.equal(dust.next, 0);
    assert.equal(paint(dust, game, 1 / 18), 'run_2');
    count = dust.next;
    assert.ok(count > 0);
    puff = dust.pool[0];
    ({ x, y, alpha } = puff);
    paint(dust, game, 1.5 / 18);
    assert.equal(dust.next, count);
    assert.ok(puff.x < x && puff.y < y && puff.alpha < alpha);
    assert.equal(paint(dust, game, 2 / 18), 'run_3');
    assert.equal(dust.next, count * 2);
    assert.equal(paint(dust, game, 3 / 18), 'run_4');
    assert.equal(dust.next, count * 2);
    game.player.vx = 0;
    paint(dust, game, 2 / 18 + 0.351);
    for (puff of dust.pool)
        assert.equal(puff.alpha, 0);
});

test('ground kicks and first takeoff burst once even across skipped paints', () =>
{
    let game;
    let dust;
    let count;
    let launch_x;
    let i;

    game = start();
    dust = createDust();
    game.player.x = p.rules.width - p.rules.playerWidth / 2;
    game.player.vx = p.maxSpeed;
    game = stepGame(game, right, dt);
    assert.ok(game.kick);
    paint(dust, game);
    count = dust.next;
    assert.ok(count > 3);
    game = stepGame(game, { use: true }, dt);
    launch_x = game.player.x;
    for (i = 0; i < 10; i++)
        game = stepGame(game, {}, dt);
    paint(dust, game);
    assert.equal(dust.next, count * 2);
    assert.ok(Math.abs(dust.pool[count].x - launch_x) < p.rules.playerWidth / 2);
    assert.equal(dust.pool[count].ground, 0);
    paint(dust, game);
    game.player.x = p.rules.playerWidth / 2;
    game = stepGame(game, {}, dt);
    assert.equal(game.kick.tick, game.tick);
    paint(dust, game);
    assert.equal(dust.next, count * 2);
});

test('a slow paint catches both contacts and reversing through stand restarts the cycle', () =>
{
    let game;
    let dust;
    let i;

    game = start();
    dust = createDust();
    game.player.vx = -p.maxSpeed;
    assert.equal(paint(dust, game, 0.04), 'run_1');
    assert.equal(paint(dust, game, 0.14), 'run_3');
    assert.equal(dust.next, 6);
    assert.ok(dust.pool[0].drift > 0);
    for (i = 0; i < 20 && game.player.vx < -p.maxSpeed * 0.08; i++)
        game = stepGame(game, right, dt);
    assert.equal(paint(dust, game), 'stand');
    assert.equal(game.dragon.run_phase, 0);
    for (i = 0; i < 10 && game.player.vx < p.maxSpeed * 0.08; i++)
        game = stepGame(game, right, dt);
    assert.equal(paint(dust, game), 'run_1');
    assert.equal(game.facing, 1);
});

test('a long accelerating run reuses a bounded pool and resets on retry', () =>
{
    let game;
    let dust;
    let pool;
    let before;
    let i;

    game = start(parseParams('?duvar=0'));
    dust = createDust();
    pool = dust.pool.slice();
    for (i = 0; i < 1200; i++)
    {
        before = game.dragon.run_phase;
        game = stepGame(game, right, dt);
        assert.ok(game.dragon.run_phase >= before);
        assert.ok(game.dragon.run_phase - before <= 18 * dt + 1e-9);
        paint(dust, game);
    }
    assert.equal(dust.pool.length, pool.length);
    for (i = 0; i < pool.length; i++)
    {
        assert.equal(dust.pool[i], pool[i]);
        assert.ok(pool[i].start > 0);
    }
    paint(dust, start());
    for (i = 0; i < pool.length; i++)
    {
        assert.equal(pool[i].start, -Infinity);
        assert.equal(pool[i].alpha, 0);
    }
});
