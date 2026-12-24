import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boot, menuClick, mockIntro } from './game-entry-fixture.mjs';

test('hiding a tutorial pauses it and Enter resumes without leaking Skip', async (t) =>
{
    let root;
    let skip;
    let events;
    let view;

    ({ root, skip, events, view } = await boot(t, '?egitim=1&seed=pause', {
        getItem: () => '{"version":1,"progress":{"introSeen":true}}',
    }));
    view.frame(0);
    events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Enter' }));
    view.frame(10);
    assert.equal(view.game.state, 'running');
    root.hidden = true;
    root.dispatchEvent(new Event('visibilitychange'));
    root.hidden = false;
    root.dispatchEvent(new Event('visibilitychange'));
    skip.dispatchEvent(new Event('click'));
    view.frame(20);
    assert.equal(view.paused, true);
    assert.equal(view.game.params.dragonStage, 0);
    events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Enter' }));
    view.frame(30);
    assert.equal(view.paused, false);
    view.frame(50);
    assert.equal(skip.hidden, false);
    assert.equal(view.game.mode, 'tutorial');
});

test('a normal run banks once and shares the latest save with speech and mute', async (t) =>
{
    let storage;
    let saved;
    let writes;
    let ui;
    let now;
    let game;

    saved = {
        version: 1, progress: { introSeen: true, tutorialDone: true }, dragon: { stage: 2 },
        upgrades: { magnetTime: 3, magnetRadius: 4 }, wallet: { scales: 44 },
        stats: { bestFloor: 88, runs: 1, scalesEarned: 65 },
    };
    writes = 0;
    storage = {
        getItem(key)
        {
            if (key === 'dragon-ascent.save')
                return (JSON.stringify(saved));
            return (null);
        },
        setItem(key, raw)
        {
            assert.equal(key, 'dragon-ascent.save');
            saved = JSON.parse(raw);
            writes++;
        },
    };
    ui = await boot(t, '?seed=m-0&coin=1&kayma0=500', storage);
    ui.view.frame(0);
    assert.equal(ui.view.game.params.dragonStage, 2);
    assert.equal(ui.view.game.params.wingLaunch, 1890);
    assert.equal(ui.view.game.params.magnetTime, 9);
    assert.equal(ui.view.game.params.rules.magnetRadius, 420);
    ui.mute.dispatchEvent(new Event('click'));
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Enter' }));
    assert.equal(ui.view.game.state, 'running');
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }));
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowRight' }));
    for (now = 100; now <= 7000; now += 100)
        ui.view.frame(now);
    game = ui.view.game;
    assert.equal(game.state, 'dead');
    assert.ok(game.coins > 0);
    assert.equal(game.best, game.floor);
    assert.equal(writes, 2);
    assert.equal(saved.settings.muted, true);
    assert.equal(saved.wallet.scales, 44 + game.coins);
    assert.deepEqual(saved.stats, { bestFloor: 88, runs: 2, scalesEarned: 65 + game.coins });
    ui.mute.dispatchEvent(new Event('click'));
    assert.equal(saved.settings.muted, false);
    assert.equal(saved.wallet.scales, 44 + game.coins);
    assert.equal(saved.stats.runs, 2);
});

