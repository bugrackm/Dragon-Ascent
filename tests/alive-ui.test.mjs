import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { counter, countUp } from '../src/ui/count-up.js';
import { afterStep, createFlow, transition } from '../src/app-flow.js';
import { loadSave } from '../src/save.js';
import { createMenus } from '../src/ui/menus.js';
import { boot, menuClick } from './game-entry-fixture.mjs';

function animate(frames, options)
{
    let effect;

    effect = {
        frames, options,
        cancel()
        {
            this.cancelled = true;
        },
    };
    this.effects ??= [];
    this.effects.push(effect);
    return (effect);
}

function motion(events, reduced)
{
    let times;

    times = { '--fall': 420, '--count': 500, '--earned': 250, '--total': 250,
        '--panel': 240, '--return': 150, '--stagger': 35, '--button-step': 45 };
    events.matchMedia = () => ({ matches: reduced });
    events.getComputedStyle = () => ({
        getPropertyValue(name)
        {
            if (name === '--settle')
                return ('ease-out');
            return ((times[name] ?? 180) + 'ms');
        },
    });
}

function fixture(t, reduced = false)
{
    let nodes;
    let panels;
    let sounds;
    let actions;
    let flow;
    let render;
    let save;
    let root;
    let id;

    function element(name)
    {
        let node;

        node = Object.assign(new EventTarget(), {
            id: name, dataset: {}, children: [], style: { setProperty() {} }, animate,
            querySelector: child => find(name + ' ' + child),
            querySelectorAll: selector => selector === '.panel' ? panels : [],
            getAttribute(key)
            {
                return (this[key]);
            },
            setAttribute(key, value)
            {
                if (key === 'aria-label')
                    this.labels = (this.labels ?? 0) + 1;
                this[key] = value;
            },
            focus()
            {
                this.focuses ??= [];
                this.focuses.push(this['aria-label']);
            },
            append(child)
            {
                this.children.push(child);
                child.remove = () =>
                {
                    let index;

                    index = this.children.indexOf(child);
                    if (index >= 0)
                        this.children.splice(index, 1);
                };
            },
        });
        return (node);
    }

    function find(selector)
    {
        if (!nodes.has(selector))
            nodes.set(selector, element(selector.slice(1)));
        return (nodes.get(selector));
    }

    function dispatch(action, value)
    {
        actions.push(action);
        flow = transition(flow, action, value);
        render(flow);
    }

    nodes = new Map();
    panels = [];
    sounds = [];
    actions = [];
    globalThis.window = new EventTarget();
    motion(window, reduced);
    t.after(() => delete globalThis.window);
    root = { querySelector: find, querySelectorAll: () => [], createElement: element, documentElement: {} };
    for (id of ['main', 'settings', 'over', 'pause', 'boss-result'])
        panels.push(find('#' + id));
    find('#over').children = [find('#result'), find('#record'), find('#cause'), find('#reward')];
    save = loadSave();
    save.progress.tutorialDone = true;
    save.progress.introSeen = true;
    save.wallet.scales = 100;
    flow = transition(createFlow('', save, 'en', 'alive'), 'climb');
    render = createMenus(root, dispatch, { play: name => sounds.push(name) });
    render(flow);
    flow = afterStep(flow, { ...flow.game, state: 'dead', floor: 80, coins: 20, chain: { best: 4 } });
    return ({ root, find, sounds, actions, flow, render });
}

test('panel opens once across save, language and hidden changes and returns faster from settings', t =>
{
    let ui;
    let main;
    let flow;
    let child;

    ui = fixture(t);
    main = ui.find('#main');
    child = ui.find('#extra');
    main.querySelectorAll = () => [ui.find('#climb'), child];
    flow = transition(ui.flow, 'menu', 'back');
    ui.render(flow);
    child.hidden = true;
    ui.render({ ...flow, save: { ...flow.save } });
    child.hidden = false;
    ui.render({ ...flow, lang: 'tr' });
    assert.equal(main.effects.length, 1);
    assert.equal(main.focuses.length, 1);
    assert.equal(child.effects.length, 1);
    assert.equal(child.effects[0].options.delay, 45);
    ui.render(transition(flow, 'settings'));
    ui.render(flow);
    assert.ok(main.effects[1].options.duration < main.effects[0].options.duration);
});

test('fall leaves tap retry active at the exact boundary before the panel appears', t =>
{
    let ui;

    ui = fixture(t);
    ui.flow.game.deadTicks = 47;
    ui.render(ui.flow);
    assert.equal(ui.find('#over').hidden, true);
    assert.equal(ui.find('#menus').hidden, false);
    menuClick(ui.root);
    assert.equal(ui.find('#menus').dataset.screen, 'over');
    ui.flow.game.deadTicks++;
    ui.render(ui.flow);
    menuClick(ui.root);
    assert.equal(ui.find('#menus').dataset.screen, 'play');
    assert.deepEqual(ui.sounds, []);
});

