import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlow, transition } from '../src/app-flow.js';
import { stepGame } from '../src/game.js';
import { DEFAULTS, parseParams } from '../src/params.js';
import { loadSave } from '../src/save.js';
import { enemyInteractions } from '../src/world/enemies.js';
import { CRUMBLE_DELAY, CRUMBLE_FALL, platformState } from '../src/world/platforms.js';
import { platformPose } from '../src/world-sprites.js';
import { launch } from './launch.mjs';

function checkBump(params, active)
{
    let player;
    let enemy;
    let hit;

    player = { x: 200, y: 100, vx: 123, vy: -456, boostLeft: 1 };
    enemy = { kind: 'bobber', x: 201, y: 80, phase: 0 };
    hit = enemyInteractions([enemy], player, false, 0, 0, params.rules.step, params);
    assert.equal(hit.player.vx, active ? player.vx : -params.rules.enemyKnockX);
    assert.equal(hit.player.vy, active ? player.vy : params.rules.enemyKnockY);
    assert.equal(hit.player.boostLeft, 0);
    assert.equal(hit.immuneUntil, 120);
    assert.deepEqual(hit.events, [{ type: 'enemy_bump', kind: 'bobber' }]);
}

function checkCrumble(params, active)
{
    let game;
    let platform;
    let dt;
    let collapse;

    dt = params.rules.step;
    game = launch('stone', params);
    game.player = { x: 270, y: -121, vx: 0, vy: 180, boostLeft: 0 };
    game.tower.platforms = [{ type: 'crumbling', index: 1, x: 200, y: -120, width: 140, backbone: false }];
    game = stepGame(game, {}, dt);
    platform = game.tower.platforms[0];
    collapse = game.tick * dt + CRUMBLE_DELAY * (active ? 1.6 : 1);
    assert.equal(platformState(platform, collapse - 0.001), 'shaking');
    assert.equal(platformState(platform, collapse), 'falling');
    assert.ok(platformPose(platform, collapse).dip < 1e-9);
    assert.equal(platformState(platform, collapse + CRUMBLE_FALL), 'gone');
    while (game.tick * dt < collapse)
        game = stepGame(game, {}, dt);
    assert.ok(game.events.some(event => event.type === 'crumble'));
    assert.equal(game.deathHistory.platform.tick, game.tick);
}

test('only Legend Orhun resists knockback and delays crumbling by 60 percent', () =>
{
    let id;
    let stage;
    let params;
    let active;

    assert.equal(DEFAULTS.power, null);
    for (id of ['zeryn', 'orhun', 'sema', 'bora'])
    {
        for (stage = 0; stage <= 3; stage++)
        {
            active = id === 'orhun' && stage === 3;
            params = parseParams('?soy=' + id + '&evre=' + stage);
            assert.equal(params.power === 'stoneScale', active);
            checkBump(params, active);
            checkCrumble(params, active);
        }
    }
});

test('tutorial uses Zeryn and restores Legend Orhun on finish or exit', () =>
{
    let save;
    let flow;
    let normal;

    save = loadSave();
    save.dragon.selected = 'orhun';
    save.dragons.orhun = { stage: 3, unlocked: true, hatched: true };
    save.progress.introSeen = true;
    save.progress.tutorialDone = true;
    flow = transition(transition(createFlow('', save, 'tr', 'practice'), 'settings'), 'tutorial');
    assert.equal(flow.game.params.species, 'zeryn');
    assert.equal(flow.game.params.dragonStage, 0);
    assert.equal(flow.game.params.power, null);
    normal = stepGame(flow.game, { skip: true }, flow.game.params.rules.step);
    assert.equal(normal.params.power, 'stoneScale');
    assert.equal(transition(transition(flow, 'pause'), 'menu', 'exit').game.params.power, 'stoneScale');
});
