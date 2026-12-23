import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAP_FRAMES } from '../src/dragon.js';
import { createMenuDragon, menuFlight, menuWing } from '../src/render/menu-dragon.js';
import { fitMenuView } from '../src/render/menu.js';

const FRAME = { x: 0, y: 0, w: 120, h: 90, anchor_x: 60, foot_y: 80 };

function recorder()
{
    let ctx;

    ctx = {
        depth: 0, clips: 0, draws: [], made: 0,
        save() { ctx.depth++; }, restore() { ctx.depth--; },
        beginPath() {}, rect() {}, moveTo() {}, lineTo() {}, closePath() {},
        translate() {}, scale() {}, rotate() {}, fillRect() {},
        clip(rule)
        {
            assert.equal(rule, 'evenodd');
            ctx.clips++;
        },
        drawImage(image) { ctx.draws.push(image); },
    };
    return (ctx);
}

function dragon(t, theme)
{
    let ctx;
    let frames;
    let name;

    ctx = recorder();
    globalThis.document = {
        createElement()
        {
            let canvas;

            ctx.made++;
            canvas = { width: 0, height: 0, getContext: () => Object.assign(recorder(), { canvas }) };
            return (canvas);
        },
    };
    t.after(() => delete globalThis.document);
    frames = { glide: FRAME };
    for (name of FLAP_FRAMES)
        frames[name] = FRAME;
    return ({ ctx, draw: createMenuDragon(ctx, theme, { frames }, {}) });
}

test('the flight is one smooth closed lap that stays between the title and the buttons on a phone', () =>
{
    let theme;
    let time;
    let flight;
    let previous;
    let view;
    let x;
    let y;

    for (theme of ['light', 'dark'])
    {
        previous = null;
        view = {};
        for (time = 0; time < 34; time += 1 / 30)
        {
            flight = menuFlight(theme, time);
            fitMenuView(view, 414, 896, theme === 'dark', time);
            x = view.left + flight.x * view.w;
            y = view.top + flight.y * view.h;
            assert.ok(x > 20 && x < 394, theme + ' x ' + x);
            assert.ok(y > 245 && y < 400, theme + ' y ' + y);
            if (previous)
                assert.ok(Math.hypot(flight.x - previous.x, flight.y - previous.y) < 0.004);
            if (previous && previous.facing !== flight.facing)
                assert.equal(flight.turn, 0.3);
            previous = flight;
        }
    }
});

test('the wings beat, then rest', () =>
{
    let seen;
    let time;

    seen = new Set();
    for (time = 0; time < 5.2; time += 0.05)
        seen.add(menuWing(time));
    assert.deepEqual([...seen].sort(), [...FLAP_FRAMES, 'glide'].sort());
    assert.equal(menuWing(4), 'glide');
});

test('it is cut out only behind the tower and makes its pictures once', (t) =>
{
    let scene;
    let view;
    let made;

    scene = dragon(t, 'light');
    view = {};
    fitMenuView(view, 414, 896, false, 0);
    made = scene.ctx.made;
    assert.equal(made, 10);
    scene.draw(view, 0);
    assert.equal(scene.ctx.clips, 0);
    scene.draw(view, 8.5);
    assert.equal(scene.ctx.clips, 1);
    assert.equal(scene.ctx.draws.length, 2);
    assert.notEqual(scene.ctx.draws[0], scene.ctx.draws[1]);
    assert.equal(scene.ctx.depth, 0);
    assert.equal(scene.ctx.made, made);
});
