import { SPECIES } from '../src/species.js';
import { WARDENS } from '../src/boss/wardens.js';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { STAGES } from '../src/evolution.js';
import { zoneId } from '../src/theme.js';
import { LANGUAGES, STRINGS, pickLanguage, resolveLanguage, translate } from '../src/i18n.js';
import { applyStaticText } from '../src/render/text.js';

function placeholders(text)
{
    let names;
    let match;

    names = new Set();
    for (match of text.matchAll(/\{(\w+)\}/g))
        names.add(match[1]);
    return ([...names].sort());
}

test('both frozen dictionaries have the same nonempty keys and matching placeholders', () =>
{
    let key;
    let keys;

    assert.deepEqual(LANGUAGES, ['tr', 'en']);
    assert.deepEqual(Object.keys(STRINGS).sort(), ['en', 'tr']);
    assert.ok(Object.isFrozen(STRINGS));
    assert.ok(Object.isFrozen(STRINGS.en));
    assert.ok(Object.isFrozen(STRINGS.tr));
    keys = Object.keys(STRINGS.en).sort();
    assert.deepEqual(Object.keys(STRINGS.tr).sort(), keys);
    for (key of keys)
    {
        assert.match(key, /^(?:tut2\.[a-z_]+|intro\.[1-5]|stage\.[0-3]|upgrade\.magnet(?:Time|Radius)|[a-z]+\.[a-z_]+(?:\.[a-z_]+)*(?:\.\d+)?)$/);
        assert.ok(STRINGS.en[key].trim(), key);
        assert.ok(STRINGS.tr[key].trim(), key);
        assert.deepEqual(placeholders(STRINGS.tr[key]), placeholders(STRINGS.en[key]), key);
    }
});

test('browser language selection considers the first preference only', () =>
{
    assert.equal(pickLanguage(['tr-TR']), 'tr');
    assert.equal(pickLanguage(['TR']), 'tr');
    assert.equal(pickLanguage(['en-US', 'tr']), 'en');
    assert.equal(pickLanguage([]), 'en');
    assert.equal(pickLanguage(), 'en');
});

test('language resolution prefers a valid URL choice, then saved choice, then browser choice', () =>
{
    assert.equal(resolveLanguage('en', 'tr', ['tr-TR']), 'en');
    assert.equal(resolveLanguage('tr', 'en', ['en-US']), 'tr');
    assert.equal(resolveLanguage('fr', 'tr', ['en-US']), 'tr');
    assert.equal(resolveLanguage(null, 'en', ['tr-TR']), 'en');
    assert.equal(resolveLanguage('TR', 'fr', ['en-US']), 'en');
    assert.equal(resolveLanguage('fr', null, ['tr-TR']), 'tr');
    assert.equal(resolveLanguage(), 'en');
});

test('translation fills named placeholders and falls back to English or the missing key', () =>
{
    assert.equal(translate('tr', 'aria.slot', { n: 1, item: 'boş' }), 'Yuva 1: boş');
    assert.equal(translate('en', 'aria.coins', { n: 0 }), 'Elder scales: 0');
    assert.equal(translate('fr', 'over.floor', { n: 10 }), 'Floor 10');
    assert.equal(translate('tr', 'missing.key'), 'missing.key');
    assert.equal(translate('en', 'constructor'), 'constructor');
    assert.equal(translate('tr', 'aria.slot', { n: 2 }), 'Yuva 2: {item}');
});

