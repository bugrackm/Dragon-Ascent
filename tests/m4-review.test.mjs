import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { boot, menuClick, mockIntro } from './game-entry-fixture.mjs';
import { createMenus } from '../src/ui/menus.js';
import { showShop } from '../src/ui/shop.js';
import { loadSave } from '../src/save.js';

const KEY = 'dragon-ascent.save';

function returningStorage()
{
    let storage;

    storage = new Map([[KEY, '{"version":1,"progress":{"introSeen":true,"tutorialDone":true}}']]);
    storage.getItem = storage.get.bind(storage);
    storage.setItem = storage.set.bind(storage);
    storage.removeItem = storage.delete.bind(storage);
    return (storage);
}

for (const type of ['visibilitychange', 'pagehide'])
{
    test(type + ' checkpoints the run and resume clears the snapshot before death', async (t) =>
    {
        let storage;
        let ui;
        let target;
        let game;
        let now;
        let saved;

        storage = returningStorage();
        storage.set(KEY, '{"version":1,"dragon":{"stage":2},"progress":{"introSeen":true,"tutorialDone":true}}');
        ui = await boot(t, '?seed=m-0&coin=1&kayma0=500&event=' + type, storage);
        ui.view.frame(0);
        menuClick(ui.root, 'climb');
        ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }));
        ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowRight' }));
        for (now = 16; now <= 5000 && !ui.view.game.coins && ui.view.game.state === 'running'; now += 16)
            ui.view.frame(now);
        game = ui.view.game;
        assert.ok(game.coins > 0);
        target = ui.events;
        if (type === 'visibilitychange')
        {
            target = ui.root;
            target.hidden = true;
        }
        target.dispatchEvent(new Event(type));
        assert.equal(ui.root.querySelector('#menus').dataset.screen, 'pause');
        saved = JSON.parse(storage.get(KEY));
        assert.deepEqual(saved.progress.pendingRun, { coins: game.coins, floor: game.floor });
        assert.equal(saved.stats.runs, 0);
        ui.root.hidden = false;
        ui.root.dispatchEvent(new Event('visibilitychange'));
        menuClick(ui.root, 'resume');
        assert.equal(JSON.parse(storage.get(KEY)).progress.pendingRun, undefined);
        for (; now <= 10000 && ui.view.game.state === 'running'; now += 100)
            ui.view.frame(now);
        game = ui.view.game;
        assert.equal(game.state, 'dead');
        saved = JSON.parse(storage.get(KEY));
        assert.equal(saved.stats.runs, 1);
        assert.equal(saved.wallet.scales, game.coins);
    });
}

test('a blur while unfocused pauses the run', async (t) =>
{
    let ui;
    let menus;

    ui = await boot(t, '?seed=blur', returningStorage());
    ui.view.frame(0);
    menuClick(ui.root, 'climb');
    menus = ui.root.querySelector('#menus');
    ui.events.dispatchEvent(new Event('blur'));
    assert.equal(menus.dataset.screen, 'play');
    ui.root.hasFocus = () => false;
    ui.events.dispatchEvent(new Event('blur'));
    assert.equal(menus.dataset.screen, 'pause');
});

test('reset URL is one-shot and retains other parameters, the hash and history state', async (t) =>
{
    let storage;
    let state;
    let replacement;

    storage = returningStorage();
    state = { entry: 5 };
    await boot(t, '?seed=reset&sifirla=1&dil=en#anchor', storage, ({ events }) =>
    {
        events.history = {
            state,
            replaceState(value, title, url)
            {
                assert.equal(value, state);
                replacement = new URL(url, events.location);
            },
        };
    });
    assert.equal(storage.has(KEY), false);
    assert.ok(replacement);
    assert.equal(replacement.href, 'https://example.test/index.html?seed=reset&dil=en#anchor');
});

test('intro fetches at boot and waits for the opening frame', async (t) =>
{
    let intro;
    let ui;

    ui = await boot(t, '?seed=preload&dil=en', null, (fixture) =>
    {
        intro = mockIntro(t, fixture);
    });
    assert.equal(intro.loaded.length, 5);
    ui.view.frame(0);
    assert.equal(intro.drawn.length, 0);
    await new Promise(setImmediate);
    ui.view.frame(16);
    assert.equal(intro.drawn.length, 1);
});

test('intro keeps its opening scene after a long frame stall', async (t) =>
{
    let intro;
    let ui;

    ui = await boot(t, '?seed=stall&dil=en', null, (fixture) =>
    {
        intro = mockIntro(t, fixture);
    });
    ui.view.frame(0);
    await new Promise(setImmediate);
    ui.view.frame(16);
    ui.view.frame(10000);
    assert.equal(intro.drawn.at(-1), intro.loaded[0]);
});

