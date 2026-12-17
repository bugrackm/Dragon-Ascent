import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, stepGame } from '../src/game.js';
import { translate } from '../src/i18n.js';
import { parseParams } from '../src/params.js';
import { createSaveStore } from '../src/save.js';
import { createSpeech } from '../src/ui/speech.js';

const READY = createGame('speech', parseParams());
const RUN = { ...READY, state: 'running' };
const DEAD = { ...RUN, state: 'dead' };

function setup()
{
    let button;
    let balloon;
    let proceed;
    let parts;
    let announcements;
    let blips;
    let writes;
    let root;
    let audio;
    let storage;
    let update;

    button = new EventTarget();
    button.disabled = false;
    button.blur = () =>
    {
        button.focused = false;
    };
    balloon = { querySelector: () => button };
    proceed = {};
    parts = { img: {}, '.spoken': {}, '.remaining': {} };
    button.querySelector = (selector) => parts[selector];
    announcements = [];
    blips = [];
    writes = [];
    root = Object.assign(new EventTarget(), {
        querySelector(selector)
        {
            if (selector === '#speech')
                return (balloon);
            if (selector === '#continue-tutorial')
                return (proceed);
            assert.equal(selector, '#speech-text');
            return ({
                set textContent(text)
                {
                    announcements.push(text);
                },
            });
        },
    });
    audio = {
        blip(pitch)
        {
            blips.push(pitch);
        },
    };
    storage = {
        setItem(key, raw)
        {
            assert.equal(key, 'dragon-ascent.save');
            writes.push(JSON.parse(raw));
        },
    };
    update = createSpeech(root, audio, createSaveStore(storage), 'en', READY.seed);
    return ({ root, button, balloon, proceed, parts, announcements, blips, writes, update });
}

function tap(button)
{
    let event;
    let type;

    for (type of ['pointerdown', 'click'])
    {
        event = new Event(type, { bubbles: true });
        button.dispatchEvent(event);
        assert.ok(event.cancelBubble);
    }
}

test('welcome keeps its full layout and a single live announcement through typing, pause and skip', () =>
{
    let ui;
    let text;
    let spoken;
    let remaining;

    ui = setup();
    text = translate('en', 'zeryn.welcome.first');
    spoken = ui.parts['.spoken'];
    remaining = ui.parts['.remaining'];
    ui.update(READY, [], 0, false);
    assert.equal(ui.balloon.hidden, false);
    assert.equal(ui.parts.img.src, './assets/zeryn/portrait-3.webp');
    assert.equal(remaining.textContent, text);
    ui.update(READY, [], 4 / 34, false);
    assert.equal(spoken.textContent, 'Welc');
    assert.equal(spoken.textContent + remaining.textContent, text);
    assert.equal(ui.blips.length, 2);
    ui.update(READY, [], 20, true);
    assert.equal(spoken.textContent, 'Welc');
    assert.equal(ui.blips.length, 2);
    ui.update(READY, [], 0, false);
    tap(ui.button);
    assert.equal(spoken.textContent, text);
    assert.deepEqual(ui.announcements, ['Zeryn. ' + text]);
    tap(ui.button);
    assert.equal(ui.balloon.hidden, true);
    ui.update(READY, [], 1, false);
    assert.equal(ui.balloon.hidden, true);
    assert.equal(ui.writes.length, 0);
});

test('running disables skips, one pickup writes once, death interrupts and retry clears', () =>
{
    let ui;
    let event;

    ui = setup();
    event = { type: 'pickup', kind: 'fire' };
    ui.update(READY, [], 0, false);
    ui.update(RUN, [event], 1 / 34, false);
    assert.equal(ui.button.disabled, true);
    assert.equal(ui.parts['.spoken'].textContent, 'F');
    ui.update(RUN, [event], 0, false);
    assert.equal(ui.writes.length, 1);
    assert.deepEqual(ui.writes[0].progress.seenItems, ['fire']);
    ui.update(DEAD, [{ type: 'death' }], 0, false);
    assert.equal(ui.button.disabled, false);
    tap(ui.button);
    assert.equal(ui.parts['.remaining'].textContent, '');
    assert.match(ui.parts['.spoken'].textContent, /^(Again|Ember food|Get up)/);
    ui.update(RUN, [], 0, false);
    assert.equal(ui.balloon.hidden, true);
});

