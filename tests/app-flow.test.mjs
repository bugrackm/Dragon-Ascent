import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterStep, createFlow, menuOptions, menuTheme, transition } from '../src/app-flow.js';
import { UPGRADES, evolveCost, stageAbilities, upgradeCost } from '../src/evolution.js';
import { stepGame } from '../src/game.js';
import { resolveLanguage } from '../src/i18n.js';
import { createSaveStore, loadSave } from '../src/save.js';
import { shopView } from '../src/shop.js';

function returning(scales = 0)
{
    let save;

    save = loadSave();
    save.progress.introSeen = true;
    save.progress.tutorialDone = true;
    save.wallet.scales = scales;
    return (createFlow('', save, 'en', 'menu'));
}

function skip(flow)
{
    let game;

    game = stepGame(flow.game, { skip: true }, flow.game.params.rules.step);
    return (afterStep(flow, game));
}

function die(scales, coins)
{
    let flow;

    flow = transition(returning(scales), 'climb');
    return (afterStep(flow, { ...flow.game, state: 'dead', coins, floor: 15 }));
}

test('first visit opens the intro then the tutorial, finish leaves a ready normal run and one tap starts it', () =>
{
    let flow;

    flow = createFlow('', loadSave(), 'tr', 'first');
    assert.equal(flow.screen, 'intro');
    flow = transition(flow, 'introEnd');
    assert.equal(flow.screen, 'play');
    assert.equal(flow.game.mode, 'tutorial');
    assert.equal(flow.game.state, 'ready');
    flow = transition(flow, 'start');
    assert.equal(flow.game.state, 'running');
    assert.equal(flow.game.events.at(-1).key, 'tut2.run');
    flow = skip(flow);
    assert.equal(flow.screen, 'play');
    assert.equal(flow.game.mode, 'normal');
    assert.equal(flow.game.state, 'ready');
    assert.equal(flow.game.events.at(-2).key, 'tut.done');
    flow = transition(flow, 'start');
    assert.equal(flow.game.state, 'running');
    assert.equal(flow.game.seed, 'first');
});

test('later visits start on the menu, Climb starts grounded and replay returns to the menu', () =>
{
    let menu;
    let flow;

    menu = returning(10);
    assert.equal(menu.screen, 'main');
    flow = transition(menu, 'climb');
    assert.equal(flow.screen, 'play');
    assert.equal(flow.game.state, 'running');
    assert.equal(flow.game.mode, 'normal');
    assert.equal(flow.game.grounded, true);
    assert.deepEqual(flow.game.events, []);
    assert.equal(transition(menu, 'tutorial'), menu);
    flow = transition(transition(menu, 'settings'), 'tutorial');
    assert.equal(flow.game.mode, 'tutorial');
    assert.equal(flow.game.state, 'running');
    assert.equal(skip(flow).screen, 'main');
    flow = transition(transition(flow, 'pause'), 'menu', 'next');
    assert.equal(flow.screen, 'main');
    assert.equal(flow.save, menu.save);
    assert.equal(createFlow('?egitim=1', menu.save, 'tr', 'test').game.mode, 'tutorial');
});

test('settings opened from a paused run cannot start the tutorial over it', () =>
{
    let settings;

    settings = transition(transition(transition(returning(), 'climb'), 'pause'), 'settings');
    assert.equal(transition(settings, 'tutorial'), settings);
});

test('pause, hide and Escape freeze the run, settings go back to pause, resume keeps the game', () =>
{
    let run;
    let paused;
    let action;
    let resumed;
    let settings;
    let hidden;

    run = transition(returning(), 'climb');
    for (action of ['pause', 'hidden', 'escape'])
    {
        paused = transition(run, action);
        assert.equal(paused.screen, 'pause');
        assert.equal(transition(paused, 'tap'), paused);
        hidden = transition(paused, 'hidden');
        assert.equal(hidden.screen, 'pause');
        assert.equal(hidden.game, run.game);
        assert.equal(transition(hidden, 'hidden'), hidden);
        settings = transition(paused, 'settings');
        assert.equal(settings.screen, 'settings');
        assert.equal(transition(settings, 'back').screen, 'pause');
        assert.equal(transition(settings, 'escape').screen, 'pause');
        resumed = transition(paused, 'resume');
        assert.equal(resumed.screen, 'play');
        assert.equal(resumed.game, run.game);
        assert.equal(transition(paused, 'escape').game, run.game);
        assert.equal(transition(paused, 'escape').screen, 'play');
    }
});

test('leaving a paused run banks once and starts the next run clean', () =>
{
    let flow;

    flow = transition(returning(8), 'climb');
    flow = afterStep(flow, { ...flow.game, coins: 6, floor: 21 });
    flow = transition(transition(flow, 'pause'), 'menu', 'next');
    assert.equal(flow.screen, 'main');
    assert.equal(flow.save.wallet.scales, 14);
    assert.deepEqual(flow.save.stats, { bestFloor: 21, runs: 1, scalesEarned: 6 });
    assert.equal(transition(flow, 'menu'), flow);
    flow = transition(flow, 'climb');
    assert.equal(flow.game.seed, 'next');
    assert.equal(flow.game.coins, 0);
});