test('all static text and label keys in the game HTML exist in both dictionaries', async () =>
{
    let html;
    let matches;
    let match;

    html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
    matches = [...html.matchAll(/\bdata-i18n(?:-label)?="([^"]+)"/g)];
    assert.ok(matches.length > 0);
    for (match of matches)
    {
        assert.ok(Object.hasOwn(STRINGS.en, match[1]), match[1]);
        assert.ok(Object.hasOwn(STRINGS.tr, match[1]), match[1]);
    }
    for (match of html.matchAll(/<[^>]+\baria-label="[^"]+"[^>]*>/g))
        assert.match(match[0], /\bdata-i18n-label="[^"]+"/);
});

test('static localization sets both text content and the starting coin label', () =>
{
    let floor;
    let coins;
    let selectors;
    let root;

    floor = { dataset: { i18n: 'hud.floor' }, textContent: 'Floor' };
    coins = {
        dataset: { i18nLabel: 'aria.coins', i18nN: '0' },
        setAttribute(name, value)
        {
            assert.equal(name, 'aria-label');
            this[name] = value;
        },
    };
    selectors = { '[data-i18n]': [floor], '[data-i18n-label]': [coins] };
    root = {
        querySelectorAll(selector)
        {
            return (selectors[selector]);
        },
    };
    applyStaticText(root, 'tr');
    assert.equal(floor.textContent, 'Kat');
    assert.equal(coins['aria-label'], 'Ata pulu: 0');
});

test('source and stylesheet never automatically uppercase game text', async () =>
{
    let root;
    let files;
    let name;
    let source;
    let css;

    root = new URL('../src/', import.meta.url);
    files = await readdir(root, { recursive: true });
    for (name of files)
    {
        if (!name.endsWith('.js') || name === 'sound-lab.js')
            continue;
        source = await readFile(new URL(name, root), 'utf8');
        assert.doesNotMatch(source, /\b(?:toUpperCase|toLocaleUpperCase)\s*\(/, name);
    }
    css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
    assert.doesNotMatch(css, /text-transform\s*:\s*uppercase\b/i);
});

function dynamicNames(names)
{
    let entry;
    let id;
    let i;

    for (entry of Object.values(SPECIES))
    {
        names.add(entry.nameKey);
        if (entry.power)
            names.add('dragon.power.' + entry.id);
        if (entry.warden && entry.playable)
            names.add(entry.id + '.hatch');
        if (entry.warden)
            names.add('dragon.unlock.' + entry.warden);
    }
    for (entry of WARDENS)
    {
        names.add('boss.' + entry.id);
        names.add('boss.people.' + entry.id);
        if (entry.enabled)
        {
            names.add('zeryn.boss.' + entry.id + '.start');
            names.add('zeryn.boss.' + entry.id + '.phase');
            names.add('zeryn.boss.' + entry.id + '.win');
        }
    }
    for (entry of STAGES)
    {
        names.add(entry.nameKey);
        if (entry.index > 0)
            names.add('zeryn.evolve.' + entry.index);
    }
    for (i = 1; i <= 3; i++)
    {
        names.add('zeryn.welcome.again.' + i);
        names.add('zeryn.death.' + i);
    }
    for (i = 0; i < 8; i++)
    {
        names.add('zone.' + zoneId(i));
        if (i > 0)
        {
            names.add('zeryn.zone.' + zoneId(i));
            names.add('moment.' + zoneId(i));
        }
    }
    for (id of ['boost', 'magnet', 'wings', 'fire', 'dash'])
    {
        names.add('item.' + id);
        names.add('zeryn.item.' + id);
    }
    for (id of ['ember', 'flyer', 'bobber', 'crumble', 'vanish', 'fall'])
    {
        names.add('death.cause.' + id);
        if (id !== 'ember')
            names.add('zeryn.death.' + id);
    }
    for (entry of Object.values(SPECIES))
    {
        if (!entry.warden || !entry.playable)
            continue;
        for (id of names)
        {
            if (id.startsWith('zeryn.'))
                names.add(entry.id + id.slice('zeryn'.length));
        }
        names.add(entry.id + '.power');
    }
    names.add('debug.my_fault');
    names.add('debug.game_fault');
}

test('the dictionaries match the keys used by game markup, source and dynamic lookups', async () =>
{
    let root;
    let files;
    let source;
    let file;
    let names;
    let match;
    let lang;

    root = new URL('../src/', import.meta.url);
    files = await readdir(root, { recursive: true });
    names = new Set();
    for (file of files)
    {
        if (!file.endsWith('.js') || file === 'i18n.js' || file === 'tutorial-strings.js' || file === 'moment-strings.js')
            continue;
        source = await readFile(new URL(file, root), 'utf8');
        for (match of source.matchAll(/['"]((?:app|boss|intro|hud|aria|item|status|menu|dragon|settings|common|pause|over|upgrade|zeryn|tut2?|death|zone|moment|debug)\.[\w.]*\w)['"]/g))
            names.add(match[1]);
        if (file === 'tutorial.js')
        {
            for (match of source.matchAll(/name: '([a-z_]+)'/g))
            {
                names.add('tut2.' + match[1]);
                names.add('tut2.' + match[1] + '_ok');
            }
            for (match of source.matchAll(/'(hint\.[a-z_]+)'/g))
            {
                names.add(match[1] + '.keys');
                names.add(match[1] + '.touch');
            }
        }
    }
    source = await readFile(new URL('../index.html', import.meta.url), 'utf8');
    for (match of source.matchAll(/\bdata-i18n(?:-label)?="([^"]+)"/g))
        names.add(match[1]);
    dynamicNames(names);
    for (lang of LANGUAGES)
        assert.deepEqual(new Set(Object.keys(STRINGS[lang])), names);
});

test('Turkish calls the bosses Koruyucu everywhere', () =>
{
    let key;

    assert.equal(STRINGS.tr['menu.wardens'], 'Koruyucular');
    for (key of Object.keys(STRINGS.tr))
        assert.doesNotMatch(STRINGS.tr[key], /bekçi/i, key);
});
