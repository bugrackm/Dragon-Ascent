import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { translate } from '../src/i18n.js';
import { showKeys } from '../src/ui/key-hint.js';

function shown(t, text)
{
    let node;

    globalThis.document = { createElement: (tag) => ({ tag, textContent: '' }) };
    t.after(() => delete globalThis.document);
    node = { parts: null, replaceChildren(...parts) { this.parts = parts; } };
    showKeys(node, text);
    return (node.parts);
}

function plain(parts)
{
    let text;
    let part;

    text = '';
    for (part of parts)
        text += part.textContent ?? part;
    return (text);
}

test('only key names become caps and the sentence keeps its exact words', (t) =>
{
    let lang;
    let key;
    let text;
    let parts;

    parts = shown(t, translate('tr', 'hint.jump.keys'));
    assert.deepEqual(parts, ['Koş, sonra ', { tag: 'kbd', textContent: 'W' }, ' ya da ', { tag: 'kbd', textContent: '↑' }, ' ile zıpla']);
    assert.deepEqual(shown(t, translate('tr', 'hint.jump.touch')), [translate('tr', 'hint.jump.touch')]);
    for (lang of ['tr', 'en'])
    {
        for (key of ['move', 'jump', 'use', 'select', 'dash'])
        {
            text = translate(lang, 'hint.' + key + '.keys');
            parts = shown(t, text);
            assert.equal(plain(parts), text);
            assert.ok(parts.some((part) => part.tag === 'kbd'), text);
        }
    }
});

test('the hint font ships with the game, small, renamed and with its licence', () =>
{
    let css;

    css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
    assert.match(css, /#jump-hint \{[^}]*font-family: "Ascent Hint"/);
    assert.ok(readFileSync(new URL('../assets/fonts/AscentHint-Bold.ttf', import.meta.url)).length < 60_000);
    assert.match(readFileSync(new URL('../assets/fonts/OFL-AscentHint.txt', import.meta.url), 'utf8'), /SIL OPEN FONT LICENSE/);
});
