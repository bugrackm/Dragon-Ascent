import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFight, stepFight } from '../src/boss/fight.js';
import { DEFAULTS, parseParams } from '../src/params.js';
import { stepPlayer } from '../src/physics.js';
import { dashState } from '../src/render/boss/dash.js';
import { loadSave } from '../src/save.js';

function checkGlide(params, factor)
{
    let dt;
    let vy;
    let player;
    let gravity;
    let next;

    dt = params.rules.step;
    assert.equal(params.fallGravityFactor, factor);
    for (vy of [-100, 0, 100])
    {
        player = { x: 270, y: 0, vx: 0, vy };
        gravity = params.gravity;
        if (vy > 0)
            gravity *= factor;
        next = stepPlayer(player, {}, [], params, dt).player;
        assert.equal(next.vy, vy + gravity * dt);
        assert.equal(next.y, next.vy * dt);
    }
}

function checkAcceleration(params, factor)
{
    let dt;
    let player;
    let next;

    dt = params.rules.step;
    assert.equal(params.accelFactor, factor);
    player = { x: 270, y: 0, vx: 100, vy: 0 };
    next = stepPlayer(player, { right: true }, [], params, dt).player;
    assert.equal(next.vx, 100 + params.accel * factor * dt);
    next = stepPlayer(player, { left: true }, [], params, dt).player;
    assert.equal(next.vx, 100 - (params.accel * factor + params.turnBoost) * dt);
    next = stepPlayer(player, {}, [], params, dt).player;
    assert.equal(next.vx, 100 - params.decel * dt);
    player.vx = params.maxSpeed - 1;
    next = stepPlayer(player, { right: true }, [], params, dt).player;
    assert.equal(next.vx, params.maxSpeed);
}

function checkDash(params, factor, ticks)
{
    let game;
    let next;

    assert.equal(params.dashRechargeFactor, factor);
    game = createFight('dash', params);
    game = stepFight(game, { dash: true });
    assert.equal(game.player.dashReady, 1 + ticks);
    assert.equal(dashState(game, true).progress, 0);
    next = stepFight(game);
    assert.equal(dashState(next, true).progress, 1 - (ticks - 1) / ticks);
    game.tick = ticks - 1;
    game = stepFight(game, { dash: true });
    assert.equal(game.player.dashReady, ticks + 1);
    assert.equal(dashState(game, true).ready, false);
    assert.equal(dashState(stepFight(game), true).ready, true);
    next = stepFight(game, { dash: true });
    assert.equal(next.player.dashReady, 1 + 2 * ticks);
}

test('default parameters keep the original gravity, acceleration and boss cooldown', () =>
{
    assert.equal(DEFAULTS.power, null);
    assert.equal(DEFAULTS.gravity, 3400);
    assert.equal(DEFAULTS.accel, 1500);
    assert.equal(DEFAULTS.maxSpeed, 560);
    checkGlide(DEFAULTS, 1);
    checkAcceleration(DEFAULTS, 1);
    checkDash(DEFAULTS, 1, 144);
});

test('only selected Legend Sema glides and only selected Legend Bora accelerates and recharges faster', () =>
{
    let save;
    let id;
    let stage;
    let params;
    let storm;

    save = loadSave();
    for (id of ['orhun', 'sema', 'bora'])
        save.dragons[id] = { unlocked: true, stage: 3, hatched: true };
    for (id of Object.keys(save.dragons))
    {
        save.dragon.selected = id;
        for (stage = 0; stage <= 3; stage++)
        {
            save.dragons[id].stage = stage;
            params = parseParams('', save);
            storm = id === 'bora' && stage === 3;
            checkGlide(params, id === 'sema' && stage === 3 ? 0.8 : 1);
            checkAcceleration(params, storm ? 1.25 : 1);
            checkDash(params, storm ? 1.3 : 1, storm ? 111 : 144);
        }
    }
});
