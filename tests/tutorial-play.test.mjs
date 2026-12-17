import assert from 'node:assert/strict';
import { test } from 'node:test';
import { translate } from '../src/i18n.js';
import { DEFAULTS } from '../src/params.js';
import { platformX } from '../src/world/platforms.js';
import { boot } from './game-entry-fixture.mjs';

const dt = DEFAULTS.rules.step;
const steps = ['run', 'jump', 'leap', 'boost', 'magnet', 'wings', 'fire', 'dash'];

function steer(game)
{
    let platform;
    let pickup;
    let target;
    let vx;
    let distance;

    for (platform of game.tower.platforms)
    {
        if (!pickup && platform.pickup)
            pickup = platform;
        if (platform.backbone && platform.index === game.takeoff.floor + 1)
            target = platform;
    }
    if (pickup && (pickup.index <= game.takeoff.floor + 1 || pickup.y >= game.player.y))
        target = pickup;
    if (!target)
        return ({});
    vx = game.player.vx;
    distance = platformX(target, game.tick * dt) + target.width / 2 - game.player.x;
    // Leave room to brake when a practice window carries momentum into the next lesson.
    distance -= vx * Math.abs(vx) / (2 * DEFAULTS.decel * 0.7);
    return ({ left: distance < -8, right: distance > 8 });
}

function press(ui, code, time_stamp = 0, repeat = false)
{
    let event;

    event = Object.assign(new Event('keydown'), { code, repeat });
    Object.defineProperty(event, 'timeStamp', { value: time_stamp });
    ui.events.dispatchEvent(event);
}

function practice(ui, game, step)
{
    let movement;
    let slot;

    if (game.grounded)
    {
        if (step === 'run' || step === 'jump' || step === 'leap')
            press(ui, 'KeyD');
        if (step !== 'run')
            press(ui, 'Space');
        return;
    }
    slot = game.inventory.slots.indexOf(step);
    if (slot >= 0 && (step !== 'fire' || game.tower.enemies.at(-1)?.y >= game.cameraY))
    {
        press(ui, 'Digit' + (slot + 1));
        press(ui, 'Space');
        return;
    }
    if (step === 'leap')
        movement = { right: true };
    else
        movement = steer(game);
    if (movement.left)
        press(ui, 'KeyA');
    if (movement.right)
        press(ui, 'KeyD');
}

async function start(t, seed, saves)
{
    let ui;

    ui = await boot(t, '?egitim=1&dil=en&seed=' + seed, {
        getItem: () => '{"version":1,"progress":{"introSeen":true}}',
        setItem(key, data)
        {
            saves.push(JSON.parse(data));
        },
    });
    ui.view.frame(0);
    press(ui, 'Enter');
    ui.view.frame(dt * 1000);
    return (ui);
}

function observe(game, lines, actions, seen)
{
    let event;
    let platform;

    for (event of game.events)
    {
        if (event.type === 'say')
            lines.push(event.key);
        else
            actions.push(event.type);
    }
    for (platform of game.tower.platforms)
    {
        if (!platform.pickup || seen.has(platform.pickup.kind))
            continue;
        assert.ok(game.grounded);
        assert.equal(game.firstJumpTick, null);
        assert.equal(game.floor, 0);
        assert.equal(game.player.y, 0);
        assert.equal(game.player.vx, 0);
        assert.equal(game.player.vy, 0);
        assert.ok(platform.backbone);
        assert.equal(platform.index, Math.round(-game.player.y / DEFAULTS.floorGap) + 3);
        assert.equal(platform.pickup.y, platform.y - DEFAULTS.rules.pickupHeight);
        seen.add(platform.pickup.kind);
    }
}

function playFrame(ui, game)
{
    let lesson;
    let button;
    let hint;
    let key;

    lesson = game.tutorial.lesson;
    button = ui.root.querySelector('#continue-tutorial');
    hint = ui.root.querySelector('#jump-hint');
    ui.events.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyA' }));
    ui.events.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyD' }));
    if (lesson.beat === 'practice')
    {
        assert.equal(button.hidden, true);
        assert.equal(hint.hidden, lesson.praiseTick != null);
        practice(ui, game, lesson.step);
    }
    else
    {
        assert.equal(hint.hidden, true);
        if (!button.hidden)
        {
            key = 'tut2.' + lesson.step;
            if (lesson.beat === 'success')
                key += '_ok';
            assert.equal(ui.root.querySelector('#speech .speech-line .spoken').textContent, translate('en', key));
            if (lesson.beat === 'explain')
                press(ui, 'Space');
            else
                press(ui, 'Enter');
        }
    }
}

