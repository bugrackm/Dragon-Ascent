import { sampleFlick } from '../flick.js';
import { clamp, DEFAULTS } from '../params.js';
import { leashOrigin, stickVector } from '../stick.js';

const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight']);
// Left of this line a thumb steers, right of it a tap dashes.
const DASH_SIDE = 0.55;

export function stickRadius(width)
{
    return (clamp(width * 0.13, 44, 66));
}

export function flightInput(stage, climbing, mode, controls = () => 'drag', pad = null, canvas = null)
{
    let keys;
    let pointer;
    let last;
    let flick;
    let dx;
    let dy;
    let dash;
    let swipe;
    let stick;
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
        stick = null;
        keys.clear();
        climbing.clear();
        consumePresses();
    }

    function steer()
    {
        if (!stick)
            return ({ x: 0, y: 0 });
        return (stickVector(stick.at.x - stick.origin.x, stick.at.y - stick.origin.y, stick.radius));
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
            dx, dy, dash, swipe, stick: steer(),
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

        current = point(event);
        if (stick && event.pointerId === stick.id)
        {
            stick.at = current;
            stick.origin = leashOrigin(stick.origin, current, stick.radius);
            return;
        }
        if (event.pointerId !== pointer)
            return;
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

    function pressPad(event)
    {
        let rect;
        let at;

        rect = stage.getBoundingClientRect();
        if (event.clientX >= rect.left + rect.width * DASH_SIDE)
        {
            dash = true;
            return;
        }
        if (stick)
            return;
        at = point(event);
        stick = { id: event.pointerId, origin: at, at, radius: stickRadius(rect.width) };
        stage.setPointerCapture(event.pointerId);
    }

    // Draws the pad where the thumb is, or waiting in the corner.
    function show()
    {
        let rect;
        let offset;
        let hidden;
        let layout;

        if (!pad)
            return;
        hidden = mode() !== 'boss' || controls() !== 'stick' || climbing.device() !== 'touch';
        if (pad.hidden !== hidden)
        {
            pad.hidden = hidden;
            layout = hidden ? '' : 'stick';
            canvas.dataset.pad = layout;
        }
        if (hidden)
            return;
        rect = stage.getBoundingClientRect();
        pad.style.setProperty('--radius', stickRadius(rect.width) + 'px');
        pad.dataset.held = String(!!stick);
        offset = steer();
        pad.style.setProperty('--x', offset.x);
        pad.style.setProperty('--y', offset.y);
        if (stick)
        {
            pad.style.left = stick.origin.x - rect.left + 'px';
            pad.style.top = stick.origin.y - rect.top + 'px';
        }
        else
        {
            pad.style.left = '';
            pad.style.top = '';
        }
    }

    keys = new Set();
    clear();
    stage.addEventListener('pointerdown', (event) =>
    {
        if (mode() !== 'boss' || event.button !== 0)
            return;
        if (controls() === 'stick' && event.pointerType === 'touch')
        {
            event.preventDefault();
            pressPad(event);
            return;
        }
        if (pointer !== null)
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
            if (event.pointerId === stick?.id)
                stick = null;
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
    return ({ read, clear, consumePresses, show, device: climbing.device });
}
