import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterStep, createFlow, menuOptions, transition } from '../src/app-flow.js';
import { wardenCard } from '../src/boss/wardens.js';
import { bankRun, createSaveStore, loadSave, pendingHatch, resetProgress } from '../src/save.js';

function menu(floor, stage = 3)
{
    let save;
    let run;

    save = loadSave();
    save.dragons.zeryn.stage = stage;
    save.progress.tutorialDone = true;
    run = transition(createFlow('', save, 'en', 'valley'), 'climb');
    run = afterStep(run, { ...run.game, state: 'dead', floor });
    return (transition(run, 'menu', 'next'));
}

function finish(flow, seconds, state = 'victory')
{
    return (afterStep(flow, { ...flow.game, tick: seconds * 120, state }));
}

test('normal run banking unlocks at 200, including old best floors but excluding tutorial and live runs', () =>
{
    let flow;
    let save;

    flow = menu(199);
    assert.equal(menuOptions(flow.save).locked, true);
    assert.equal(transition(flow, 'wardens'), flow);
    save = bankRun(flow.save, { mode: 'tutorial', state: 'dead', floor: 201 });
    assert.equal(menuOptions(save).locked, true);
    save = bankRun(save, { mode: 'normal', state: 'running', floor: 200 });
    assert.equal(menuOptions(save).locked, true);
    assert.equal(menu(200).save.progress.bossUnlocked, true);
    assert.equal(menu(201).save.progress.bossUnlocked, true);
    save = loadSave({ getItem: () => '{"version":1,"stats":{"bestFloor":200}}' });
    assert.equal(menuOptions(save).locked, false);
});

test('each win opens the next fight and replays pay one fifth', () =>
{
    let flow;
    let id;
    let reward;
    let card;
    let total;
    let species;

    flow = transition(menu(200), 'wardens');
    assert.equal(flow.screen, 'selection');
    assert.equal(transition(flow, 'back').screen, 'main');
    assert.equal(transition(flow, 'fight', 'unknown'), flow);
    assert.equal(transition(flow, 'fight', 'sailwing'), flow);
    assert.equal(wardenCard(flow.save.progress, 'sailwing', flow.save.dragons.zeryn.stage).unlocked, false);
    flow = transition(finish(transition(flow, 'fight', 'meander'), 59), 'back');
    assert.equal(flow.screen, 'hatch');
    flow = transition(flow, 'hatchEnd');
    assert.equal(flow.screen, 'selection');
    assert.equal(flow.save.dragons.orhun.hatched, true);
    assert.equal(transition(flow, 'fight', 'thunderanvil'), flow);
    total = 100;
    for ([id, reward, species] of [['sailwing', 150, 'sema'], ['thunderanvil', 220, 'bora']])
    {
        card = wardenCard(flow.save.progress, id, flow.save.dragons.zeryn.stage);
        assert.ok(card.enabled && card.unlocked);
        assert.equal(card.reward, reward);
        flow = transition(flow, 'fight', id);
        assert.equal(flow.game.id, id);
        flow = finish(flow, 73);
        assert.equal(flow.reward, reward);
        assert.equal(flow.screen, 'boss-result');
        assert.equal(flow.hatch, species);
        assert.deepEqual(flow.save.dragons[species], { stage: 0, unlocked: true, hatched: false });
        assert.equal(flow.save.dragon.selected, 'zeryn');
        flow = transition(flow, 'again');
        assert.equal(flow.screen, 'hatch');
        flow = transition(flow, 'hatchEnd');
        assert.equal(flow.screen, 'selection');
        assert.equal(flow.save.dragons[species].hatched, true);
        flow.save.dragons[species].stage = 1;
        flow = finish(transition(flow, 'fight', id), 68);
        assert.equal(flow.hatch, null);
        assert.equal(flow.save.dragons[species].stage, 1);
        assert.equal(flow.reward, reward / 5);
        total += reward + reward / 5;
        assert.equal(flow.save.wallet.scales, total);
        flow = transition(flow, 'back');
    }
});