test('result labels advertise the available purchase in both languages', async (t) =>
{
    let ui;
    let render;
    let save;
    let game;
    let button;
    let lang;

    ui = await boot(t, '?seed=result', returningStorage());
    render = createMenus(ui.root, () => {});
    save = loadSave();
    game = { state: 'dead', mode: 'normal', coins: 0, floor: 3, params: { rules: { step: 1 / 120 } } };
    button = ui.root.querySelector('#over [data-action="dragon"]');
    save.wallet.scales = 50;
    for (lang of ['en', 'tr'])
    {
        render({ screen: 'over', lang, save, game });
        assert.equal(button.hidden, false);
        if (lang === 'en')
            assert.equal(button.textContent, 'You can buy an upgrade!');
        else
            assert.equal(button.textContent, 'Yükseltme alabilirsin!');
    }
    render({ screen: 'over', lang: 'en', save: { ...save, wallet: { scales: 100 } }, game });
    assert.equal(button.textContent, 'You can evolve!');
    render({ screen: 'over', lang: 'en', save: { ...save, wallet: { scales: 0 } }, game });
    assert.equal(button.hidden, true);
});

test('the result shows the longest chain in both languages from two links and hides it in tutorial', async (t) =>
{
    let ui;
    let render;
    let save;
    let game;
    let line;

    ui = await boot(t, '?seed=chain-result', returningStorage());
    render = createMenus(ui.root, () => {});
    save = loadSave();
    game = { state: 'dead', mode: 'normal', coins: 0, floor: 5, params: { rules: { step: 1 / 120 } } };
    line = ui.root.querySelector('#longest-chain');
    render({ screen: 'over', lang: 'en', save, game: { ...game, chain: { best: 1 } } });
    assert.equal(line.hidden, true);
    game.savedBestChain = 1;
    game.chain = { links: 0, best: 2 };
    render({ screen: 'over', lang: 'tr', save, game });
    assert.equal(line.hidden, false);
    assert.equal(line.textContent, 'En uzun zincir: ×2 · Yeni rekor!');
    render({ screen: 'over', lang: 'en', save, game });
    assert.equal(line.hidden, false);
    assert.equal(line.textContent, 'Longest chain: ×2 · New record!');
    game.savedBestChain = 7;
    render({ screen: 'over', lang: 'tr', save, game });
    assert.equal(line.textContent, 'En uzun zincir: ×2 · Rekor ×7');
    render({ screen: 'over', lang: 'en', save, game });
    assert.equal(line.textContent, 'Longest chain: ×2 · Record ×7');
    render({ screen: 'over', lang: 'en', save: { ...save }, game: { ...game, tutorial: {} } });
    assert.equal(line.hidden, true);
});

test('settings uses a named switch and keeps the HUD mute state inverse', async (t) =>
{
    let ui;
    let sound;
    let html;

    ui = await boot(t, '?seed=switch&dil=en', returningStorage());
    ui.view.frame(0);
    ui.mute.dispatchEvent(new Event('click'));
    menuClick(ui.root, 'settings');
    sound = ui.root.querySelector('[data-action="sound"]');
    assert.equal(sound['aria-checked'], 'false');
    assert.equal(sound['aria-pressed'], undefined);
    assert.equal(ui.mute['aria-pressed'], 'true');
    menuClick(ui.root, 'sound');
    assert.equal(sound['aria-checked'], 'true');
    assert.equal(ui.mute['aria-pressed'], 'false');
    html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.match(html, /<button [^>]*data-action="sound"[^>]*role="switch"[^>]*data-i18n-label="settings.sound"/);
});

function shopRows(root)
{
    let cards;
    let id;

    cards = [];
    for (id of ['zeryn', 'orhun', 'sema', 'bora'])
        cards.push(root.querySelector('#test-' + id));
    root.querySelector('#species').children = cards;
    root.querySelector('#abilities').children = Array(3).fill(root.querySelector('#test-ability'));
    root.querySelector('#upgrades').children = Array(2).fill(root.querySelector('#test-upgrade'));
    return (cards);
}

