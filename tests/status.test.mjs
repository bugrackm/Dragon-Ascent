import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createGame } from '../src/game.js';
import { parseParams } from '../src/params.js';
import { statusText } from '../src/status.js';

const params = parseParams();
const game = createGame('status', params);
const retry_ticks = Math.ceil(params.rules.retryDelay / params.rules.step);
const dead = { ...game, state: 'dead', floor: 7, best: 12 };

test('death status shows the retry prompt at and after the retry boundary', () =>
{
    assert.deepEqual(statusText(dead, false), {
        heading: 'Floor 7',
        subheading: 'Best floor 12 this session',
    });
    assert.equal(statusText({ ...dead, deadTicks: retry_ticks - 1 }, false).heading, 'Floor 7');
    assert.deepEqual(statusText({ ...dead, deadTicks: retry_ticks }, false), {
        heading: 'Floor 7 — tap to retry',
        subheading: 'Best floor 12 this session',
    });
    assert.equal(statusText({ ...dead, deadTicks: retry_ticks + 1 }, false).heading, 'Floor 7 — tap to retry');
});

test('start status keeps the movement and start instructions', () =>
{
    assert.deepEqual(statusText(game, false), {
        heading: 'Hold left / right side to move',
        subheading: 'Tap to start',
    });
});

test('pause status keeps the continue prompt and takes precedence over death', () =>
{
    assert.deepEqual(statusText({ ...dead, deadTicks: retry_ticks }, true), {
        heading: 'Tap to continue',
        subheading: '',
    });
});