test('retry during the count cancels remaining numbers, shards and reward', t =>
{
    let ui;
    let partial;

    ui = fixture(t);
    ui.render(ui.flow);
    ui.flow.game.deadTicks = 51;
    ui.render(ui.flow);
    ui.render(ui.flow, 0.2);
    partial = ui.find('#result').textContent;
    assert.notEqual(partial, 'Floor 0');
    assert.notEqual(partial, 'Floor 80');
    ui.render({ ...ui.flow, lang: 'tr' });
    assert.equal(ui.find('#result').textContent, partial.replace('Floor', 'Kat'));
    ui.render(ui.flow);
    assert.equal(ui.find('#over').effects.length, 1);
    menuClick(ui.root);
    assert.equal(ui.find('#menus').dataset.screen, 'play');
    ui.render(transition(ui.flow, 'again'), 2);
    assert.equal(ui.find('#result').textContent, partial);
    assert.deepEqual(ui.sounds, []);
    assert.equal(ui.find('#record').children.length, 0);
});

test('one final announcement, sequential counts and one milestone for both records', t =>
{
    let ui;
    let panel;
    let record;
    let chain;
    let html;

    ui = fixture(t);
    panel = ui.find('#over');
    record = ui.find('#record');
    chain = ui.find('#longest-chain');
    ui.flow.game.deadTicks = 51;
    ui.render(ui.flow);
    assert.equal(ui.find('#result').textContent, 'Floor 0');
    assert.match(panel.focuses[0], /Floor 80.*\+20 Elder Scales.*Total: 120.*×4/);
    ui.render(ui.flow, 0.5);
    assert.equal(ui.find('#result').textContent, 'Floor 80');
    assert.equal(ui.find('#earned').textContent, '+0 Elder Scales');
    ui.render(ui.flow, 0.25);
    assert.equal(ui.find('#earned').textContent, '+20 Elder Scales');
    assert.equal(ui.find('#total').textContent, 'Total: 100');
    assert.deepEqual(ui.sounds, []);
    ui.render(ui.flow, 0.25);
    assert.equal(ui.find('#total').textContent, 'Total: 120');
    assert.ok(record.children.length >= 12 && record.children.length <= 16);
    assert.ok(chain.children.length > 0 && chain.children.length < record.children.length);
    ui.render({ ...ui.flow, save: { ...ui.flow.save } }, 2);
    assert.equal(panel.focuses.length, 1);
    assert.equal(panel.labels, 1);
    assert.deepEqual(ui.sounds, ['milestone']);
    menuClick(ui.root, 'again');
    assert.equal(record.children.length, 0);
    assert.equal(chain.children.length, 0);
    html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.match(html, /id="result" aria-hidden="true"/);
    assert.match(html, /id="reward" aria-hidden="true"/);
});

test('chain alone celebrates once, clears its burst and stays settled after shopping', t =>
{
    let ui;
    let chain;
    let shard;
    let id;
    let group;
    let count;
    let i;

    ui = fixture(t);
    ui.flow.game.deadTicks = 60;
    ui.flow.newBest = false;
    ui.render(ui.flow);
    ui.render(ui.flow, 1);
    chain = ui.find('#longest-chain');
    assert.ok(chain.children.length > 0);
    assert.equal(ui.find('#record').children.length, 0);
    for (shard of [...chain.children])
        shard.effects[0].onfinish();
    assert.equal(chain.children.length, 0);
    for ([id, count] of [['species', 4], ['abilities', 3], ['upgrades', 2]])
    {
        group = ui.find('#' + id);
        for (i = 0; i < count; i++)
            group.append(ui.find('#' + id + i));
    }
    ui.render(transition(ui.flow, 'dragon'));
    ui.render(ui.flow);
    assert.equal(ui.find('#result').textContent, 'Floor 80');
    ui.render(ui.flow, 2);
    assert.deepEqual(ui.sounds, ['milestone']);
    assert.equal(chain.children.length, 0);
});

test('reduced motion skips the fall, counting, stamps and particles', t =>
{
    let ui;

    ui = fixture(t, true);
    ui.render(ui.flow);
    assert.equal(ui.find('#over').hidden, false);
    assert.equal(ui.find('#result').textContent, 'Floor 80');
    assert.equal(ui.find('#total').textContent, 'Total: 120');
    assert.equal(ui.find('#over').effects, undefined);
    assert.equal(ui.find('#record').children.length, 0);
    assert.deepEqual(ui.sounds, ['milestone']);
});

