import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlow, transition } from '../src/app-flow.js';
import { createFight, SPEED, stepFight } from '../src/boss/fight.js';
import { parseParams } from '../src/params.js';
import { loadSave } from '../src/save.js';
import { leashOrigin, stickVector } from '../src/stick.js';
import { flightInput, stickRadius } from '../src/ui/flight-input.js';

const WIDTH = 400;
const RADIUS = stickRadius(WIDTH);

function rig(t, controls = 'stick')
{
    let stage;
    let input;

    globalThis.window = new EventTarget();
    t.after(() => delete globalThis.window);
    stage = new EventTarget();
    stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: 800 });
    stage.setPointerCapture = () => {};
    input = flightInput(stage, { clear() {}, consumePresses() {}, device: () => 'touch' }, () => 'boss', () => controls);

    function send(type, id, x, y, pointer = 'touch')
    {
        stage.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
            pointerType: pointer, pointerId: id, button: 0, clientX: x, clientY: y,
        }));
    }

    return ({ input, send });
}

test('the stick has a dead centre, grows evenly to full tilt and never exceeds it', () =>
{
    let half;

    assert.deepEqual(stickVector(0, 0, 50), { x: 0, y: 0 });
    assert.deepEqual(stickVector(5, 0, 50), { x: 0, y: 0 });
    half = stickVector(0, -28.5, 50);
    assert.ok(Math.abs(half.y + 0.5) < 1e-9);
    assert.equal(half.x, 0);
    assert.ok(Math.abs(Math.hypot(...Object.values(stickVector(300, -400, 50))) - 1) < 1e-9);
});

test('the base trails a thumb that runs away and stays put for one that does not', () =>
{
    let origin;
    let moved;

    origin = { x: 100, y: 100 };
    assert.equal(leashOrigin(origin, { x: 150, y: 100 }, 50), origin);
    moved = leashOrigin(origin, { x: 300, y: 100 }, 50);
    assert.ok(Math.abs(moved.x - 235) < 1e-9);
    assert.equal(moved.y, 100);
});

test('the left thumb steers from wherever it lands while the right one dashes', (t) =>
{
    let input;
    let send;

    ({ input, send } = rig(t));
    send('pointerdown', 1, 90, 500);
    assert.deepEqual(input.read().stick, { x: 0, y: 0 });
    send('pointermove', 1, 90 + RADIUS, 500);
    assert.deepEqual(input.read().stick, { x: 1, y: 0 });
    assert.equal(input.read().dash, false);
    assert.equal(input.read().dx, 0);
    send('pointerdown', 2, 330, 620);
    send('pointermove', 2, 200, 620);
    assert.equal(input.read().dash, true);
    assert.deepEqual(input.read().stick, { x: 1, y: 0 });
    send('pointerup', 2, 200, 620);
    input.consumePresses();
    assert.equal(input.read().dash, false);
    assert.deepEqual(input.read().stick, { x: 1, y: 0 });
    send('pointerup', 1, 90 + RADIUS, 500);
    assert.deepEqual(input.read().stick, { x: 0, y: 0 });
});

test('pausing lets go of the stick, and a mouse or the drag setting still drags', (t) =>
{
    let input;
    let send;

    ({ input, send } = rig(t));
    send('pointerdown', 1, 90, 500);
    send('pointermove', 1, 20, 500);
    input.clear();
    assert.deepEqual(input.read().stick, { x: 0, y: 0 });
    send('pointerdown', 3, 90, 500, 'mouse');
    send('pointermove', 3, 100, 500, 'mouse');
    assert.ok(input.read().dx > 0);
    ({ input, send } = rig(t, 'drag'));
    send('pointerdown', 1, 300, 500);
    assert.equal(input.read().dash, false);
    send('pointermove', 1, 310, 490);
    assert.ok(input.read().dx > 0 && input.read().dy < 0);
    assert.deepEqual(input.read().stick, { x: 0, y: 0 });
});

test('half tilt flies at half speed and a dash follows the stick', () =>
{
    let p;
    let game;
    let half;
    let full;
    let dash;

    p = parseParams('');
    game = createFight('stick', p);
    half = stepFight(game, { stick: { x: 0.5, y: 0 } });
    full = stepFight(game, { stick: { x: 0, y: -1 } });
    assert.ok(Math.abs(half.player.x - game.player.x - SPEED * p.rules.step / 2) < 1e-9);
    assert.ok(Math.abs(game.player.y - full.player.y - SPEED * p.rules.step) < 1e-9);
    dash = stepFight(game, { dash: true, stick: { x: -0.4, y: 0.2 } });
    assert.equal(dash.player.facing, -1);
    assert.deepEqual(dash.events[0], { type: 'player_dash', direction: -1 });
});

test('Settings switches between stick and drag and ignores anything else', () =>
{
    let flow;
    let settings;

    flow = { ...createFlow('', loadSave(), 'en', 'flight'), screen: 'main' };
    assert.equal(flow.save.settings.flight, 'stick');
    settings = transition(flow, 'settings');
    assert.equal(transition(settings, 'flight', 'stick'), settings);
    assert.equal(transition(settings, 'flight', 'tilt'), settings);
    settings = transition(settings, 'flight', 'drag');
    assert.equal(settings.save.settings.flight, 'drag');
});
