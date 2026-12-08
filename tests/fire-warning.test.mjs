import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createGame, stepGame } from '../src/game.js';
import { parseParams } from '../src/params.js';

const params = parseParams();
const dt = params.rules.step;

function startGame(seed)
{
    return (stepGame(createGame(seed, params), { start: true }, dt));
}

function fallingGame(distance, speed)
{
    let game;
    let y;

    game = startGame('falling');
    y = game.cameraY + game.viewHeight - distance + params.rules.playerHeight;
    return ({ ...game, player: { ...game.player, y, vy: speed }, tower: { ...game.tower, platforms: [] } });
}

test('a fast fall warns above the old bottom 20 percent band', function warnDuringFall()
{
    let next;

    next = stepGame(fallingGame(480, 1200), {}, dt);
    assert.equal(next.state, 'running');
    assert.ok(next.danger < 0.6);
    assert.ok(next.warning > 0 && next.warning < 1, `warning was ${next.warning}`);
});

test('the rising fire can trigger a warning even when the dragon is stationary', function warnDuringScroll()
{
    let game;
    let next;

    game = fallingGame(210, 0);
    game = {
        ...game, params: { ...params, scroll0: 300 },
        tick: Math.ceil(params.rules.scrollStartTime / dt),
        scroll: { ...game.scroll, speed: 300, target: 300 },
        dash: { direction: 1, endTick: Infinity },
    };
    next = stepGame(game, {}, dt);
    assert.equal(next.player.y, game.player.y);
    assert.ok(next.danger < 0.6);
    assert.ok(next.warning > 0 && next.warning < 1, `warning was ${next.warning}`);
});

test('a dragon on a high platform has no fire warning', function safePlatform()
{
    let game;
    let next;
    let platform;

    game = startGame('high-platform');
    platform = { index: 1, x: 200, y: -params.floorGap, width: 140, type: 'solid' };
    game = {
        ...game, cameraY: -700, player: { ...game.player, y: platform.y, vy: 0 },
        tower: { ...game.tower, platforms: [platform] },
    };
    next = stepGame(game, {}, dt);
    assert.equal(next.player.y, platform.y);
    assert.equal(next.takeoff.floor, platform.index);
    assert.equal(next.warning, 0);
});

test('the warning reaches full intensity before contact', function warnBeforeContact()
{
    let next;

    next = stepGame(fallingGame(120, 800), {}, dt);
    assert.equal(next.state, 'running');
    assert.ok(next.danger < 1);
    assert.equal(next.warning, 1);
});

test('a landing fades a full warning to the distance fallback', function fadeAfterLanding()
{
    const decay = 4;
    let game;
    let next;
    let platform;
    let steps;
    let i;
    let fallback;

    game = stepGame(fallingGame(120, 800), {}, dt);
    assert.equal(game.warning, 1);
    platform = { index: 1, x: 200, y: game.player.y, width: 140, type: 'solid' };
    game = { ...game, tower: { ...game.tower, platforms: [platform] } };
    next = stepGame(game, {}, dt);
    assert.equal(next.takeoff.floor, platform.index);
    assert.equal(next.player.y, game.player.y);
    assert.equal(next.cameraY, game.cameraY);
    assert.ok(next.warning >= game.warning - decay * dt, `landing warning was ${next.warning}`);
    assert.ok(next.warning < game.warning);

    steps = Math.floor(1 / (decay * dt));
    for (i = 1; i < steps; i++)
    {
        game = next;
        next = stepGame(game, {}, dt);
        assert.ok(next.warning + Number.EPSILON >= game.warning - decay * dt);
    }
    fallback = Math.max(0, (next.danger - params.rules.fireWarningDanger) / (1 - params.rules.fireWarningDanger));
    assert.equal(next.warning, fallback);
    assert.equal(params.rules.fireWarningDecay, decay);
});

test('the old distance warning still applies during a slow approach', function warnNearFire()
{
    let next;

    next = stepGame(fallingGame(96, 0), {}, dt);
    assert.ok(next.danger > 0.6);
    assert.equal(next.warning, (next.danger - 0.6) / 0.4);
});

function warningSequence(seed)
{
    let game;
    let warnings;

    game = startGame(seed);
    warnings = [game.warning];
    while (game.state === 'running')
    {
        game = stepGame(game, {}, dt);
        warnings.push(game.warning);
    }
    return (warnings);
}

test('seeded games produce the same warning sequence', function repeatSeededGame()
{
    let warnings;
    let i;

    warnings = warningSequence('repeat-warning');
    assert.deepEqual(warnings, warningSequence('repeat-warning'));
    assert.equal(warnings[0], 0);
    for (i = 0; i < warnings.length; i++)
        assert.ok(warnings[i] >= 0 && warnings[i] <= 1);
});
