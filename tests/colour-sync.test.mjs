import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { ATLAS, DANGER, PLAYFIELD_EDGE, SPEED } from '../src/theme.js';

test('CSS root colours match the canvas theme', async function checkColourSync()
{
    const expected = {
        ink: PLAYFIELD_EDGE.dark,
        light: PLAYFIELD_EDGE.light,
        rule: ATLAS.rule,
        danger: DANGER,
        fast: SPEED,
    };
    let css;
    let root;
    let name;
    let property;
    let match;

    css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
    root = css.match(/:root\s*\{([^}]+)\}/);
    assert.ok(root, 'style.css has a :root block');
    for (name of Object.keys(expected))
    {
        property = new RegExp(`^\\s*--${name}\\s*:\\s*(#[0-9a-fA-F]+)\\s*;`, 'm');
        match = root[1].match(property);
        assert.ok(match, `style.css defines --${name} as a hex colour`);
        assert.equal(match[1], expected[name], `--${name}`);
    }
});
