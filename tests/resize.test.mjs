import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createGame, resizeGame, stepGame } from '../src/game.js';
import { parseParams } from '../src/params.js';

const params = parseParams();
const dt = params.rules.step;
const idle = { left: false, right: false };
const start = { ...idle, start: true };

function gameNearFire()
{
    let game;
    let tick;

    game = stepGame(createGame('resize-0', params, 1080), start, dt);
    for (tick = 0; tick < 2007; tick++)
        game = stepGame(game, idle, dt);
    return (game);
}

test('shrinking a running view preserves the fire line and the next idle step', function shrinkNearFire()
{
    let game;
    let resized;
    let danger;

    game = gameNearFire();
    resized = resizeGame(game, 990);
    assert.equal(stepGame(game, idle, dt).state, 'running');
    assert.equal(stepGame(resized, idle, dt).state, 'running');
    assert.equal(resized.cameraY + resized.viewHeight, game.cameraY + game.viewHeight);
    danger = 1 - (game.cameraY + game.viewHeight - game.player.y + params.rules.playerHeight) / (resized.viewHeight / 2);
    assert.equal(resized.danger, danger);
});

test('growing a running view preserves the fire line', function growNearFire()
{
    let game;
    let resized;

    game = gameNearFire();
    resized = resizeGame(game, 1170);
    assert.equal(resized.cameraY + resized.viewHeight, game.cameraY + game.viewHeight);
});

test('resizing a running game refreshes the warning from the new distance', function resizeRunningWarning()
{
    let game;
    let resized;

    game = gameNearFire();
    resized = resizeGame(game, 990);
    assert.equal(game.state, 'running');
    assert.notEqual(resized.danger, game.danger);
    assert.equal(resized.warning, (resized.danger - 0.6) / 0.4);
});

test('resizing after death refreshes the warning from the new distance', function resizeDeadWarning()
{
    let game;
    let resized;

    game = gameNearFire();
    while (game.state === 'running')
        game = stepGame(game, idle, dt);
    resized = resizeGame(game, 1230);
    assert.equal(game.state, 'dead');
    assert.equal(game.warning, 1);
    assert.ok(resized.danger > 0.6 && resized.danger < 1);
    assert.equal(resized.warning, (resized.danger - 0.6) / 0.4);
});

test('shrinking the view still lets the camera follow a high player', function shrinkWhileFollowing()
{
    let game;
    let resized;
    let player_top;

    game = stepGame(createGame('resize-follow', params, 1080), start, dt);
    game = stepGame({ ...game, player: { ...game.player, y: -800 } }, idle, dt);
    resized = resizeGame(game, 990);
    player_top = resized.player.y - params.rules.playerHeight;
    assert.equal(resized.cameraY, player_top - params.rules.followScreenFraction * resized.viewHeight);
    assert.ok(resized.cameraY <= player_top);
    assert.ok(resized.player.y <= resized.cameraY + resized.viewHeight);
    assert.ok(resized.cameraY + resized.viewHeight < game.cameraY + game.viewHeight);
});