test('Dragon cards show the active species, locked Wardens and Legend power in Turkish', async (t) =>
{
    let ui;
    let cards;
    let save;

    ui = await boot(t, '?seed=cards', returningStorage());
    cards = shopRows(ui.root);
    save = loadSave();
    showShop(ui.root, save, 'tr', false);
    assert.equal(cards[0].querySelector('button')['aria-pressed'], 'true');
    assert.equal(cards[1].querySelector('button').disabled, true);
    assert.equal(cards[1].querySelector('button small').textContent, "Menderes'i yen");
    assert.equal(cards[2].querySelector('button small').textContent, "Yelkenkanat'ı yen");
    assert.equal(cards[3].querySelector('button small').textContent, "Şimşekörs'ü yen");
    assert.match(cards[1].querySelector('p').textContent, /Taş Pul.*Efsane evresinde açılır/);
    assert.match(cards[2].querySelector('p').textContent, /Pamryn · Süzülme.*%20.*Efsane evresinde açılır/);
    assert.match(cards[3].querySelector('p').textContent, /Tufryn · Şimşek Atılma.*%25.*%30.*Efsane evresinde açılır/);
    assert.equal(cards[2].querySelector('p').dataset.active, 'false');
    assert.equal(cards[3].querySelector('p').dataset.active, 'false');
    assert.equal(cards[1].querySelector('p').hidden, true);
    assert.equal(cards[2].querySelector('p').hidden, true);
    save.dragon.selected = 'orhun';
    save.dragons.orhun = { unlocked: true, stage: 3 };
    showShop(ui.root, save, 'tr', false);
    assert.equal(cards[1].querySelector('button')['aria-pressed'], 'true');
    assert.equal(cards[1].querySelector('button').disabled, false);
    assert.equal(cards[1].querySelector('p').dataset.active, 'true');
    assert.equal(cards[1].querySelector('p').hidden, false);
    assert.equal(cards[2].querySelector('p').hidden, true);
    assert.doesNotMatch(cards[1].querySelector('p').textContent, /açılır/);
    assert.equal(ui.root.querySelector('#stage-name').textContent, 'Efsane');
    assert.equal(cards[1].querySelector('button img').src, './assets/orhun/portrait-3.webp');
    assert.equal(ui.root.querySelector('#dragon .crest img').src, './assets/orhun/portrait-3.webp');
});

test('Dragon shows the stage and upgrade levels as gem sockets with a spoken level', async (t) =>
{
    let ui;
    let save;
    let stage;
    let pips;

    ui = await boot(t, '?seed=gems', returningStorage());
    shopRows(ui.root);
    save = loadSave();
    save.dragons.zeryn.stage = 1;
    save.upgrades = { magnetTime: 3, magnetRadius: 3 };
    showShop(ui.root, save, 'tr', false);
    stage = ui.root.querySelector('#stage-number');
    assert.deepEqual([stage.style['--level'], stage.style['--max']], [2, 4]);
    assert.equal(stage['aria-label'], 'Evre 2/4');
    pips = ui.root.querySelector('#test-upgrade').querySelector('.pips');
    assert.deepEqual([pips.style['--level'], pips.style['--max']], [3, 5]);
    assert.equal(pips['aria-label'], 'Seviye 3/5');
    assert.equal(ui.root.querySelector('#dragon .crest').dataset.species, 'zeryn');
});

test('final evolution moves focus from the hidden button to the Dragon panel', async (t) =>
{
    let ui;
    let save;
    let evolve;

    ui = await boot(t, '?seed=focus', returningStorage());
    save = loadSave();
    save.dragons.zeryn.stage = 3;
    shopRows(ui.root);
    evolve = ui.root.querySelector('[data-action="evolve"]');
    evolve.focus();
    showShop(ui.root, save, 'en', false);
    assert.equal(evolve.hidden, true);
    assert.equal(ui.root.activeElement, ui.root.querySelector('#dragon'));
});

test('slider input previews value and saves only on change', async (t) =>
{
    let ui;
    let storage;
    let menus;

    storage = returningStorage();
    ui = await boot(t, '?seed=slider', storage);
    ui.view.frame(0);
    menuClick(ui.root, 'settings');
    assert.equal(ui.root.querySelector('#music').style['--volume'], '50%');
    menus = ui.root.querySelector('#menus');
    menus.id = 'sfx';
    menus.valueAsNumber = 26;
    menus.dispatchEvent(new Event('input'));
    assert.equal(JSON.parse(storage.get(KEY)).settings, undefined);
    assert.equal(ui.root.querySelector('#sfx-value').textContent, '26%');
    assert.equal(ui.root.querySelector('#sfx').style['--volume'], '26%');
    menus.valueAsNumber = 31;
    menus.dispatchEvent(new Event('change'));
    assert.equal(JSON.parse(storage.get(KEY)).settings.sfx, 0.31);
    assert.equal(ui.root.querySelector('#sfx').style['--volume'], '31%');
});

