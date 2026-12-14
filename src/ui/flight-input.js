import { sampleFlick } from '../flick.js';
import { DEFAULTS } from '../params.js';

const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight']);

export function flightInput(stage, climbing, mode)
{
    let keys;
    let pointer;
    let last;
    let flick;
    let dx;
    let dy;
    let dash;
    let swipe;
    let type;

    function consumePresses()
    {
        climbing.consumePresses();
        dx = 0;
        dy = 0;
        dash = false;
        swipe = 0;
    }

    function clear()
    {
        pointer = null;
        keys.clear();
        climbing.clear();
        consumePresses();
    }

    function read()
    {
        if (mode() !== 'boss')
            return (climbing.read());
        return ({
            left: keys.has('ArrowLeft') || keys.has('KeyA'),
            right: keys.has('ArrowRight') || keys.has('KeyD'),
            up: keys.has('ArrowUp') || keys.has('KeyW'),
            down: keys.has('ArrowDown') || keys.has('KeyS'),
            dx, dy, dash, swipe,
        });
    }

    function point(event)
    {
        return ({ x: event.clientX, y: event.clientY, time: event.timeStamp });
    }

    function drag(event)
    {
        let current;
        let scale;

        if (event.pointerId !== pointer)
            return;
        current = point(event);
        scale = DEFAULTS.rules.width / stage.getBoundingClientRect().width;
        dx += (current.x - last.x) * scale;
        dy += (current.y - last.y) * scale;
        last = current;
        flick = sampleFlick(flick, current);
        if (flick.swipe)
        {
            dash = true;
            swipe = flick.swipe;
        }
    }

    keys = new Set();
    clear();
    stage.addEventListener('pointerdown', (event) =>
    {
        if (mode() !== 'boss' || event.button !== 0 || pointer !== null)
            return;
        event.preventDefault();
        pointer = event.pointerId;
        last = point(event);
        flick = sampleFlick(null, last);
        stage.setPointerCapture(pointer);
    });
    stage.addEventListener('pointermove', drag);
    for (type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    {
        stage.addEventListener(type, (event) =>
        {
            if (event.type === 'pointerup')
                drag(event);
            if (event.pointerId === pointer)
                pointer = null;
        });
    }
    window.addEventListener('keydown', (event) =>
    {
        if (mode() !== 'boss' || !KEYS.has(event.code) || event.defaultPrevented)
            return;
        event.preventDefault();
        keys.add(event.code);
        if (!event.repeat && event.code.startsWith('Shift'))
            dash = true;
    });
    window.addEventListener('keyup', (event) =>
    {
        keys.delete(event.code);
    });
    window.addEventListener('blur', clear);
    return ({ read, clear, consumePresses, device: climbing.device });
}
