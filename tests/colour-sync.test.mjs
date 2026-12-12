import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { HUD } from '../src/theme.js';
import { contrast, luminance } from './contrast.mjs';

test('the HUD stylesheet consumes each shared instrument colour', async () =>
{
    let css;
    let name;

    css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
    for (name of Object.keys(HUD))
        assert.ok(css.includes('var(--' + name + ')'), name);
});

test('HUD lettering and instruments contrast with their painted faces', t =>
{
    let foreground;
    let background;
    let minimum;
    let ratio;

    for ([foreground, background, minimum] of [
        ['parchment', 'slate', 4.5], ['brass', 'slate', 3], ['fast', 'slate', 3],
        ['parchment', 'enamel', 4.5], ['parchment', 'ink', 4.5],
    ])
    {
        ratio = contrast(luminance(HUD[foreground]), luminance(HUD[background]));
        assert.ok(ratio >= minimum, foreground + ' on ' + background);
        t.diagnostic(foreground + ' on ' + background + ' ' + ratio.toFixed(2) + ':1');
    }
});