test('a pointer click reveals the balloon line and releases keyboard focus', () =>
{
    let ui;
    let click;

    ui = setup();
    ui.update(READY, [], 0, false);
    ui.button.focused = true;
    click = Object.assign(new Event('click', { bubbles: true }), { detail: 1 });
    ui.button.dispatchEvent(click);
    assert.equal(ui.parts['.remaining'].textContent, '');
    assert.equal(ui.button.focused, false);
});

test('a full dialogue queue still records the pickup and consumes the hurry reaction', () =>
{
    let ui;
    let kind;

    ui = setup();
    for (kind of ['wings', 'fire', 'dash', 'magnet'])
        ui.update(RUN, [{ type: 'pickup', kind }], 0, false);
    assert.deepEqual(ui.writes.at(-1).progress.seenItems, ['wings', 'fire', 'dash', 'magnet']);
    ui.update(RUN, [{ type: 'speed_up' }], 0, false);
    ui.update(RUN, [], 100, false);
    ui.update(RUN, [{ type: 'pickup', kind: 'magnet' }], 0, false);
    assert.equal(ui.balloon.hidden, true);
    assert.equal(ui.writes.length, 4);
});

test('Continue appears after the last character, stays available and skip saves once', () =>
{
    let ui;
    let game;
    let dt;
    let blips;
    let text;

    ui = setup();
    dt = READY.params.rules.step;
    game = createGame('next', READY.params, READY.viewHeight, 'tutorial');
    ui.update(game, [], 0, false);
    assert.equal(ui.parts['.remaining'].textContent, translate('en', 'zeryn.welcome.first'));
    game = stepGame(game, { start: true }, dt);
    text = translate('en', 'tut2.run');
    ui.update(game, game.events, 4 / 20, false);
    assert.equal(ui.parts['.spoken'].textContent, 'Firs');
    assert.equal(ui.proceed.hidden, true);
    blips = ui.blips.length;
    tap(ui.button);
    ui.update(game, [], 9, true);
    assert.equal(ui.blips.length, blips);
    assert.equal(ui.parts['.spoken'].textContent, 'Firs');
    ui.update(game, [], (text.length - 5) / 20, false);
    assert.equal(ui.proceed.hidden, true);
    ui.update(game, [], 1 / 20, false);
    assert.equal(ui.proceed.hidden, false);
    ui.update(game, [], 100, false);
    assert.equal(ui.parts['.spoken'].textContent, text);
    assert.equal(ui.proceed.hidden, false);
    assert.equal(ui.writes.length, 0);
    game = stepGame(game, { skip: true }, dt);
    ui.update(game, game.events, 0, false);
    assert.equal(ui.proceed.hidden, true);
    assert.equal(ui.parts['.remaining'].textContent, translate('en', 'tut.done'));
    assert.equal(ui.writes.length, 1);
    assert.equal(ui.writes[0].progress.tutorialDone, true);
    game = stepGame(game, { start: true }, dt);
    ui.update(game, game.events, dt, false);
    assert.equal(ui.balloon.hidden, true);
    assert.equal(ui.writes.length, 1);
});

test('a timeout reads later at normal tutorial speed, then waits at praise', () =>
{
    let ui;
    let game;
    let dt;

    ui = setup();
    dt = READY.params.rules.step;
    game = createGame('next', READY.params, READY.viewHeight, 'tutorial');
    game = stepGame(game, { start: true }, dt);
    game = stepGame(game, { continue: true, lineReady: true }, dt);
    game = stepGame({ ...game, tick: 40 / dt - 1 }, {}, dt);
    ui.update(game, game.events, 1, false);
    assert.equal(ui.parts['.spoken'].textContent, translate('en', 'tut.later').slice(0, 20));
    ui.update(game, [], 1, false);
    assert.equal(ui.proceed.hidden, true);
    ui.update(game, [], 100, false);
    assert.equal(ui.parts['.spoken'].textContent, translate('en', 'tut2.run_ok'));
    assert.equal(ui.proceed.hidden, false);
});