test('victory banks exactly once, retains the fastest clear across reloads and pays 20 percent on replay', () =>
{
    let fight;
    let win;
    let again;
    let saved;
    let lost;

    fight = transition(transition(menu(200), 'wardens'), 'fight', 'meander');
    assert.equal(fight.game.mode, 'boss');
    win = finish(fight, 76.5);
    assert.equal(win.screen, 'boss-result');
    assert.equal(win.reward, 100);
    assert.equal(win.save.wallet.scales, 100);
    assert.equal(finish(win, 77).save, win.save);
    assert.equal(fight.save.wallet.scales, 0);
    saved = loadSave({ getItem: () => JSON.stringify(win.save) });
    assert.deepEqual(saved, win.save);
    assert.deepEqual(saved.progress.wardens.meander, { beaten: true, bestTime: 76.5 });
    again = transition({ ...win, save: saved }, 'again');
    assert.equal(again.screen, 'hatch');
    again = transition(transition(again, 'skip'), 'fight', 'meander', () => 'retry');
    assert.equal(again.game.tick, 0);
    win = finish(again, 78);
    assert.equal(win.reward, 20);
    assert.equal(win.save.progress.wardens.meander.bestTime, 76.5);
    win = finish(transition(win, 'again'), 63);
    assert.equal(win.save.progress.wardens.meander.bestTime, 63);
    assert.equal(win.save.wallet.scales, 140);
    assert.deepEqual(win.save.stats, { bestFloor: 200, runs: 1, scalesEarned: 140 });
    lost = finish(transition(win, 'again'), 14, 'defeat');
    assert.equal(lost.reward, 0);
    assert.equal(lost.save, win.save);
    assert.equal(menuOptions(resetProgress(lost.save)).locked, true);
});

test('bekci skips the lock and tutorial only for live patterns, hide pauses and abandoning pays nothing', () =>
{
    let save;
    let run;
    let paused;
    let back;
    let id;

    save = loadSave();
    run = createFlow('?bekci=meander&evre=2&seed=demo', save, 'tr', 'fallback', 1140);
    assert.equal(run.game.mode, 'boss');
    assert.equal(run.game.params.dragonStage, 2);
    assert.equal(run.game.seed, 'demo');
    assert.equal(run.game.viewHeight, 1140);
    assert.equal(run.screen, 'play');
    assert.equal(transition(finish(run, 10, 'defeat'), 'back').screen, 'main');
    paused = transition(run, 'hidden');
    assert.equal(paused.screen, 'pause');
    assert.equal(transition(paused, 'resume').game, run.game);
    back = transition(paused, 'menu', 'next');
    assert.equal(back.save, save);
    assert.equal(back.game.mode, 'normal');
    for (id of ['sailwing', 'thunderanvil'])
        assert.equal(createFlow('?bekci=' + id, save, 'tr', 'demo').game.id, id);
    assert.equal(createFlow('?bekci=unknown', save, 'tr', 'demo').game.mode, 'tutorial');
});

test('each Warden requires the floor, saved stage and previous win in selection and preview rewards', () =>
{
    let id;
    let stage;
    let previous;
    let flow;
    let save;
    let fight;
    let win;
    let floor;
    let beaten;
    let eligible;
    let card;
    let saved_stage;
    let reward;

    previous = null;
    for ([id, stage] of [['meander', 1], ['sailwing', 2], ['thunderanvil', 3]])
    {
        for ([floor, beaten] of [[199, true], [200, false], [200, true]])
        {
            for (saved_stage of [stage - 1, stage])
            {
                flow = menu(floor, saved_stage);
                save = flow.save;
                if (previous && beaten)
                    save.progress.wardens = { [previous]: { beaten: true } };
                eligible = floor === 200 && saved_stage === stage && (!previous || beaten);
                card = wardenCard(save.progress, id, saved_stage);
                assert.equal(card.unlocked, eligible);
                flow = transition(flow, 'wardens');
                assert.equal(transition(flow, 'fight', id).game.id === id, eligible);
                fight = createFlow('?bekci=' + id + '&evre=3', save, 'en', 'trial');
                assert.equal(fight.game.id, id);
                win = finish(fight, 70);
                assert.equal(win.screen, 'boss-result');
                reward = 0;
                if (eligible)
                    reward = card.reward;
                assert.equal(win.reward, reward);
                assert.equal(win.save === save, !eligible);
                assert.equal(win.save.progress.wardens?.[id]?.beaten === true, eligible);
            }
        }
        previous = id;
    }
});

