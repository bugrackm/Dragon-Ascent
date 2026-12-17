import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame } from '../src/game.js';
import { LANGUAGES, STRINGS, translate } from '../src/i18n.js';
import { parseParams } from '../src/params.js';
import { loadSave } from '../src/save.js';
import { zoneEntryCamera } from '../src/theme.js';
import { createZeryn, speakerKey, stepZeryn, variantChooser } from '../src/zeryn.js';

const READY = createGame('test', parseParams('?bolgehiz=10'));
const RUN = { ...READY, state: 'running' };
const DEAD = { ...RUN, state: 'dead' };
const CHOOSE = variantChooser('cosmetic');

function start()
{
    return ({ session: createZeryn(), save: loadSave(null) });
}

function react(previous, game, events = [])
{
    return (stepZeryn(previous.session, game, events, previous.save, 'tr', CHOOSE));
}

function atZone(zone)
{
    let camera_y;

    camera_y = zoneEntryCamera(zone, READY.cameraY, READY.params);
    return ({ ...RUN, cameraY: camera_y });
}

test('welcome once on load follows saved tutorial status and does not set it', () =>
{
    let first;
    let again;

    first = react(start(), READY);
    assert.equal(first.line.key, 'zeryn.welcome.first');
    assert.equal(first.line.text, translate('tr', first.line.key));
    assert.equal(first.line.portrait, 3);
    assert.equal(first.save.progress.tutorialDone, false);
    assert.equal(react(first, READY).line, null);
    again = start();
    again.save.progress.tutorialDone = true;
    assert.match(react(again, READY).line.key, /^zeryn\.welcome\.again\.[123]$/);
});

test('camera entries introduce each non-valley zone once across sessions', () =>
{
    let result;
    let save;
    let id;
    let zone;

    result = react(start(), RUN);
    assert.equal(result.line, null);
    zone = 1;
    for (id of ['clouds', 'sunset', 'storm', 'night', 'aurora', 'space', 'nebula'])
    {
        save = result.save;
        result = react(result, atZone(zone));
        assert.equal(result.line.key, 'zeryn.zone.' + id);
        assert.ok(result.save.progress.seenZones.includes(id));
        assert.ok(!save.progress.seenZones.includes(id));
        assert.equal(react(result, atZone(zone)).line, null);
        assert.equal(react({ ...start(), save: result.save }, atZone(zone)).line, null);
        zone++;
    }
});

test('Nebula to Clouds triggers the lap once even if Clouds was already seen', () =>
{
    let result;

    result = react(start(), atZone(1));
    result = react(result, atZone(7));
    result = react(result, atZone(8));
    assert.equal(result.line.key, 'zeryn.lap');
    assert.equal(result.save.progress.lapSeen, true);
    result = react({ ...start(), save: result.save }, atZone(7));
    assert.equal(react(result, atZone(8)).line, null);
});

test('hurry survives retries but resets on a new session', () =>
{
    let result;
    let speed;

    speed = [{ type: 'speed_up' }];
    result = react(start(), RUN, speed);
    assert.equal(result.line.key, 'zeryn.hurry');
    result = react(result, DEAD, [{ type: 'death' }]);
    assert.equal(react(result, RUN, speed).line, null);
    assert.equal(react({ ...start(), save: result.save }, RUN, speed).line.key, 'zeryn.hurry');
});

test('each pickup kind has one persisted reaction and full slots are ignored', () =>
{
    let result;
    let event;
    let kind;
    let repeated;

    result = react(start(), RUN, [{ type: 'item_full', kind: 'dash' }]);
    assert.equal(result.line, null);
    for (kind of ['boost', 'magnet', 'wings', 'fire', 'dash'])
    {
        event = { type: 'pickup', kind };
        if (kind === 'boost' || kind === 'magnet')
            event = { type: kind };
        result = react(result, RUN, [event]);
        assert.equal(result.line.key, 'zeryn.item.' + kind);
        assert.ok(result.save.progress.seenItems.includes(kind));
        repeated = react({ ...start(), save: result.save }, RUN, [event]);
        assert.equal(repeated.line, null);
        assert.equal(repeated.save, result.save);
    }
});

test('a simultaneous pickup, warning and zone entry give one line per step', () =>
{
    let result;
    let clouds;

    clouds = atZone(1);
    result = react(start(), clouds, [{ type: 'speed_up' }, { type: 'magnet' }]);
    assert.equal(result.line.key, 'zeryn.item.magnet');
    result = react(result, clouds);
    assert.equal(result.line.key, 'zeryn.hurry');
    result = react(result, clouds);
    assert.equal(result.line.key, 'zeryn.zone.clouds');
    assert.equal(react(result, clouds).line, null);
});

