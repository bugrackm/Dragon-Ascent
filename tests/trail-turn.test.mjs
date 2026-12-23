import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTail, stepTail } from '../src/render/chain-tail.js';

const POSE = { frame: 'soar', facing: 1, tilt: 0, scale_x: 1, scale_y: 1 };
const PLACEMENT = { x: -40 };
const GAME = { seed: 'turn', params: { dragonStage: 3 } };

function run(fps, facing_at)
{
    let tail;
    let spots;
    let i;

    tail = createTail();
    spots = [];
    for (i = 0; i <= fps; i++)
        spots.push({ ...stepTail(tail, GAME, { ...POSE, facing: facing_at(i / fps) }, PLACEMENT, i / fps) });
    return (spots);
}

test('in straight flight the wake leaves from the tail, exactly where it always did', () =>
{
    let spot;

    for (spot of run(60, () => 1))
    {
        assert.ok(Math.abs(spot.x - -40 * 0.76) < 1e-9);
        assert.ok(Math.abs(spot.y - -40 * 0.16) < 1e-9);
    }
    for (spot of run(60, () => -1))
        assert.ok(Math.abs(spot.x - 40 * 0.76) < 1e-9);
});

test('a turn swings the tail through the body instead of teleporting it to the other side', () =>
{
    let fps;
    let spots;
    let i;
    let step;

    for (fps of [60, 120])
    {
        spots = run(fps, (time) => time < 0.5 ? 1 : -1);
        for (i = 1; i < spots.length; i++)
        {
            step = spots[i].x - spots[i - 1].x;
            assert.ok(step >= -1e-9, 'swings one way only');
            assert.ok(step < 12 * 60 / fps, 'jumped ' + step);
        }
        assert.ok(Math.abs(spots[Math.round(fps * 0.75)].x - 40 * 0.76) < 0.01, 'arrives within a quarter second');
    }
});

test('quick left-right taps never move it by more than a step, and a new run starts behind the dragon', () =>
{
    let spots;
    let i;
    let tail;
    let spot;

    spots = run(60, (time) => Math.floor(time / 0.07) % 2 ? -1 : 1);
    for (i = 1; i < spots.length; i++)
        assert.ok(Math.abs(spots[i].x - spots[i - 1].x) < 12);
    tail = createTail();
    stepTail(tail, GAME, POSE, PLACEMENT, 5);
    spot = stepTail(tail, { ...GAME, seed: 'next' }, { ...POSE, facing: -1 }, PLACEMENT, 0);
    assert.ok(Math.abs(spot.x - 40 * 0.76) < 1e-9);
});
