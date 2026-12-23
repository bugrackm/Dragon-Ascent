import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInput } from '../src/input.js';
import { guardTouches } from '../src/ui/touch-guard.js';

function touchOn(stage, control)
{
    let event;

    event = new Event('touchstart', { cancelable: true, bubbles: true });
    Object.defineProperty(event, 'target', { value: { closest: () => control } });
    stage.dispatchEvent(event);
    return (event.defaultPrevented);
}

test('iOS loupe: a touch on the playfield is cancelled only while playing, controls keep their click', () =>
{
    let stage;
    let playing;

    stage = new EventTarget();
    playing = true;
    guardTouches(stage, () => playing);
    assert.equal(touchOn(stage, null), true);
    assert.equal(touchOn(stage, { id: 'pause-run' }), false);
    playing = false;
    assert.equal(touchOn(stage, null), false);
});

test('a playfield tap reaches the speech by touch, because its cancelled touchstart makes no click', (t) =>
{
    let stage;
    let input;
    let presses;
    let type;
    let event;

    globalThis.window = new EventTarget();
    t.after(() => delete globalThis.window);
    stage = new EventTarget();
    stage.getBoundingClientRect = () => ({ left: 0, width: 320 });
    stage.setPointerCapture = () => {};
    presses = [];
    input = createInput(stage, new EventTarget(), undefined, () => true, undefined,
        (time, kind) => presses.push(kind));
    for (type of ['touch', 'mouse'])
    {
        event = Object.assign(new Event('pointerdown', { cancelable: true }),
            { pointerType: type, pointerId: 1, button: 0, clientX: 24, clientY: 200 });
        stage.dispatchEvent(event);
    }
    assert.deepEqual(presses, ['touch']);
    assert.equal(input.read().left, true);
});