test('menu controls save when changed, isolate steering, and resume or retry with a single input', async (t) =>
{
    let ui;
    let storage;
    let menus;
    let now;
    let step;
    let saved;

    storage = new Map();
    storage.getItem = storage.get.bind(storage);
    storage.setItem = storage.set.bind(storage);
    storage.set('dragon-ascent.save', '{"version":1,"progress":{"introSeen":true,"tutorialDone":true}}');
    ui = await boot(t, '?seed=keys&kayma0=500', storage);
    ui.view.frame(0);
    menus = ui.root.querySelector('#menus');
    assert.equal(menus.dataset.screen, 'main');
    menuClick(ui.root, 'settings');
    menuClick(ui.root, 'language', 'tr');
    menuClick(ui.root, 'theme', 'light');
    menuClick(ui.root, 'sound');
    menus.id = 'sfx';
    menus.valueAsNumber = 31;
    menus.dispatchEvent(new Event('change'));
    saved = JSON.parse(storage.get('dragon-ascent.save'));
    assert.equal(ui.root.documentElement.lang, 'tr');
    assert.deepEqual(saved.settings, { lang: 'tr', theme: 'light', flight: 'stick', sfx: 0.31, muted: true, music: 0.5 });
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape' }));
    assert.equal(menus.dataset.screen, 'main');
    menuClick(ui.root, 'climb');
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyP' }));
    assert.equal(menus.dataset.screen, 'pause');
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowRight' }));
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space' }));
    assert.equal(menus.dataset.screen, 'play');
    ui.view.frame(100);
    assert.equal(ui.view.game.player.vx, 0);
    ui.root.querySelector('#pause-run').dispatchEvent(new Event('click'));
    assert.equal(menus.dataset.screen, 'pause');
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape' }));
    assert.equal(menus.dataset.screen, 'play');
    assert.equal(ui.view.game.grounded, true);
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowUp' }));
    for (now = 200; now <= 10000 && menus.dataset.screen === 'play'; now += 100)
        ui.view.frame(now);
    assert.equal(menus.dataset.screen, 'over');
    menuClick(ui.root);
    assert.equal(menus.dataset.screen, 'over');
    for (step = 0; step < 5; step++)
    {
        ui.view.frame(now);
        now += 100;
    }
    menuClick(ui.root);
    assert.equal(menus.dataset.screen, 'play');
    assert.equal(ui.view.game.state, 'running');
    assert.equal(JSON.parse(storage.get('dragon-ascent.save')).stats.runs, 1);
});

test('boss input handles relative drags, swipes and keys, and clears them on pause and retry', async (t) =>
{
    let ui;
    let stage;
    let game;
    let now;

    function pointer(type, x, y, time)
    {
        let event;

        event = Object.assign(new Event(type), {
            pointerType: 'touch', button: 0, pointerId: 1, clientX: x, clientY: y,
        });
        Object.defineProperty(event, 'timeStamp', { value: time });
        stage.dispatchEvent(event);
    }

    ui = await boot(t, '?bekci=meander&seed=valley&evre=3', {
        getItem: () => '{"version":3,"settings":{"flight":"drag"}}', setItem() {},
    });
    stage = ui.root.querySelector('#stage');
    stage.getBoundingClientRect = () => ({ width: 270 });
    stage.setPointerCapture = () => {};
    ui.view.frame(0);
    game = ui.view.game;
    assert.equal(game.mode, 'boss');
    assert.match(ui.root.querySelector('#speech-text').textContent, /A giant of stone/);
    pointer('pointerdown', 10, 55, 0);
    pointer('pointermove', 16, 47, 30);
    ui.view.frame(100);
    assert.ok(Math.abs(ui.view.game.player.x - game.player.x - 12) < 1e-8);
    assert.ok(Math.abs(ui.view.game.player.y - game.player.y + 16) < 1e-8);
    pointer('pointerup', 100, 47, 80);
    ui.view.frame(200);
    assert.equal(ui.view.game.player.dashReady, 157);
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }));
    ui.view.frame(300);
    assert.ok(ui.view.game.player.rising);
    ui.root.querySelector('#pause-run').dispatchEvent(new Event('click'));
    game = ui.view.game;
    ui.view.frame(400);
    assert.equal(ui.view.game, game);
    menuClick(ui.root, 'resume');
    ui.view.frame(500);
    assert.equal(ui.view.game.player.y, game.player.y);
    for (now = 600; now <= 90000 && ui.view.game.state === 'running'; now += 100)
        ui.view.frame(now);
    assert.equal(ui.view.game.state, 'defeat');
    assert.equal(ui.root.querySelector('#verdict').textContent, 'Defeated');
    assert.match(ui.root.querySelector('#speech-text').textContent, /aim for the head/);
    menuClick(ui.root, 'again');
    assert.equal(ui.view.game.player.hearts, 3);
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowLeft' }));
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ShiftLeft' }));
    ui.view.frame(now);
    assert.equal(ui.view.game.player.facing, -1);
    assert.equal(ui.view.game.player.dashReady, 145);
});