test('a double click reveals a held line and stops letter sounds', () =>
{
    let ui;
    let game;
    let time;
    let blips;
    let click;

    ui = setup();
    game = stepGame(createGame('next', READY.params, READY.viewHeight, 'tutorial'), { start: true }, READY.params.rules.step);
    ui.update(game, game.events, 4 / 20, false);
    blips = ui.blips.length;
    for (time of [100, 451, 801])
    {
        click = Object.assign(new Event('click', { cancelable: true }), { detail: 1 });
        Object.defineProperty(click, 'timeStamp', { value: time });
        ui.root.dispatchEvent(click);
        if (time < 801)
        {
            assert.equal(ui.proceed.hidden, true);
            assert.equal(ui.parts['.spoken'].textContent, 'Firs');
        }
    }
    assert.equal(ui.proceed.hidden, false);
    assert.equal(ui.parts['.spoken'].textContent, translate('en', 'tut2.run'));
    ui.update(game, [], 1, false);
    assert.equal(ui.blips.length, blips);
});

test('switching language updates visible speech, paused lessons and new purchase lines', () =>
{
    let ui;
    let game;
    let text;

    ui = setup();
    ui.update(READY, [], 0, false);
    tap(ui.button);
    ui.update.language('tr');
    ui.update(READY, [], 0, false);
    assert.equal(ui.parts['.spoken'].textContent, translate('tr', 'zeryn.welcome.first'));
    ui.update.say('zeryn.evolve.2', 2);
    ui.update(READY, [], 0, false);
    assert.equal(ui.parts.img.src, './assets/zeryn/portrait-2.webp');
    assert.equal(ui.parts['.remaining'].textContent, translate('tr', 'zeryn.evolve.2'));
    ui.update.say('zeryn.upgrade', 2);
    ui.update(READY, [], 0, false);
    assert.equal(ui.parts['.remaining'].textContent, translate('tr', 'zeryn.upgrade'));
    game = createGame('next', READY.params, READY.viewHeight, 'tutorial');
    game = stepGame(game, { start: true }, game.params.rules.step);
    ui.update(game, game.events, 0.1, false);
    ui.update.language('en');
    ui.update(game, [], 0, true);
    text = ui.parts['.spoken'].textContent + ui.parts['.remaining'].textContent;
    assert.equal(text, translate('en', 'tut2.run'));
    assert.equal(ui.proceed.hidden, true);
});

test('Orhun announces the power after evolution and speaks in the Warden fight', async (t) =>
{
    let ui;
    let game;
    let ctx;

    ctx = { drawImage() {}, getImageData: () => ({ data: [] }), putImageData() {} };
    globalThis.Image = class { decode() {} };
    globalThis.document = { createElement: () => ({ getContext: () => ctx, toDataURL: () => 'slate' }) };
    t.after(() =>
    {
        delete globalThis.Image;
        delete globalThis.document;
    });
    ui = setup();
    ui.update.clear();
    ui.update.say('zeryn.evolve.3', 3, 'orhun');
    ui.update(READY, [], 0, false);
    assert.equal(ui.announcements.at(-1), 'Orhun. ' + translate('en', 'orhun.evolve.3'));
    ui.update.language('tr');
    tap(ui.button);
    tap(ui.button);
    assert.equal(ui.announcements.at(-1), 'Orhun. ' + translate('tr', 'orhun.power'));
    game = { ...RUN, mode: 'boss', id: 'meander', params: parseParams('?soy=orhun') };
    ui.update(game, [], 0, false);
    assert.equal(ui.announcements.at(-1), 'Orhun. ' + translate('tr', 'orhun.boss.meander.start'));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(ui.parts.img.src, 'slate');
});
