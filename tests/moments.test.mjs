import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame } from '../src/game.js';
import { LANGUAGES, STRINGS } from '../src/i18n.js';
import { stepMoments } from '../src/moments.js';
import { parseParams } from '../src/params.js';
import { advance } from '../src/sim.js';
import { zoneEntryCamera, zoneId } from '../src/theme.js';
import { launch } from './launch.mjs';

const p = parseParams('');
const SECOND = Math.round(1 / p.rules.step);

function watch(game, seconds, changes)
{
    return (stepMoments({ ...game, tick: game.tick + Math.round(seconds * SECOND), events: [], ...changes }));
}

function types(game)
{
    return (game.events.map(({ type }) => type));
}

test('crossing into a zone announces it once, with the zone the sky shows', () =>
{
    let game;
    let opening;
    let zone;

    game = watch(launch('moments', p), 0, {});
    opening = game.moments.openingY;
    for (zone = 1; zone <= 3; zone++)
    {
        game = watch(game, 1, { cameraY: zoneEntryCamera(zone, opening, p) + 5 });
        assert.deepEqual(game.events, []);
        game = watch(game, 1, { cameraY: zoneEntryCamera(zone, opening, p) - 1 });
        assert.deepEqual(game.events, [{ type: 'zone_enter', zone }]);
        assert.deepEqual(game.moments.arrival, { zone, tick: game.tick });
        game = watch(game, 1, {});
        assert.deepEqual(game.events, []);
    }
});

test('a run that opens in a later zone does not announce it', () =>
{
    let game;

    game = watch(launch('preview', parseParams('?bolge=3')), 0, {});
    assert.deepEqual(game.events, []);
    assert.equal(game.moments.zone, 3);
});

test('leaving the Kor quickly from right above it is an escape; drifting away or staying close is not', () =>
{
    let start;
    let game;

    start = watch(launch('escape', p), 0, { danger: 0.9 });
    assert.deepEqual(types(watch(start, 0.5, { danger: 0.6 })), []);
    game = watch(start, 0.8, { danger: 0.4 });
    assert.deepEqual(types(game), ['escape']);
    assert.deepEqual(game.moments.escape, { tick: game.tick, x: game.player.x, y: game.player.y });
    assert.deepEqual(types(watch(game, 0.1, { danger: 0.3 })), []);
    assert.deepEqual(types(watch(start, 2, { danger: 0.4 })), []);
    game = watch(launch('escape', p), 0, { danger: 0.7 });
    assert.deepEqual(types(watch(game, 0.3, { danger: 0.1 })), []);
});

test('escapes rest for six seconds and death is never one', () =>
{
    let game;

    game = watch(launch('escape', p), 0, { danger: 1 });
    game = watch(game, 0.5, { danger: 0.2 });
    game = watch(game, 1, { danger: 1 });
    game = watch(game, 0.5, { danger: 0.2 });
    assert.deepEqual(types(game), []);
    game = watch(game, 5, { danger: 1 });
    assert.deepEqual(types(watch(game, 0.5, { danger: 0.2, state: 'dead' })), []);
    assert.deepEqual(types(watch(game, 0.5, { danger: 0.2 })), ['escape']);
});

test('moments reach the frame events, and neither the tutorial nor the ground creates any', () =>
{
    let game;
    let next;

    game = launch('events', p);
    game = watch(game, 0, { danger: 0.9 });
    next = advance({ ...game, cameraY: game.cameraY - 101 * p.floorGap,
        player: { ...game.player, y: game.player.y - 101 * p.floorGap } }, p.rules.step, {});
    assert.ok(next.events.some(({ type, zone }) => type === 'zone_enter' && zone === 1));
    game = createGame('ground', p);
    assert.equal(stepMoments(game), game);
    game = { ...launch('lesson', p), tutorial: {} };
    assert.equal(stepMoments(game), game);
});

test('every zone that can be entered has a people line in both languages', () =>
{
    let lang;
    let zone;

    for (lang of LANGUAGES)
    {
        for (zone = 1; zone <= 16; zone++)
            assert.ok(STRINGS[lang]['moment.' + zoneId(zone)], lang + ' ' + zone);
    }
});