function introFrames(view, from, to)
{
    let now;

    for (now = from + 50; now < to; now += 50)
        view.frame(now);
    view.frame(to);
}

test('first launch keeps welcome and gameplay waiting until the last frame, then saves', async (t) =>
{
    let ui;
    let storage;
    let loaded;
    let drawn;
    let caption;
    let menus;

    storage = new Map();
    storage.getItem = storage.get.bind(storage);
    storage.setItem = storage.set.bind(storage);
    ui = await boot(t, '?dil=en&seed=intro', storage, (fixture) =>
    {
        ({ loaded, drawn } = mockIntro(t, fixture));
    });
    menus = ui.root.querySelector('#menus');
    caption = ui.root.querySelector('#caption .spoken');
    ui.view.frame(0);
    assert.equal(loaded.length, 5);
    assert.equal(menus.dataset.screen, 'intro');
    assert.equal(menus.hidden, true);
    await new Promise(setImmediate);
    ui.view.frame(100);
    introFrames(ui.view, 100, 2000);
    assert.match(caption.textContent, /Deep beneath/);
    assert.equal(ui.root.querySelector('#caption .remaining').textContent, '');
    introFrames(ui.view, 2000, 6400);
    assert.deepEqual(drawn.slice(-2), loaded.slice(0, 2));
    introFrames(ui.view, 6400, 15100);
    introFrames(ui.view, 15100, 19300);
    assert.equal(caption.textContent, '...It\'');
    introFrames(ui.view, 19300, 28500);
    assert.equal(ui.root.querySelector('#cutscene h2').style.opacity, 1);
    assert.match(ui.root.querySelector('#speech-text').textContent, /spark fallen/);
    assert.equal(ui.view.game, undefined);
    assert.equal(storage.has('dragon-ascent.save'), false);
    introFrames(ui.view, 28500, 30110);
    assert.equal(menus.dataset.screen, 'play');
    assert.equal(ui.view.game.mode, 'tutorial');
    assert.equal(ui.view.game.state, 'ready');
    assert.match(ui.root.querySelector('#speech-text').textContent, /Welcome/);
    assert.equal(JSON.parse(storage.get('dragon-ascent.save')).progress.introSeen, true);
});

test('replay loads on demand, accepts tap and keys, and can be skipped even during loading', async (t) =>
{
    let ui;
    let loaded;
    let overlay;
    let caption;
    let menus;

    ui = await boot(t, '?dil=tr&seed=replay', {
        getItem: () => '{"version":1,"progress":{"introSeen":true,"tutorialDone":true}}',
    });
    ({ loaded } = mockIntro(t, ui));
    menus = ui.root.querySelector('#menus');
    caption = ui.root.querySelector('#caption .spoken');
    overlay = ui.root.querySelector('#cutscene');
    ui.view.frame(0);
    assert.equal(loaded.length, 0);
    menuClick(ui.root, 'settings');
    menuClick(ui.root, 'intro');
    ui.root.querySelector('#skip-intro').dispatchEvent(new Event('click'));
    assert.equal(menus.dataset.screen, 'settings');
    menuClick(ui.root, 'intro');
    await new Promise(setImmediate);
    ui.view.frame(1000);
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space' }));
    assert.match(caption.textContent, /Dünyanın/);
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Enter' }));
    introFrames(ui.view, 1000, 2500);
    assert.match(caption.textContent, /Bir gece/);
    overlay.dispatchEvent(new Event('click'));
    introFrames(ui.view, 2500, 4000);
    assert.match(caption.textContent, /Geriye/);
    ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape' }));
    assert.equal(overlay.hidden, true);
    assert.equal(menus.dataset.screen, 'settings');
    assert.equal(ui.view.game.state, 'ready');
});