test('death banks once, compares to the saved best and allows menu or affordable evolution', () =>
{
    let over;
    let menu;
    let dragon;
    let second;

    over = die(evolveCost(0) - 1, 1);
    assert.equal(over.screen, 'over');
    assert.equal(over.newBest, true);
    assert.equal(over.save.stats.runs, 1);
    assert.equal(afterStep(over, { ...over.game, deadTicks: 1 }).save, over.save);
    assert.equal(transition(die(0, 0), 'dragon').screen, 'over');
    dragon = transition(over, 'dragon');
    assert.equal(dragon.screen, 'dragon');
    dragon = transition(dragon, 'evolve');
    assert.equal(dragon.save.wallet.scales, 0);
    assert.equal(dragon.game.params.dragonStage, 1);
    assert.equal(transition(dragon, 'back').screen, 'over');
    menu = transition(over, 'menu', 'next');
    assert.equal(menu.screen, 'main');
    assert.equal(menu.save, over.save);
    second = transition(menu, 'climb');
    assert.equal(afterStep(second, over.game).newBest, false);
});

test('tap and Again only start a fresh run at or after the retry delay', () =>
{
    let over;
    let rules;
    let ticks;
    let action;
    let before;
    let ready;
    let retry;

    over = die(3, 7);
    rules = over.game.params.rules;
    ticks = Math.ceil(rules.retryDelay / rules.step);
    before = afterStep(over, { ...over.game, deadTicks: ticks - 1 });
    ready = afterStep(over, { ...over.game, deadTicks: ticks });
    for (action of ['again', 'tap'])
    {
        assert.equal(transition(before, action, 'early'), before);
        retry = transition(ready, action, 'retry');
        assert.equal(retry.screen, 'play');
        assert.equal(retry.game.state, 'running');
        assert.equal(retry.game.seed, 'retry');
        assert.equal(retry.game.coins, 0);
        assert.equal(retry.save, over.save);
    }
});

test('subscreens close on Back or Escape and feature gates respect saved Wardens progress', () =>
{
    let menu;
    let name;
    let flow;
    let flags;
    let unlocked;

    menu = returning();
    for (name of ['dragon', 'settings'])
    {
        flow = transition(menu, name);
        assert.equal(flow.screen, name);
        assert.equal(transition(flow, 'escape').screen, 'main');
        assert.equal(transition(flow, 'back').screen, 'main');
    }
    assert.deepEqual(menuOptions(menu.save), { intro: true, wardens: true, locked: true });
    flags = { intro: false, boss: true };
    assert.deepEqual(menuOptions(menu.save, flags), { intro: false, wardens: true, locked: true });
    flags = { intro: true, boss: false };
    assert.deepEqual(menuOptions(menu.save, flags), { intro: true, wardens: false, locked: false });
    flags = { intro: true, boss: true };
    assert.deepEqual(menuOptions(menu.save, flags), { intro: true, wardens: true, locked: true });
    unlocked = loadSave({ getItem: () => '{"version":1,"progress":{"bossUnlocked":true}}' });
    assert.equal(menuOptions(unlocked, flags).locked, false);
});

test('menu panels keep the selected painting and pause panels keep the game', () =>
{
    let menu;
    let settings;
    let confirm;
    let action;
    let panel;
    let paused;

    menu = returning();
    menu.save.progress.bossUnlocked = true;
    assert.equal(menuTheme(menu), 'auto');
    for (action of ['settings', 'dragon', 'wardens'])
    {
        panel = transition(menu, action);
        assert.equal(menuTheme(panel), 'auto');
        assert.equal(menuTheme(transition(panel, 'back')), 'auto');
    }
    settings = transition(transition(menu, 'settings'), 'theme', 'dark');
    assert.equal(menuTheme(settings), 'dark');
    confirm = transition(settings, 'reset');
    assert.equal(menuTheme(confirm), 'dark');
    assert.equal(menuTheme(transition(confirm, 'cancel')), 'dark');
    assert.equal(menuTheme(transition(settings, 'back')), 'dark');

    paused = transition(transition(menu, 'climb'), 'pause');
    settings = transition(transition(paused, 'settings'), 'theme', 'dark');
    assert.equal(menuTheme(settings), null);
    assert.equal(menuTheme(transition(settings, 'reset')), null);
    assert.equal(menuTheme(transition(settings, 'back')), null);
    assert.equal(menuTheme(transition(paused, 'resume')), null);
});

test('catalog drives prices, poor states, levels and the preview of the next stage', () =>
{
    let flow;
    let shop;
    let upgrade;
    let index;
    let field;

    flow = transition(returning(), 'dragon');
    shop = shopView(flow.save);
    assert.equal(shop.price, evolveCost(0));
    assert.equal(shop.disabled, true);
    assert.equal(transition(flow, 'evolve'), flow);
    assert.equal(shop.upgrades.length, Object.keys(UPGRADES).length);
    for (upgrade of shop.upgrades)
    {
        assert.equal(upgrade.price, upgradeCost(upgrade.id, 0));
        assert.equal(upgrade.disabled, true);
        assert.equal(upgrade.level, 0);
        assert.equal(upgrade.max, 5);
        assert.equal(transition(flow, 'upgrade', upgrade.id), flow);
    }
    index = 0;
    for (field of ['wingLaunch', 'fireAura', 'dashSpeed'])
    {
        assert.equal(shop.bars[index].current, stageAbilities(0)[field]);
        assert.equal(shop.bars[index].next, stageAbilities(1)[field]);
        index++;
    }
});

