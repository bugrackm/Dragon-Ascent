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
        assert.deepEqual(input.read(), { left: false, right: false, start: false, use: false, swipe: 0, slot });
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
    assert.deepEqual(input.read(), { left: true, right: false, start: false, use: false, swipe: 0, slot: 1 });
    input.consumePresses();
    send(group, 'click', { detail: 1 });
    assert.equal(input.read().slot, undefined);
    send(stage, 'pointerup', { ...touch, pointerId: 1, clientX: 12, clientY: 180 });
    assert.equal(input.read().use, true);
    assert.equal(input.read().left, false);
});