test('the scripted player reads and completes all eight lessons without a timeout in under 120 seconds', async (t) =>
{
    let ui;
    let saves;
    let game;
    let lesson;
    let key;
    let i;
    let actions;
    let lines;
    let step;
    let seen;

    saves = [];
    ui = await start(t, 'next', saves);
    lines = [];
    actions = [];
    seen = new Set();
    for (i = 2; i < 120 / dt; i++)
    {
        game = ui.view.game;
        if (!game.tutorial)
            break;
        assert.equal(game.state, 'running');
        lesson = game.tutorial.lesson;
        assert.equal(game.scroll.speed, 0);
        observe(game, lines, actions, seen);
        playFrame(ui, game);
        ui.view.frame(i * dt * 1000);
    }
    assert.equal(game.mode, 'normal', JSON.stringify({ lesson, lines, floor: game.floor }));
    assert.equal(game.state, 'ready');
    assert.equal(game.seed, 'next');
    assert.deepEqual([...seen], ['boost', 'magnet', 'wings', 'fire', 'dash']);
    for (step of steps)
    {
        assert.equal(lines.shift(), 'tut2.' + step);
        assert.equal(lines.shift(), 'tut2.' + step + '_ok');
    }
    assert.deepEqual(lines, []);
    for (key of ['jump', 'jump_big', 'wall_kick', 'boost', 'magnet', 'wings', 'enemy_burned', 'dash'])
        assert.ok(actions.includes(key), key);
    assert.equal(game.events[0].key, 'tut.done');
    assert.equal(saves.at(-1).progress.tutorialDone, true);
    t.diagnostic('Scripted tutorial finished in ' + ((i - 1) * dt).toFixed(2) + ' s');
});

test('early keys and stage presses cannot continue, button clicks and touch hints work', async (t) =>
{
    let ui;
    let button;
    let stage;
    let hint;

    ui = await start(t, 'early', []);
    button = ui.root.querySelector('#continue-tutorial');
    stage = ui.root.querySelector('#stage');
    stage.getBoundingClientRect = () => ({ left: 0, width: 360 });
    stage.setPointerCapture = () => {};
    hint = ui.root.querySelector('#jump-hint');
    press(ui, 'Space');
    button.dispatchEvent(new Event('click'));
    ui.view.frame(1000);
    assert.equal(button.hidden, true);
    ui.view.frame(5000);
    assert.equal(button.hidden, false);
    stage.dispatchEvent(Object.assign(new Event('pointerdown'), {
        pointerType: 'touch', pointerId: 1, button: 0, clientX: 240,
    }));
    ui.view.frame(5100);
    assert.equal(ui.view.game.tick, 0);
    button.dispatchEvent(new Event('click'));
    ui.view.frame(5120);
    assert.equal(ui.view.game.tutorial.lesson.beat, 'practice');
    assert.equal(hint.textContent, translate('en', 'hint.move.touch'));
    assert.equal(ui.root.querySelector('#speech-text').textContent, hint.textContent);
    press(ui, 'KeyD');
    ui.view.frame(5150);
    assert.equal(hint.textContent, translate('en', 'hint.move.keys'));
});

test('double Space reveals the explanation and double Enter reveals the praise', async (t) =>
{
    let ui;
    let button;
    let spoken;
    let i;

    ui = await start(t, 'double-key', []);
    button = ui.root.querySelector('#continue-tutorial');
    spoken = ui.root.querySelector('#speech .speech-line .spoken');
    press(ui, 'Space', 20);
    press(ui, 'Space', 120, true);
    assert.equal(button.hidden, true);
    press(ui, 'Space', 170);
    assert.equal(button.hidden, false);
    assert.equal(spoken.textContent, translate('en', 'tut2.run'));
    ui.view.frame(180);
    assert.equal(ui.view.game.tutorial.lesson.beat, 'explain');
    press(ui, 'Enter', 190);
    press(ui, 'KeyD', 190);
    for (i = 12; i < 240 && ui.view.game.tutorial.lesson.beat !== 'success'; i++)
        ui.view.frame(i * dt * 1000);
    assert.equal(ui.view.game.tutorial.lesson.beat, 'success');
    press(ui, 'Enter', 4100);
    assert.equal(button.hidden, true);
    press(ui, 'Enter', 4310);
    assert.equal(button.hidden, false);
    assert.equal(spoken.textContent, translate('en', 'tut2.run_ok'));
});
