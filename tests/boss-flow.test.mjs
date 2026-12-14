import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterStep, createFlow, menuOptions, transition } from '../src/app-flow.js';
import { wardenCard } from '../src/boss/wardens.js';
import { bankRun, loadSave, resetProgress } from '../src/save.js';

function menu(floor)
{
    let save;
    let run;

    save = loadSave();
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

    flow = transition(menu(200), 'wardens');
    assert.equal(flow.screen, 'selection');
    assert.equal(transition(flow, 'back').screen, 'main');
    assert.equal(transition(flow, 'fight', 'unknown'), flow);
    assert.equal(transition(flow, 'fight', 'sailwing'), flow);
    assert.equal(wardenCard(flow.save.progress, 'sailwing').unlocked, false);
    flow = transition(finish(transition(flow, 'fight', 'meander'), 59), 'back');
    assert.equal(flow.screen, 'selection');
    assert.equal(transition(flow, 'fight', 'thunderanvil'), flow);
    total = 150;
    for ([id, reward] of [['sailwing', 250], ['thunderanvil', 400]])
    {
        card = wardenCard(flow.save.progress, id);
        assert.ok(card.enabled && card.unlocked);
        flow = transition(flow, 'fight', id);
        assert.equal(flow.game.id, id);
        flow = finish(flow, 73);
        assert.equal(flow.reward, reward);
        flow = finish(transition(flow, 'again'), 68);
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
    assert.equal(win.reward, 150);
    assert.equal(win.save.wallet.scales, 150);
    assert.equal(finish(win, 77).save, win.save);
    assert.equal(fight.save.wallet.scales, 0);
    saved = loadSave({ getItem: () => JSON.stringify(win.save) });
    assert.deepEqual(saved, win.save);
    assert.deepEqual(saved.progress.wardens.meander, { beaten: true, bestTime: 76.5 });
    again = transition({ ...win, save: saved }, 'again', 'retry');
    assert.equal(again.game.tick, 0);
    win = finish(again, 78);
    assert.equal(win.reward, 30);
    assert.equal(win.save.progress.wardens.meander.bestTime, 76.5);
    win = finish(transition(win, 'again'), 63);
    assert.equal(win.save.progress.wardens.meander.bestTime, 63);
    assert.equal(win.save.wallet.scales, 210);
    assert.deepEqual(win.save.stats, { bestFloor: 200, runs: 1, scalesEarned: 210 });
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