test('death takes priority and uses a deterministic cosmetic sequence', () =>
{
    let result;
    let choose;
    let keys;
    let i;

    result = start();
    choose = variantChooser('cosmetic');
    keys = new Set();
    for (i = 0; i < 12; i++)
    {
        result = react(result, DEAD, [{ type: 'boost' }, { type: 'death', cause: 'ember' }]);
        assert.equal(result.line.key, 'zeryn.death.' + choose(i));
        assert.match(result.line.key, /^zeryn\.death\.[123]$/);
        keys.add(result.line.key);
        assert.equal(react(result, DEAD).line, null);
        result = react(result, RUN);
    }
    assert.equal(keys.size, 3);
});

test('specific deaths pick localized lines and keep the generic variant available', () =>
{
    let result;
    let cause;
    let lang;
    let key;

    for (lang of ['en', 'tr'])
    {
        result = start();
        for (cause of ['flyer', 'bobber', 'crumble', 'vanish', 'fall'])
        {
            result = stepZeryn(result.session, DEAD, [{ type: 'death', cause }], result.save, lang, CHOOSE);
            key = 'zeryn.death.' + cause;
            assert.equal(result.line.key, key);
            assert.equal(result.line.text, translate(lang, key));
            assert.notEqual(result.line.text, key);
        }
        result = stepZeryn(result.session, DEAD, [{ type: 'death', cause: 'ember' }], result.save, lang, CHOOSE);
        assert.equal(result.line.key, 'zeryn.death.' + CHOOSE(0));
    }
});

test('each companion covers every reaction in both languages with a Zeryn fallback', () =>
{
    let lang;
    let key;
    let expected;
    let id;

    for (lang of LANGUAGES)
    {
        for (id of ['orhun', 'sema', 'bora'])
        {
            for (key of Object.keys(STRINGS[lang]))
            {
                if (!key.startsWith('zeryn.'))
                    continue;
                expected = id + key.slice('zeryn'.length);
                assert.ok(STRINGS[lang][expected], expected);
                assert.equal(speakerKey(lang, id, key), expected);
                assert.equal(speakerKey(lang, 'unknown', key), key);
            }
            assert.ok(STRINGS[lang][id + '.hatch']);
            assert.ok(STRINGS[lang][id + '.power']);
            assert.equal(speakerKey(lang, id, 'zeryn.missing'), 'zeryn.missing');
        }
    }
});

test('introductions use the localized dragon name and accept explicit replacements', () =>
{
    let lang;
    let id;
    let key;
    let name;
    let game;
    let welcome;

    for (lang of LANGUAGES)
    {
        for (id of ['orhun', 'sema', 'bora'])
        {
            name = translate(lang, id + '.name');
            game = createGame('name', parseParams('?soy=' + id));
            welcome = stepZeryn(createZeryn(), game, [], loadSave(), lang, CHOOSE).line;
            assert.equal(welcome.key, id + '.welcome.first');
            assert.ok(welcome.text.includes(name));
            for (key of [welcome.key, id + '.hatch'])
            {
                assert.ok(STRINGS[lang][key].includes('{name}'));
                assert.ok(translate(lang, key).includes(name));
                assert.equal(translate(lang, key, { name: 'Öykü' }), translate(lang, key).replace(name, 'Öykü'));
            }
        }
    }
});

test('Orhun speaks in normal play, with Zeryn reserved for the tutorial', () =>
{
    let game;
    let result;

    game = createGame('voice', parseParams('?soy=orhun&evre=1'));
    result = react(start(), game);
    assert.equal(result.line.species, 'orhun');
    assert.equal(result.line.portrait, 1);
    assert.equal(result.line.key, 'orhun.welcome.first');
    game.state = 'running';
    result = react(result, game, [{ type: 'magnet' }]);
    assert.equal(result.line.text, translate('tr', 'orhun.item.magnet'));
    result = react(result, { ...game, state: 'dead' }, [{ type: 'death', cause: 'flyer' }]);
    assert.equal(result.line.key, 'orhun.death.flyer');
    game = createGame('voice', game.params, 960, 'tutorial');
    assert.equal(react(start(), game).line.key, 'zeryn.welcome.first');
});
