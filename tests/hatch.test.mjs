import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHatch } from '../src/ui/hatch.js';
import { SPECIES } from '../src/species.js';

test('hatching draws the shell, chips, stand frame and caption, with a still reveal for reduced motion', async (t) =>
{
    let calls;
    let ctx;
    let elements;
    let panel;
    let announcement;
    let reduced;
    let update;
    let flow;
    let frame;
    let i;

    calls = [];
    ctx = new Proxy({ canvas: { width: 576, height: 480 } }, {
        get(target, key)
        {
            if (key === 'createRadialGradient')
                return (() => ({ addColorStop() {} }));
            return (target[key] ?? ((...args) => calls.push([key, ...args])));
        },
    });
    elements = { div: { style: {} }, p: {}, h2: {}, canvas: { getContext: () => ctx } };
    announcement = {};
    panel = { querySelector: key => elements[key] };
    globalThis.window = { matchMedia: () => ({ matches: reduced }) };
    globalThis.document = { createElement: () => ({ getContext: () => ({
        drawImage() {}, getImageData: () => ({ data: [] }), putImageData() {},
    }) }) };
    globalThis.Image = class { decode() {} };
    t.after(() =>
    {
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.Image;
    });
    flow = { screen: 'hatch', hatch: 'orhun', lang: 'tr' };
    for (reduced of [false, true])
    {
        calls = [];
        update = createHatch({
            querySelector: key => key === '#hatch' ? panel : announcement,
        }, action => calls.push([action]));
        update(flow, 0);
        await new Promise(resolve => setImmediate(resolve));
        for (i = 0; i < 41; i++)
        {
            if (update(flow, 0.1))
                break;
        }
        assert.equal(calls.some(call => call[0] === 'bezierCurveTo'), !reduced);
        assert.equal(calls.some(call => call[0] === 'fillRect'), !reduced);
        frame = SPECIES.orhun.stages[0].frames.stand;
        assert.deepEqual(calls.find(call => call[0] === 'drawImage').slice(2, 6), [frame.x, frame.y, frame.w, frame.h]);
        assert.equal(elements.h2.textContent, 'Orhun');
        assert.match(elements.p.textContent, /Orhun/);
        assert.equal(announcement.textContent, 'Orhun. ' + elements.p.textContent);
        update({ screen: 'selection' }, 0);
        assert.equal(announcement.textContent, '');
        assert.deepEqual(calls.at(-1), ['hatchEnd']);
        assert.ok(i >= 39 && i <= 40);
    }
});
