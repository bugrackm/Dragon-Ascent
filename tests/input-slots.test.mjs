import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInput } from '../src/input.js';

function send(target, type, fields)
{
    let event;

    event = Object.assign(new Event(type, { cancelable: true, bubbles: true }), fields);
    target.dispatchEvent(event);
    return (event);
}

test('number row and numpad select once without starting or using', (t) =>
{
    let input;
    let code;
    let slot;
    let event;

    globalThis.window = new EventTarget();
    t.after(() => delete globalThis.window);
    input = createInput(new EventTarget(), new EventTarget());
    for ([code, slot] of [['Digit1', 0], ['Digit2', 1], ['Numpad1', 0], ['Numpad2', 1]])
    {
        event = send(window, 'keydown', { code });
        assert.ok(event.defaultPrevented);
        assert.deepEqual(input.read(), { left: false, right: false, start: false, use: false, swipe: 0, slot, skip: false });
        input.consumePresses();
        send(window, 'keydown', { code, repeat: true });
        assert.equal(input.read().slot, undefined);
    }
});

test('a second finger selects without steering or flicking, while the first can still flick up', (t) =>
{
    let input;
    let stage;
    let group;
    let touch;
    let down;

    globalThis.window = new EventTarget();
    t.after(() => delete globalThis.window);
    stage = new EventTarget();
    stage.getBoundingClientRect = () => ({ left: 0, width: 320 });
    stage.setPointerCapture = () => {};
    group = new EventTarget();
    group.closest = () => ({ dataset: { slot: '1' } });
    input = createInput(stage, group);
    touch = { pointerType: 'touch', pointerId: 1, button: 0, clientX: 12, clientY: 240 };
    send(stage, 'pointerdown', touch);
    input.consumePresses();

    touch = { ...touch, pointerId: 2, clientX: 180 };
    down = send(group, 'pointerdown', touch);
    assert.ok(down.cancelBubble);
    send(stage, 'pointerup', { ...touch, clientY: 100 });
    assert.deepEqual(input.read(), { left: true, right: false, start: false, use: false, swipe: 0, slot: 1, skip: false });
    input.consumePresses();
    send(group, 'click', { detail: 1 });
    assert.equal(input.read().slot, undefined);
    send(stage, 'pointerup', { ...touch, pointerId: 1, clientX: 12, clientY: 180 });
    assert.equal(input.read().use, true);
    assert.equal(input.read().left, false);
});

test('coarse pointer defaults and the last device picks the hints', (t) =>
{
    let stage;
    let input;

    globalThis.window = new EventTarget();
    t.after(() => delete globalThis.window);
    window.matchMedia = (query) =>
    {
        assert.equal(query, '(pointer: coarse)');
        return ({ matches: true });
    };
    stage = new EventTarget();
    stage.getBoundingClientRect = () => ({ left: 0, width: 320 });
    stage.setPointerCapture = () => {};
    input = createInput(stage, new EventTarget());
    assert.equal(input.device(), 'touch');
    send(window, 'keydown', { code: 'Space' });
    assert.equal(input.device(), 'keys');
    send(stage, 'pointerdown', { pointerType: 'touch', pointerId: 1, button: 0, clientX: 24 });
    assert.equal(input.device(), 'touch');
    send(stage, 'pointerdown', { pointerType: 'mouse', pointerId: 2, button: 0, clientX: 230 });
    assert.equal(input.device(), 'keys');
    assert.equal(input.read().right, true);
});

test('skip consumes presses while keeping the other thumb and held keys', (t) =>
{
    let stage;
    let skip;
    let input;
    let event;

    globalThis.window = new EventTarget();
    t.after(() => delete globalThis.window);
    stage = new EventTarget();
    stage.getBoundingClientRect = () => ({ left: 0, width: 320 });
    stage.setPointerCapture = () => {};
    skip = new EventTarget();
    input = createInput(stage, new EventTarget(), skip);
    send(window, 'keydown', { code: 'KeyA' });
    send(window, 'keydown', { code: 'Space' });
    send(window, 'keydown', { code: 'Digit2' });
    send(stage, 'pointerdown', { pointerType: 'touch', pointerId: 1, button: 0, clientX: 230 });
    event = send(skip, 'pointerdown', { button: 0 });
    assert.ok(event.cancelBubble);
    event = send(skip, 'keydown', { code: 'Space' });
    assert.ok(event.cancelBubble);
    event = send(skip, 'click', {});
    assert.ok(event.cancelBubble);
    assert.deepEqual(input.read(), { left: false, right: true, start: false, use: false, swipe: 0, slot: undefined, skip: true });
    input.consumePresses();
    assert.deepEqual(input.read(), { left: false, right: true, start: false, use: false, swipe: 0, slot: undefined, skip: false });
    send(stage, 'pointercancel', { pointerId: 1 });
    assert.equal(input.read().left, true);
    send(window, 'keyup', { code: 'KeyA' });
    assert.deepEqual(input.read(), { left: false, right: false, start: false, use: false, swipe: 0, slot: undefined, skip: false });
});
