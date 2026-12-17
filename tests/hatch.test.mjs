import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hatchParticles, hatchStateAt } from '../src/hatch.js';
import { sizeHatch } from '../src/render/hatch.js';
import { createHatch } from '../src/ui/hatch.js';
import { SPECIES } from '../src/species.js';

test('the egg fades in, knocks harder, then gives way to a flash, pop and idle caption', () =>
{
    let state;
    let time;
    let strength;

    state = hatchStateAt(0, false, true);
    assert.equal(state.egg, true);
    assert.equal(state.fade, 0);
    assert.equal(state.scale, 0.92);
    state = hatchStateAt(0.5, false, true);
    assert.equal(state.fade, 1);
    assert.equal(state.scale, 1);
    assert.equal(state.cracks, 0);
    strength = 0;
    for (time of [0.56, 1.1, 1.54, 1.91])
    {
        state = hatchStateAt(time, false, true);
        assert.ok(Math.abs(state.knock) > strength);
        strength = Math.abs(state.knock);
    }
    state = hatchStateAt(2.09, false, true);
    assert.equal(state.egg, true);
    assert.ok(state.cracks > 0.99);
    state = hatchStateAt(2.1, false, true);
    assert.equal(state.egg, false);
    assert.equal(state.flash, 1);
    assert.ok(Math.abs(state.scale - 0.86) < 1e-9);
    state = hatchStateAt(2.48, false, true);
    assert.ok(state.flash > 0 && state.flash < 1);
    assert.ok(state.scale > 1);
    assert.equal(state.caption, false);
    state = hatchStateAt(2.7, false, true);
    assert.equal(state.caption, true);
    assert.equal(state.scale, 1);
    assert.equal(state.flash, undefined);
    assert.ok(hatchStateAt(3.1, false, true).scale > 1.014);
    assert.ok(hatchStateAt(3.9, false, true).scale < 0.986);
});

test('canvas backing dimensions follow the CSS box and cap the pixel ratio at three', () =>
{
    let canvas;

    canvas = { getBoundingClientRect: () => ({ width: 289.5, height: 241.25 }) };
    sizeHatch(canvas, 1.5);
    assert.deepEqual([canvas.width, canvas.height], [434, 362]);
    sizeHatch(canvas, 4);
    assert.deepEqual([canvas.width, canvas.height], [869, 724]);
    sizeHatch(canvas);
    assert.deepEqual([canvas.width, canvas.height], [290, 241]);
});

test('shards, chips and sparkles repeat for a species seed', () =>
{
    let particles;
    let stone;
    let shards;

    particles = hatchParticles('orhun');
    assert.deepEqual(particles, hatchParticles('orhun'));
    assert.notDeepEqual(particles.stones, hatchParticles('sema').stones);
    shards = 0;
    for (stone of particles.stones)
    {
        if (stone.start === 2.1)
            shards++;
    }
    assert.equal(shards, 16);
    assert.ok(particles.stones.length > shards);
    assert.ok(particles.sparkles.length > 0);
});

function mockCanvas()
{
    let calls;
    let canvas;
    let ctx;

    calls = [];
    canvas = {
        calls, getContext: () => ctx,
        getBoundingClientRect: () => ({ width: 480, height: 400 }),
    };
    ctx = new Proxy({ canvas }, {
        get(target, key)
        {
            if (key === 'getImageData')
                return (() => ({ data: new Uint8ClampedArray([27, 147, 29, 255]) }));
            if (key === 'createRadialGradient')
                return (() => ({ addColorStop() {} }));
            return (target[key] ?? ((...args) => calls.push([key, ...args])));
        },
    });
    return (canvas);
}

function setup(t, reduced, id = 'orhun')
{
    let canvas;
    let layer;
    let elements;
    let panel;
    let announcement;
    let flow;
    let actions;
    let update;
    let paths;

    canvas = mockCanvas();
    layer = mockCanvas();
    paths = [];
    actions = [];
    elements = { div: { style: {} }, p: {}, h2: {}, canvas, button: { dataset: { i18n: 'tut.skip' }, textContent: 'Atla' } };
    announcement = {};
    panel = { querySelector: key => elements[key] };
    globalThis.window = { devicePixelRatio: 3, matchMedia: () => ({ matches: reduced }) };
    globalThis.document = { createElement: () => layer };
    globalThis.Image = class
    {
        decode()
        {
            paths.push(this.src);
            this.width = 678;
            if (this.src.endsWith('egg.webp'))
                this.width = 721;
            this.height = 720;
        }
    };
    t.after(() =>
    {
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.Image;
    });
    flow = { screen: 'hatch', hatch: id, lang: 'tr' };
    update = createHatch({
        querySelector: key => key === '#hatch' ? panel : announcement,
    }, action => actions.push(action));
    return ({ canvas, layer, elements, announcement, flow, actions, update, paths });
}

async function openScene(scene)
{
    scene.update(scene.flow, 0);
    await new Promise(resolve => setImmediate(resolve));
    scene.update(scene.flow, 0);
}