test('only faster banked victories count and stamp, using the existing victory sound', t =>
{
    let ui;
    let save;
    let fight;
    let win;

    ui = fixture(t);
    save = ui.flow.save;
    save.progress.bossUnlocked = true;
    save.dragons.zeryn.stage = 3;
    save.progress.wardens = { meander: { beaten: true, bestTime: 30 } };
    fight = transition(createFlow('', save, 'en', 'time'), 'wardens');
    ui.find('#cards').children = [ui.find('#one'), ui.find('#two'), ui.find('#three')];
    ui.render(fight);
    fight = transition(fight, 'fight', 'meander');
    ui.render(fight);
    assert.equal(ui.find('#menus').dataset.leaving, 'selection');
    win = afterStep(fight, { ...fight.game, tick: 2400, state: 'victory' });
    ui.render(win);
    assert.equal(ui.find('#fight-time').textContent, 'Time: 0.0 s');
    ui.render(win, 1);
    assert.equal(ui.find('#fight-time').textContent, 'Time: 20.0 s');
    assert.ok(ui.find('#time-record').children.length >= 12);
    assert.deepEqual(ui.sounds, []);
    fight = transition(win, 'again');
    ui.render(fight);
    ui.render(afterStep(fight, { ...fight.game, tick: 2400, state: 'victory' }));
    assert.equal(ui.find('#time-record').hidden, true);
});

test('enabled buttons tap once, disabled buttons and actions with cues stay silent', t =>
{
    let ui;
    let action;
    let menus;

    ui = fixture(t);
    menus = ui.find('#menus');
    for (action of ['climb', 'again', 'resume', 'tutorial', 'fight', 'evolve', 'upgrade'])
        menuClick(ui.root, action);
    menus.closest = () => ({ disabled: true, dataset: { action: 'wardens' } });
    menus.dispatchEvent(new Event('click'));
    assert.ok(!ui.actions.includes('wardens'));
    assert.deepEqual(ui.sounds, []);
    for (action of ['settings', 'back', 'wardens', 'species'])
        menuClick(ui.root, action);
    ui.find('#pause-run').dispatchEvent(new Event('click'));
    assert.deepEqual(ui.sounds, Array(5).fill('ui_tap'));
});

function bootMenu(t, seed)
{
    let storage;

    storage = { getItem: () => '{"version":1,"progress":{"introSeen":true,"tutorialDone":true}}', setItem() {} };
    return (boot(t, '?seed=' + seed, storage, ({ root, events }) =>
    {
        let id;

        motion(events, false);
        for (id of ['#menus', '#hud', '#main', '#main header', '#pause', '#settings'])
        {
            root.querySelector(id).animate = animate;
            root.querySelector(id).children = [];
        }
    }));
}

test('first run frame accepts movement while inert menu leaves and pause cancels exit', async t =>
{
    let ui;
    let menus;
    let exit;

    ui = await bootMenu(t, 'fly');
    ui.view.frame(0);
    menus = ui.root.querySelector('#menus');
    menuClick(ui.root, 'climb');
    assert.equal(menus.inert, true);
    assert.equal(menus.hidden, false);
    exit = menus.effects.at(-1);
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowRight' }));
    ui.view.frame(16);
    assert.ok(ui.view.game.player.vx > 0);
    ui.root.querySelector('#pause-run').dispatchEvent(new Event('click'));
    assert.equal(exit.cancelled, true);
    exit.onfinish?.();
    assert.equal(menus.hidden, false);
    assert.equal(menus.inert, false);
    assert.equal(menus.dataset.screen, 'pause');
});

test('tutorial starts during menu exit and clears the inert state on finish', async t =>
{
    let ui;
    let menus;

    ui = await bootMenu(t, 'lesson-exit');
    ui.view.frame(0);
    menus = ui.root.querySelector('#menus');
    menuClick(ui.root, 'settings');
    menuClick(ui.root, 'tutorial');
    assert.equal(menus.dataset.leaving, 'settings');
    assert.equal(ui.view.game.mode, 'tutorial');
    assert.equal(ui.view.game.state, 'running');
    assert.equal(menus.inert, true);
    menus.effects.at(-1).onfinish();
    assert.equal(menus.hidden, true);
    assert.equal(menus.inert, false);
    assert.equal(menus.dataset.leaving, undefined);
});

test('the wallet total counts up from what was there before the run', () =>
{
    let node;
    let row;

    node = { textContent: '' };
    row = counter(node, 'en', 'over.total', 1240, 200, 1200);
    countUp([row], 0);
    assert.match(node.textContent, /1200/);
    countUp([row], 200);
    assert.match(node.textContent, /1240/);
});
