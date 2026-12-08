import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, stepGame } from '../src/game.js';
import { floorAtHeight, stageAt } from '../src/height.js';
import { parseParams } from '../src/params.js';
import { schedulePickup } from '../src/world/pickups.js';

test('height stages include their lower boundary and the final stage stays active', () =>
{
    let heights;

    heights = [600, 3000, 6000];
    assert.equal(stageAt(0, []), -1);
    assert.equal(stageAt(599.9, heights), -1);
    assert.equal(stageAt(600, heights), 0);
    assert.equal(stageAt(2999.9, heights), 0);
    assert.equal(stageAt(3000, heights), 1);
    assert.equal(stageAt(9000, heights), 2);
});

test('the first available floor reaches the same height even for fractional gaps', () =>
{
    let floor;

    for (const gap of [60, 120, 137.5, 150, 200])
    {
        floor = floorAtHeight(6120, gap);
        assert.ok((floor - 1) * gap < 6120);
        assert.ok(floor * gap >= 6120);
    }
});

test('pickup intervals measure default-gap floors and round to an available platform', () =>
{
    let p;
    let distance;
    let slot;
    let seed;

    for (const gap of [60, 120, 150, 200])
    {
        p = parseParams(`?kat=${gap}&pickup=10`);
        for (seed = 1; seed < 200; seed++)
        {
            slot = schedulePickup(seed, 9, p);
            distance = (slot.index - 9) * gap;
            assert.ok(distance >= 1050 && distance <= 1950);
        }
        p = parseParams(`?kat=${gap}&pickup=1`);
        assert.ok(schedulePickup(1, 0, p).index >= 1);
    }
});

test('the same takeoff speeds cross the big-jump sound threshold at both gaps', () =>
{
    let p;
    let game;
    let jump;

    for (const gap of [120, 150])
    {
        p = parseParams(`?kat=${gap}&taban=1600`);
        game = stepGame(createGame('jump', p), { start: true }, p.rules.step);
        [jump] = game.events;
        assert.ok(jump.floorsGained * gap >= 360 && jump.floorsGained * gap < 450);
        assert.equal(game.events[1].type, 'jump_big');
        p = parseParams(`?kat=${gap}&taban=1550`);
        game = stepGame(createGame('jump', p), { start: true }, p.rules.step);
        assert.equal(game.events.length, 1);
        assert.equal(game.events[0].type, 'jump');
    }
});