test('the panel clips seams to the egg, reveals the painting at native size and announces the card', async (t) =>
{
    let scene;
    let call;
    let i;
    let images;

    scene = setup(t, false);
    await openScene(scene);
    assert.deepEqual(scene.paths, ['assets/hatch/orhun-egg.webp', 'assets/hatch/orhun-hatched.webp']);
    assert.equal(scene.elements.div.style.visibility, 'hidden');
    images = [];
    for (i = 1; i <= 43; i++)
    {
        if (scene.update(scene.flow, 0.1))
            break;
        if (i === 24)
            assert.equal(scene.elements.div.style.visibility, 'hidden');
        if (i === 28)
            assert.equal(scene.elements.div.style.visibility, 'visible');
    }
    for (call of scene.canvas.calls)
    {
        if (call[0] !== 'drawImage')
            continue;
        assert.ok(call[8] <= call[4] && call[9] <= call[5]);
        if (images.at(-1) !== call[1])
            images.push(call[1]);
    }
    assert.equal(images.length, 3);
    assert.equal(images[0].src, SPECIES.orhun.hatch.egg);
    assert.equal(images[1], scene.layer);
    assert.equal(scene.layer.getContext().globalCompositeOperation, 'source-atop');
    assert.equal(images[2].src, SPECIES.orhun.hatch.hatched);
    assert.equal(scene.elements.h2.textContent, 'Kayren');
    assert.match(scene.elements.p.textContent, /Kayren/);
    assert.equal(scene.announcement.textContent, 'Kayren. ' + scene.elements.p.textContent);
    assert.equal(i, 44);
    assert.equal(scene.elements.button.dataset.i18n, 'tut2.continue');
    assert.equal(scene.elements.button.textContent, 'Devam');
    for (i = 0; i < 20; i++)
        assert.equal(scene.update(scene.flow, 0.1), false);
    assert.deepEqual(scene.actions, []);
    scene.update({ screen: 'selection' }, 0);
    assert.equal(scene.announcement.textContent, '');
});

test('reduced motion opens directly on the still painting and caption', async (t) =>
{
    let scene;
    let state;

    state = hatchStateAt(0, true, true);
    assert.deepEqual(state, hatchStateAt(2.1, true, true));
    assert.deepEqual(state, hatchStateAt(3.2, true, true));
    scene = setup(t, true);
    await openScene(scene);
    assert.deepEqual(scene.paths, [SPECIES.orhun.hatch.hatched]);
    assert.equal(scene.elements.div.style.visibility, 'visible');
    assert.match(scene.announcement.textContent, /Kayren/);
    assert.equal(scene.canvas.calls.find(call => call[0] === 'drawImage')[1].src, scene.paths[0]);
    assert.equal(scene.layer.calls.length, 0);
});

test('Pamryn and Tufryn reveal their own egg and hatch paintings with their captions', async (t) =>
{
    let id;
    let name;
    let scene;
    let i;
    let call;

    for ([id, name] of [['sema', 'Pamryn'], ['bora', 'Tufryn']])
    {
        scene = setup(t, false, id);
        await openScene(scene);
        assert.deepEqual(scene.paths, ['assets/hatch/' + id + '-egg.webp', 'assets/hatch/' + id + '-hatched.webp']);
        assert.equal(scene.canvas.calls.find(entry => entry[0] === 'drawImage')[1].src, scene.paths[0]);
        for (i = 0; i < 28; i++)
            scene.update(scene.flow, 0.1);
        call = scene.canvas.calls.findLast(entry => entry[0] === 'drawImage');
        assert.equal(call[1].src, scene.paths[1]);
        assert.equal(scene.elements.h2.textContent, name);
        assert.ok(scene.announcement.textContent.startsWith(name + '. Ben ' + name));
    }
});

test('a species without a painting shows the stage zero stand frame without enlarging it', async (t) =>
{
    let scene;
    let stage;
    let frame;
    let call;

    stage = SPECIES.zeryn.stages[0];
    frame = stage.frames.stand;
    scene = setup(t, false, 'zeryn');
    await openScene(scene);
    call = scene.canvas.calls.find(entry => entry[0] === 'drawImage');
    assert.deepEqual(scene.paths, [stage.atlas]);
    assert.equal(call[1].src, stage.atlas);
    assert.deepEqual(call.slice(2, 6), [frame.x, frame.y, frame.w, frame.h]);
    assert.deepEqual(call.slice(8), [frame.w, frame.h]);
});

test('leaving during decode cancels a pending reveal', async (t) =>
{
    let scene;

    scene = setup(t, false);
    scene.update(scene.flow, 0);
    scene.update({ screen: 'selection' }, 0);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(scene.announcement.textContent, '');
    assert.equal(scene.elements.div.style.visibility, 'hidden');
    assert.deepEqual(scene.actions, []);
});

test('each species lights its egg seams in its own colours', async (t) =>
{
    let scene;
    let i;
    let light;

    scene = setup(t, false, 'bora');
    await openScene(scene);
    for (i = 0; i < 15; i++)
        scene.update(scene.flow, 0.1);
    light = SPECIES.bora.hatch.light;
    assert.notEqual(light.shadow, SPECIES.orhun.hatch.light.shadow);
    assert.equal(scene.layer.getContext().shadowColor, light.shadow);
    assert.equal(scene.layer.getContext().strokeStyle, light.core);
});
