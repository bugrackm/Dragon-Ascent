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
    parts = { img: {}, '.spoken': {}, '.remaining': {}, '.hint': {} };
    button.querySelector = (selector) => parts[selector];
    announcements = [];
    blips = [];
    writes = [];
    root = {
        querySelector(selector)
        {
            if (selector === '#speech')
                return (button);
            assert.equal(selector, '#speech-text');
            return ({
                set textContent(text)
                {
                    announcements.push(text);
                },
            });
        },
    };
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
    return ({ button, parts, announcements, blips, writes, update });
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
    assert.equal(ui.button.hidden, false);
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
    assert.equal(ui.button.hidden, true);
    ui.update(READY, [], 1, false);
    assert.equal(ui.button.hidden, true);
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
    assert.equal(ui.button.hidden, true);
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
    assert.equal(ui.button.hidden, true);
    assert.equal(ui.writes.length, 4);
});

test('tutorial hints follow the last input silently and skip saves once before normal play', () =>
{
    let ui;
    let game;
    let dt;
    let blips;

    ui = setup();
    dt = READY.params.rules.step;
    game = createGame('next', READY.params, READY.viewHeight, 'tutorial');
    ui.update(game, [], 0, false);
    assert.equal(ui.parts['.remaining'].textContent, translate('en', 'zeryn.welcome.first'));
    game = stepGame(game, { start: true }, dt);
    ui.update(game, game.events, 4 / 34, false, 'touch');
    assert.equal(ui.parts['.hint'].textContent, translate('en', 'hint.move.touch'));
    assert.equal(ui.parts['.spoken'].textContent, 'Make');
    blips = ui.blips.length;
    ui.update(game, [{ type: 'pickup', kind: 'wings' }], 0, false, 'keys');
    assert.equal(ui.parts['.hint'].textContent, translate('en', 'hint.move.keys'));
    assert.equal(ui.parts['.spoken'].textContent, 'Make');
    assert.equal(ui.blips.length, blips);
    assert.equal(ui.writes.length, 0);
    ui.update(game, [], 9, false);
    blips = ui.blips.length;
    game = stepGame({ ...game, tick: 14 / dt - 1 }, {}, dt);
    ui.update(game, game.events, 0.1, false);
    assert.equal(ui.parts['.spoken'].textContent, translate('en', 'tut.run'));
    assert.equal(ui.blips.length, blips);
    game = stepGame(game, { skip: true }, dt);
    ui.update(game, game.events, 0, false);
    assert.equal(ui.parts['.remaining'].textContent, translate('en', 'tut.done'));
    assert.equal(ui.parts['.hint'].textContent, '');
    assert.equal(ui.writes.length, 1);
    assert.equal(ui.writes[0].progress.tutorialDone, true);
    game = stepGame(game, { start: true }, dt);
    ui.update(game, game.events, dt, false);
    assert.equal(ui.button.hidden, true);
    assert.equal(ui.writes.length, 1);
});

test('the tutorial drops its jump hint on takeoff even when the speed lesson was queued', () =>
{
    let ui;
    let game;
    let dt;
    let speed;
    let jump;

    dt = READY.params.rules.step;
    game = createGame('next', READY.params, READY.viewHeight, 'tutorial');
    game = stepGame(game, { start: true }, dt);
    speed = { type: 'say', key: 'tut.speed', hints: ['hint.jump'] };
    jump = stepGame(game, { use: true }, dt);
    ui = setup();
    ui.update(game, [speed], 0, false, 'keys');
    assert.equal(ui.parts['.hint'].textContent, translate('en', 'hint.jump.keys'));
    ui.update(jump, jump.events, 0, false, 'keys');
    assert.equal(ui.parts['.hint'].textContent, '');
    assert.equal(ui.blips.length, 0);

    ui = setup();
    ui.update(game, [...game.events, speed], 0, false, 'touch');
    ui.update(jump, jump.events, 2.2, false, 'touch');
    assert.equal(ui.parts['.spoken'].textContent + ui.parts['.remaining'].textContent, translate('en', 'tut.speed'));
    assert.equal(ui.parts['.hint'].textContent, '');
});

test('switching language updates visible speech, paused hints and new purchase lines', () =>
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
    ui.update(game, game.events, 0.1, false, 'touch');
    ui.update.language('en');
    ui.update(game, [], 0, true, 'touch');
    text = ui.parts['.spoken'].textContent + ui.parts['.remaining'].textContent;
    assert.equal(text, translate('en', 'tut.run'));
    assert.equal(ui.parts['.hint'].textContent, translate('en', 'hint.move.touch'));
});