test('Fight, Back then Fight and Again each draw a new seed', () =>
{
    let flow;
    let seeds;

    function nextSeed()
    {
        return (seeds.shift());
    }

    seeds = ['one', 'two', 'three'];
    flow = transition(menu(200), 'wardens');
    flow = transition(flow, 'fight', 'meander', nextSeed);
    assert.equal(flow.game.seed, 'one');
    flow = transition(finish(flow, 10, 'defeat'), 'back');
    flow = transition(flow, 'fight', 'meander', nextSeed);
    assert.equal(flow.game.seed, 'two');
    flow = transition(transition(finish(flow, 50), 'back'), 'skip');
    flow = transition(flow, 'fight', 'meander', nextSeed);
    assert.equal(flow.game.seed, 'three');
    flow = createFlow('?seed=fixed&bekci=meander', flow.save, 'en', 'unused');
    assert.equal(transition(finish(flow, 50), 'again', undefined, nextSeed).game.seed, 'fixed');
    flow = transition(finish(flow, 50), 'back');
    assert.equal(flow.screen, 'selection');
    assert.equal(transition(flow, 'fight', 'meander', nextSeed).game.seed, 'fixed');
});

test('a floor 200 checkpoint unlocks Wardens before banking the run', () =>
{
    let run;
    let paused;
    let floor;

    run = transition(menu(199), 'climb');
    for (floor of [199, 200, 201])
    {
        run.game = { ...run.game, floor, coins: 7 };
        paused = transition(run, 'hidden');
        assert.equal(menuOptions(paused.save).locked, floor < 200);
        assert.equal(paused.save.wallet.scales, 0);
        assert.equal(paused.save.stats, run.save.stats);
        assert.equal(transition(paused, 'hidden'), paused);
        assert.equal(menuOptions(transition(paused, 'resume').save).locked, floor < 200);
    }
});

test('only the first Meander victory hatches Orhun, without changing the active species', () =>
{
    let flow;
    let win;
    let id;

    flow = transition(menu(200), 'wardens');
    win = finish(transition(flow, 'fight', 'meander'), 55);
    assert.deepEqual(win.save.dragons.orhun, { stage: 0, unlocked: true, hatched: false });
    assert.equal(win.save.dragon.selected, 'zeryn');
    assert.equal(win.hatch, 'orhun');
    assert.equal(transition(win, 'escape').screen, 'hatch');
    assert.equal(flow.save.dragons.orhun.unlocked, false);
    flow = transition(win, 'back');
    assert.equal(flow.save.dragons.orhun.hatched, false);
    flow = transition(flow, 'skip');
    assert.equal(flow.save.dragons.orhun.hatched, true);
    flow.save.dragons.orhun.stage = 2;
    for (id of ['meander', 'sailwing', 'thunderanvil'])
    {
        win = finish(transition(flow, 'fight', id), 42);
        assert.equal(win.hatch, { meander: null, sailwing: 'sema', thunderanvil: 'bora' }[id]);
        assert.equal(win.save.dragons.orhun.stage, 2);
        assert.equal(win.save.dragons.sema.unlocked, id !== 'meander');
        assert.equal(win.save.dragons.bora.unlocked, id === 'thunderanvil');
        flow = transition(win, 'back');
        if (win.hatch)
            flow = transition(flow, 'skip');
        assert.equal(flow.screen, 'selection');
    }
});

