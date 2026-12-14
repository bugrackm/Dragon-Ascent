import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { createGame } from '../src/game.js';
import { parseParams } from '../src/params.js';
import { statusText } from '../src/status.js';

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

test('death status shows the retry prompt at and after the retry boundary', () =>
{
    assert.deepEqual(statusText(dead, false, 'en'), {
        heading: 'Floor 7',
        cause: 'The Ember caught you',
        subheading: 'Best floor 12 this session',
    });
    assert.equal(statusText({ ...dead, deadTicks: retry_ticks - 1 }, false, 'en').heading, 'Floor 7');
    assert.deepEqual(statusText({ ...dead, deadTicks: retry_ticks }, false, 'en'), {
        heading: 'Floor 7 — tap to retry',
        cause: 'The Ember caught you',
        subheading: 'Best floor 12 this session',
    });
    assert.equal(statusText({ ...dead, deadTicks: retry_ticks + 1 }, false, 'en').heading, 'Floor 7 — tap to retry');
    assert.deepEqual(statusText({ ...dead, deadTicks: retry_ticks }, false, 'tr'), {
        heading: 'Kat 7 — tekrar için dokun',
        cause: 'Kor yetişti',
        subheading: 'Bu oturumdaki en iyi kat: 12',
    });
});

test('the death cause stays visible while waiting and after retry unlocks in both languages', () =>
{
    let scene;
    let ticks;

    scene = { ...dead, deathCause: 'vanish', events: [] };
    for (ticks of [0, retry_ticks])
    {
        scene = { ...scene, deadTicks: ticks };
        assert.equal(statusText(scene, false, 'en').cause, 'A crystal step faded away');
        assert.equal(statusText(scene, false, 'tr').cause, 'Kristal basamak eridi');
    }
});

test('start status keeps the movement and start instructions', () =>
{
    assert.deepEqual(statusText(game, false, 'en'), {
        heading: 'Hold left / right side to move',
        subheading: 'Tap to start',
    });
    assert.deepEqual(statusText(game, false, 'tr'), {
        heading: 'Sol / sağ tarafa basılı tut',
        subheading: 'Başlamak için dokun',
    });
});

test('pause status keeps the continue prompt and takes precedence over death', () =>
{
    assert.deepEqual(statusText({ ...dead, deadTicks: retry_ticks }, true, 'en'), {
        heading: 'Tap to continue',
        subheading: '',
    });
});
