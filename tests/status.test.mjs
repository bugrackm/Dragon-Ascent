import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { createGame } from '../src/game.js';
import { parseParams } from '../src/params.js';
import { canRetry, deathCause } from '../src/status.js';

const params = parseParams();
const game = createGame('status', params);
const retry_ticks = Math.ceil(params.rules.retryDelay / params.rules.step);
const dead = { ...game, state: 'dead', floor: 7, best: 12 };

test('speech is the only live region in the game markup', async () =>
{
    let html;
    let regions;

    html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
    regions = html.match(/<[^>]+\b(?:aria-live="[^"]+"|role="(?:alert|log|status)")[^>]*>/g);
    assert.deepEqual(regions, ['<span id="speech-text" aria-live="polite" aria-atomic="true">']);
});

test('retry unlocks exactly at the configured boundary', () =>
{
    assert.equal(canRetry(game), false);
    assert.equal(canRetry({ ...dead, deadTicks: retry_ticks - 1 }), false);
    assert.equal(canRetry({ ...dead, deadTicks: retry_ticks }), true);
    assert.equal(canRetry({ ...dead, deadTicks: retry_ticks + 1 }), true);
    assert.equal(deathCause(dead, 'en'), 'The Ember caught you');
});

test('the death cause stays visible while waiting and after retry unlocks in both languages', () =>
{
    let scene;
    let ticks;

    scene = { ...dead, deathCause: 'vanish', events: [] };
    for (ticks of [0, retry_ticks])
    {
        scene = { ...scene, deadTicks: ticks };
        assert.equal(deathCause(scene, 'en'), 'A crystal step faded away');
        assert.equal(deathCause(scene, 'tr'), 'Kristal basamak eridi');
    }
});