test('a migrated Meander win hatches on startup until the scene is completed and saved', () =>
{
    let data;
    let storage;
    let store;
    let flow;
    let action;

    data = new Map();
    storage = { getItem: data.get.bind(data), setItem: data.set.bind(data) };
    for (action of ['hatchEnd', 'skip', 'escape'])
    {
        data.set('dragon-ascent.save', JSON.stringify({
            version: 2, dragon: { stage: 3 },
            progress: { introSeen: true, tutorialDone: true, wardens: { meander: { beaten: true } } },
        }));
        store = createSaveStore(storage);
        assert.deepEqual(store.current.dragons.orhun, { stage: 0, unlocked: true, hatched: false });
        flow = createFlow('', store.current, 'tr', 'migration');
        assert.equal(flow.screen, 'hatch');
        assert.equal(flow.hatch, 'orhun');
        assert.equal(createFlow('', loadSave(storage), 'tr', 'interrupted').screen, 'hatch');
        flow = transition(flow, action);
        assert.equal(flow.screen, 'main');
        store.update(flow.save);
        flow = createFlow('', loadSave(storage), 'tr', 'reload');
        assert.equal(flow.screen, 'main');
        assert.equal(flow.save.dragons.orhun.hatched, true);
        assert.equal(flow.save.dragons.zeryn.stage, 3);
    }
});

test('a pending v3 hatch survives a preview and plays before entering the main menu', () =>
{
    let save;
    let flow;

    save = loadSave();
    save.dragons.orhun = { unlocked: true, stage: 2 };
    save = loadSave({ getItem: () => JSON.stringify(save) });
    assert.equal(pendingHatch(save), 'orhun');
    flow = createFlow('?yumurta=orhun', save, 'tr', 'preview');
    flow = transition(flow, 'hatchEnd');
    assert.equal(flow.screen, 'selection');
    assert.equal(flow.save, save);
    assert.equal(flow.save.dragons.orhun.hatched, false);
    flow = transition(flow, 'back');
    assert.equal(flow.screen, 'hatch');
    flow = transition(flow, 'escape');
    assert.equal(flow.screen, 'main');
    assert.equal(flow.save.dragons.orhun.hatched, true);
    assert.equal(flow.save.dragons.orhun.stage, 2);
});

test('previous Sailwing and Thunderanvil wins queue each missing hatch once across reloads', () =>
{
    let save;
    let flow;
    let id;

    save = loadSave();
    save.progress.introSeen = true;
    save.progress.tutorialDone = true;
    save.progress.wardens = { sailwing: { beaten: true }, thunderanvil: { beaten: true } };
    save = loadSave({ getItem: () => JSON.stringify(save) });
    flow = createFlow('', save, 'tr', 'old');
    for (id of ['sema', 'bora'])
    {
        assert.equal(flow.screen, 'hatch');
        assert.equal(flow.hatch, id);
        assert.deepEqual(flow.save.dragons[id], { stage: 0, unlocked: true, hatched: false });
        flow = transition(flow, 'hatchEnd');
        save = loadSave({ getItem: () => JSON.stringify(flow.save) });
        assert.equal(save.dragons[id].hatched, true);
        assert.equal(createFlow('', save, 'tr', 'reload').hatch, flow.hatch ?? undefined);
    }
    assert.equal(flow.screen, 'main');
    assert.equal(pendingHatch(save), null);
});

test('yumurta previews bypass intro without granting a dragon or victory', () =>
{
    let save;
    let flow;
    let id;

    save = loadSave();
    for (id of ['orhun', 'sema', 'bora'])
    {
        flow = createFlow('?yumurta=' + id, save, 'tr', 'egg');
        assert.equal(flow.screen, 'hatch');
        assert.equal(flow.hatch, id);
        flow = transition(flow, 'escape');
        assert.equal(flow.screen, 'selection');
        assert.deepEqual(flow.save, loadSave());
    }
    assert.equal(createFlow('?yumurta=zeryn', save, 'tr', 'egg').screen, 'intro');
});