test('purchases refresh the next run and maxed rows have no price', () =>
{
    let flow;
    let shop;
    let upgrade;
    let bar;
    let i;

    flow = transition(returning(2360), 'dragon');
    assert.equal(shopView(flow.save).disabled, false);
    for (upgrade of shopView(flow.save).upgrades)
    {
        assert.equal(upgrade.disabled, false);
        for (i = 0; i < upgrade.max; i++)
            flow = transition(flow, 'upgrade', upgrade.id);
    }
    for (i = 0; i < 3; i++)
        flow = transition(flow, 'evolve');
    assert.equal(flow.save.wallet.scales, 0);
    shop = shopView(flow.save);
    assert.equal(shop.price, null);
    assert.equal(shop.disabled, true);
    for (bar of shop.bars)
        assert.equal(bar.current, bar.next);
    for (upgrade of shop.upgrades)
    {
        assert.equal(upgrade.price, null);
        assert.equal(upgrade.disabled, true);
        assert.equal(upgrade.level, upgrade.max);
    }
    flow = transition(transition(flow, 'back'), 'climb');
    assert.equal(flow.game.params.dragonStage, 3);
    assert.equal(flow.game.params.magnetTime, 11);
    assert.equal(flow.game.params.rules.magnetRadius, 460);
});

test('settings persist the resolved language and clamp both sliders, reset requires confirmation', () =>
{
    let storage;
    let store;
    let flow;
    let restored;
    let confirm;

    storage = new Map();
    storage.getItem = storage.get.bind(storage);
    storage.setItem = storage.set.bind(storage);
    store = createSaveStore(storage);
    flow = transition(returning(60), 'settings');
    flow = transition(flow, 'language', 'tr');
    assert.equal(flow.lang, 'tr');
    assert.equal(transition(flow, 'theme', 'unknown'), flow);
    flow = transition(flow, 'theme', 'dark');
    flow = transition(flow, 'sound');
    flow = transition(flow, 'music', 132);
    flow = transition(flow, 'sfx', -10);
    assert.equal(flow.save.settings.music, 1);
    assert.equal(flow.save.settings.sfx, 0);
    flow = transition(flow, 'music', 27);
    store.update(flow.save);
    restored = loadSave(storage);
    assert.equal(resolveLanguage(null, restored.settings.lang, ['en']), 'tr');
    assert.deepEqual(restored.settings, { lang: 'tr', theme: 'dark', music: 0.27, sfx: 0, muted: true });
    assert.equal(transition(flow, 'confirm'), flow);
    confirm = transition(flow, 'reset');
    assert.equal(confirm.screen, 'confirm');
    assert.equal(confirm.save, flow.save);
    assert.equal(transition(confirm, 'cancel').screen, 'settings');
    assert.equal(transition(confirm, 'escape').save, flow.save);
    flow = transition(confirm, 'confirm', 'fresh');
    assert.equal(flow.screen, 'intro');
    assert.equal(flow.game.mode, 'tutorial');
    assert.deepEqual(flow.save, { ...loadSave(), settings: restored.settings });
});

test('the result opens Dragon when only an upgrade is affordable', () =>
{
    let flow;

    flow = die(upgradeCost('magnetTime', 0), 0);
    assert.equal(transition(flow, 'dragon').screen, 'dragon');
});

test('a pending snapshot of the current run is replaced by its final death totals', () =>
{
    let flow;

    flow = transition(returning(), 'climb');
    flow.save.progress.pendingRun = { coins: 3, floor: 17 };
    flow = afterStep(flow, { ...flow.game, state: 'dead', coins: 6, floor: 24 });
    assert.equal(flow.save.wallet.scales, 6);
    assert.deepEqual(flow.save.stats, { bestFloor: 24, runs: 1, scalesEarned: 6 });
    assert.equal(flow.save.progress.pendingRun, undefined);
});

test('leaving a backgrounded run banks it once and clears the checkpoint', () =>
{
    let flow;

    flow = transition(returning(), 'climb');
    flow.game = { ...flow.game, coins: 9, floor: 24 };
    flow = transition(flow, 'hidden');
    assert.deepEqual(flow.save.progress.pendingRun, { coins: 9, floor: 24 });
    assert.equal(transition(flow, 'hidden'), flow);
    flow = transition(flow, 'menu', 'next');
    assert.equal(flow.screen, 'main');
    assert.equal(flow.save.wallet.scales, 9);
    assert.deepEqual(flow.save.stats, { bestFloor: 24, runs: 1, scalesEarned: 9 });
    assert.equal(flow.save.progress.pendingRun, undefined);
});
