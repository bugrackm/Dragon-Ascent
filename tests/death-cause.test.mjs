import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyDeath, createDeathHistory } from '../src/death-cause.js';
import { createGame, stepGame } from '../src/game.js';
import { parseParams } from '../src/params.js';
import { CRUMBLE_DELAY, VANISH_SOLID, VANISH_WARNING } from '../src/world/platforms.js';

const params = parseParams();
const dt = params.rules.step;
const gap = params.floorGap;

function cause(history, tick, y = 0)
{
    return (classifyDeath(history, tick, y, gap, dt));
}

test('enemy bumps outrank platform losses, which outrank a long fall', () =>
{
    let history;
    let kind;
    let with_enemy;

    history = createDeathHistory(-4 * gap);
    assert.equal(cause(createDeathHistory(0), 100), 'ember');
    assert.equal(cause(history, 100), 'fall');
    for (kind of ['crumble', 'vanish'])
        assert.equal(cause({ ...history, platform: { kind, tick: 99 } }, 100), kind);
    history = { ...history, platform: { kind: 'crumble', tick: 99 } };
    for (kind of ['flyer', 'bobber'])
    {
        with_enemy = { ...history, enemy: { kind, tick: 90 } };
        assert.equal(cause(with_enemy, 100), kind);
    }
    assert.deepEqual(history.peaks, [{ tick: 0, y: -4 * gap }]);
});

test('both timing windows include the boundary and a fall must span four floors', () =>
{
    let history;
    let slot;
    let kind;

    for (slot of ['enemy', 'platform'])
    {
        kind = 'flyer';
        if (slot === 'platform')
            kind = 'vanish';
        history = { ...createDeathHistory(0), [slot]: { kind, tick: 20 } };
        assert.equal(cause(history, 319), kind);
        assert.equal(cause(history, 320), kind);
        assert.equal(cause(history, 321), 'ember');
    }
    history = { ...createDeathHistory(-4 * gap, 20), peaks: [
        { tick: 20, y: -4 * gap }, { tick: 21, y: -4 * gap + 0.01 },
    ] };
    assert.equal(cause(history, 619), 'fall');
    assert.equal(cause(history, 620), 'fall');
    assert.equal(cause(history, 620, -0.01), 'ember');
    assert.equal(cause(history, 621), 'ember');
    assert.equal(cause(history, 621, 0.02), 'fall');
});

function startRun()
{
    return (stepGame(createGame('death-cause', params), { start: true }, dt));
}

function untilDeath(game)
{
    let i;

    for (i = 0; i < 2400 && game.state === 'running'; i++)
        game = stepGame(game, {}, dt);
    assert.equal(game.state, 'dead');
    return (game);
}

test('scripted collisions report the enemy kind when the player falls afterward', () =>
{
    let game;
    let kind;
    let bump;
    let dead;

    for (kind of ['flyer', 'bobber'])
    {
        game = startRun();
        game = { ...game, player: { ...game.player, x: 38, y: -30, vy: 200 }, tower: {
            ...game.tower, platforms: [], enemies: [{ kind, x: 38, y: -50, speed: 0, phase: 0 }],
        } };
        bump = stepGame(game, {}, dt);
        assert.equal(bump.state, 'running');
        assert.deepEqual(bump.events, [{ type: 'enemy_bump', kind }]);
        dead = untilDeath(bump);
        assert.deepEqual(dead.events, [{ type: 'death', floor: 0, cause: kind }]);
        assert.equal(dead.deathCause, kind);
        assert.deepEqual(untilDeath(stepGame(game, {}, dt)), dead);
    }
});

test('a disappearing platform counts when it was the support under the dragon', () =>
{
    let game;
    let platform;
    let type;
    let expected;
    let dead;

    for ([type, expected] of [['crumbling', 'crumble'], ['vanishing', 'vanish']])
    {
        game = startRun();
        platform = { type, index: 0, y: 0, x: 240, width: 60, phase: VANISH_SOLID + VANISH_WARNING - 10 * dt };
        game = { ...game, player: { ...game.player, y: -1, vy: 200 }, tower: {
            ...game.tower, enemies: [], platforms: [platform],
        } };
        dead = untilDeath(game);
        assert.equal(dead.deathCause, expected);
        assert.ok(dead.deathHistory.platform.tick < dead.tick);
        // Start outside the step, even though its transition still occurs on screen.
        dead = untilDeath({ ...game, player: { ...game.player, x: 110 }, tower: {
            ...game.tower, platforms: [{ ...platform, landedAt: 0 }],
        } });
        assert.equal(dead.deathCause, 'ember');
    }
});

test('landing on a different platform clears a recent crumble or vanish before death', () =>
{
    let game;
    let platform;
    let safe;
    let type;
    let expected;
    let tick;
    let dead;

    for ([type, expected] of [['crumbling', 'crumble'], ['vanishing', 'vanish']])
    {
        game = startRun();
        platform = {
            type, index: 0, backbone: false, y: 0, x: 240, width: 60, landedAt: 0,
            phase: VANISH_SOLID + VANISH_WARNING - CRUMBLE_DELAY,
        };
        safe = { ...platform, type: 'solid', backbone: true };
        game = { ...game, player: { ...game.player, y: -20, vy: 0 }, tower: {
            ...game.tower, enemies: [], platforms: [platform],
        }, deathHistory: { ...game.deathHistory, support: platform } };
        while (!game.deathHistory.platform && game.tick < 30)
            game = stepGame(game, {}, dt);
        assert.equal(game.deathHistory.platform?.kind, expected);
        tick = game.tick;
        game = stepGame({ ...game, player: { ...game.player, y: -1, vy: 200 },
            tower: { ...game.tower, platforms: [safe] } }, {}, dt);
        assert.equal(game.takeoff.tick, game.tick);
        dead = untilDeath({ ...game, tower: { ...game.tower, platforms: [] } });
        assert.ok((dead.tick - tick) * dt <= 2.5);
        assert.equal(dead.deathCause, 'ember');
    }
});

test('a four-floor drop uses the dragon altitude even when the score holds steady', () =>
{
    let game;
    let dead;

    game = startRun();
    game = { ...game, floor: 7, cameraY: -1400, player: { ...game.player, y: -1000, vy: 0 },
        tower: { ...game.tower, enemies: [], platforms: [] } };
    dead = untilDeath(game);
    assert.equal(dead.floor, 7);
    assert.equal(dead.deathCause, 'fall');
});

test('idle play attributes a slow death to the Ember and resets the cause on retry', () =>
{
    let dead;
    let retry;

    dead = untilDeath(startRun());
    assert.deepEqual(dead.events.at(-1), { type: 'death', floor: dead.floor, cause: 'ember' });
    retry = stepGame({ ...dead, deadTicks: Math.ceil(params.rules.retryDelay / dt) }, { start: true }, dt);
    assert.equal(retry.state, 'running');
    assert.equal(retry.deathCause, null);
    assert.deepEqual(retry.deathHistory, createDeathHistory(0));
});