test('pause settings keeps the score audible and previews effects once on release', async (t) =>
{
    let ui;
    let menus;
    let audio;
    let gesture;

    audio = { volumes: {}, effects: [] };
    ui = await boot(t, '?seed=audio-preview', returningStorage(), ({ events }) =>
    {
        events.testAudio = {
            engine: {
                context: {}, musicGraph: {}, unlock: async () => true, mute() {},
                setVolumes(values) { Object.assign(audio.volumes, values); },
                play(name) { audio.effects.push(name); },
            },
            player: {
                resume() { audio.playing = true; },
                pause() { audio.playing = false; },
                update() {},
            },
        };
    });
    ui.view.frame(0);
    gesture = new Event('pointerdown');
    Object.defineProperty(gesture, 'isTrusted', { value: true });
    ui.root.dispatchEvent(gesture);
    await Promise.resolve();
    menuClick(ui.root, 'climb');
    menuClick(ui.root, 'pause');
    assert.equal(audio.playing, false);
    menuClick(ui.root, 'settings');
    assert.equal(audio.playing, true);
    menus = ui.root.querySelector('#menus');
    assert.deepEqual(audio.effects.slice(-2), ['ui_tap', 'ui_tap']);
    audio.effects.length = 0;
    menus.id = 'music';
    menus.valueAsNumber = 35;
    menus.dispatchEvent(new Event('input'));
    assert.equal(audio.volumes.music, 0.35);
    ui.view.frame(16);
    assert.equal(audio.playing, true);
    menus.id = 'sfx';
    menus.valueAsNumber = 46;
    menus.dispatchEvent(new Event('input'));
    assert.equal(audio.volumes.sfx, 0.46);
    assert.equal(audio.effects.includes('ui_tap'), false);
    menus.dispatchEvent(new Event('change'));
    assert.equal(audio.effects.at(-1), 'ui_tap');
    menuClick(ui.root, 'back');
    assert.equal(audio.playing, false);
});

test('main menu stacks Climb, Wardens and two painted tiles; the tutorial and the intro live in Settings', () =>
{
    let html;
    let panel;
    let settings;
    let actions;
    let match;

    html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    panel = html.match(/id="main"[\s\S]*?<\/section>/)[0];
    settings = html.match(/<section[^>]*id="settings"[\s\S]*?<\/section>/)[0];
    actions = [];
    for (match of panel.matchAll(/data-action="([^"]+)"/g))
        actions.push(match[1]);
    assert.deepEqual(actions, ['climb', 'wardens', 'dragon', 'settings']);
    assert.equal([...panel.matchAll(/<svg /g)].length, 0);
    assert.match(settings, /id="replay-tutorial"[\s\S]*?data-action="tutorial"/);
    assert.match(settings, /id="replay-intro"[\s\S]*?data-action="intro"/);
});

test('Settings offers the tutorial and the intro only when opened from the main menu', async (t) =>
{
    let ui;
    let row;
    let intro_row;

    ui = await boot(t, '', { getItem: () => '{"version":1,"progress":{"introSeen":true,"tutorialDone":true}}', setItem() {} });
    row = ui.root.querySelector('#replay-tutorial');
    intro_row = ui.root.querySelector('#replay-intro');
    menuClick(ui.root, 'settings');
    assert.equal(row.hidden, false);
    assert.equal(intro_row.hidden, false);
    menuClick(ui.root, 'back');
    menuClick(ui.root, 'climb');
    ui.root.querySelector('#pause-run').dispatchEvent(new Event('click'));
    menuClick(ui.root, 'settings');
    assert.equal(row.hidden, true);
    assert.equal(intro_row.hidden, true);
});

test('unchanged menu frames do not write pause, skip or retry controls', async t =>
{
    let ui;
    let render;
    let flow;
    let game;
    let writes;
    let selector;
    let field;
    let node;

    function watch(control, property)
    {
        let value;

        value = control[property];
        Object.defineProperty(control, property, {
            get()
            {
                return (value);
            },
            set(next)
            {
                value = next;
                writes.push([property, next]);
            },
        });
    }

    ui = await boot(t, '?seed=menu-writes', returningStorage());
    render = createMenus(ui.root, () => {});
    game = { state: 'running', tutorial: {}, mode: 'normal', coins: 0, floor: 1,
        params: { rules: { step: 1 / 120, retryDelay: 1 } } };
    flow = { screen: 'play', game, lang: 'en', save: loadSave() };
    writes = [];
    for ([selector, field] of [['#pause-run', 'hidden'], ['#skip-tutorial', 'hidden'],
        ['#over [data-action="again"]', 'disabled']])
    {
        node = ui.root.querySelector(selector);
        watch(node, field);
    }
    render(flow);
    writes.length = 0;
    render(flow);
    assert.deepEqual(writes, []);
    game.state = 'dead';
    game.deadTicks = 0;
    flow.screen = 'over';
    render(flow);
    assert.deepEqual(writes, [['hidden', true], ['hidden', true], ['disabled', true]]);
    writes.length = 0;
    render(flow);
    assert.deepEqual(writes, []);
    game.deadTicks = 120;
    render(flow);
    assert.deepEqual(writes, [['disabled', false]]);
});
