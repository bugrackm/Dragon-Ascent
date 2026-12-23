import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParams } from '../src/params.js';
import { createRenderer } from '../src/render/index.js';
import { launch } from './launch.mjs';

function fixture(t)
{
    let elements;
    let writes;

    function tracked(values)
    {
        return (new Proxy(values, {
            set(target, key, value)
            {
                writes.push([key, value]);
                target[key] = value;
                return (true);
            },
        }));
    }

    function element(tag)
    {
        let node;
        let ctx;
        let classes;
        let children;

        classes = new Set();
        children = [];
        node = tracked({
            width: 540, height: 960, clientWidth: 390, hidden: false, textContent: '',
            style: tracked({
                setProperty(name, value)
                {
                    this[name] = String(value);
                },
                getPropertyValue(name)
                {
                    return (this[name] ?? '');
                },
            }),
            dataset: tracked({}),
            classList: {
                contains(name)
                {
                    return (classes.has(name));
                },
                toggle(name, active)
                {
                    writes.push([name, active]);
                    if (active)
                        classes.add(name);
                    else
                        classes.delete(name);
                },
            },
            children,
            get firstElementChild()
            {
                return (children[0]);
            },
            get lastElementChild()
            {
                return (children.at(-1));
            },
            append(...items)
            {
                children.push(...items);
            },
            getAttribute(name)
            {
                return (this[name] ?? null);
            },
            setAttribute(name, value)
            {
                this[name] = value;
            },
            getContext()
            {
                return (ctx);
            },
        });
        ctx = new Proxy({
            canvas: node, globalAlpha: 1,
            createLinearGradient()
            {
                return ({ addColorStop() {} });
            },
            createRadialGradient()
            {
                return ({ addColorStop() {} });
            },
            getImageData()
            {
                return ({ data: [] });
            },
        }, {
            get(target, key)
            {
                return (target[key] ?? (() => {}));
            },
        });
        if (tag.startsWith('#effect-'))
        {
            node.append(element('span'), element('span'));
            node.lastElementChild.append(element('span'));
        }
        return (node);
    }

    elements = new Map();
    writes = [];
    globalThis.document = {
        createElement: element,
        querySelector(tag)
        {
            if (!elements.has(tag))
                elements.set(tag, element(tag));
            return (elements.get(tag));
        },
        querySelectorAll()
        {
            return ([]);
        },
        fonts: { load() {} },
    };
    globalThis.window = { matchMedia: () => ({ matches: true }) };
    globalThis.Image = class
    {
        width = 1;
        height = 1;
        async decode()
        {
            if (this.src.startsWith('assets/backdrop/'))
                throw new Error('No backdrop in the HUD fixture');
        }
    };
    t.after(() =>
    {
        delete globalThis.document;
        delete globalThis.window;
        delete globalThis.Image;
    });
    return ({ element, writes, elements });
}

for (const debug of [false, true])
{
    test('unchanged HUD frames make no DOM writes with debug ' + (debug ? 'on' : 'off'), async t =>
    {
        let ui;
        let p;
        let game;
        let render;
        let formats;

        ui = fixture(t);
        p = parseParams('?duvar=0&debug=' + Number(debug));
        game = launch('hud-writes', p, 960);
        game.grounded = true;
        formats = 0;
        game.player.boostLeft = {
            valueOf()
            {
                return (1);
            },
            toFixed(digits)
            {
                formats++;
                return ((1).toFixed(digits));
            },
        };
        render = await createRenderer(ui.element('canvas'), p, game.cameraY, false, 'en', game.mode);
        render(game, 1, 0, false);
        assert.equal(formats > 0, debug);
        if (debug)
            assert.match(ui.elements.get('#stats').textContent, /Effects: boost 1\.0s/);
        ui.writes.length = 0;
        render(game, 1, 0, false);
        assert.deepEqual(ui.writes, []);
        game.inventory = { ...game.inventory, slots: game.inventory.slots.slice() };
        render(game, 1, 0, false);
        assert.deepEqual(ui.writes, []);
        render(game, 1, 0.2, false);
        ui.writes.length = 0;
        render(game, 1, 0.2, false);
        assert.deepEqual(ui.writes, []);
        game.player.boostLeft = 0;
        game.player.vx = p.maxSpeed;
        render(game, 1, 0, true);
        assert.equal(ui.elements.get('#effect-boost').hidden, true);
        assert.equal(ui.elements.get('#item-slots').hidden, true);
        assert.equal(ui.elements.get('#speed-fill').style.getPropertyValue('--speed'), '1');
    });
}
