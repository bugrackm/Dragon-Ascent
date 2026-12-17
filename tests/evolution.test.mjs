import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    STAGES, UPGRADES, SCALES_PER_FLOOR, stageAbilities, evolveCost, canEvolve, evolve,
    upgradeCost, canBuyUpgrade, buyUpgrade,
} from '../src/evolution.js';
import { DEFAULTS, parseParams } from '../src/params.js';
import { jumpHeight } from '../src/physics.js';
import { loadSave } from '../src/save.js';
import { runBot } from './bot.mjs';

test('relic strength increases to the original tuning without changing movement or hitbox', () =>
{
    let stage;
    let abilities;
    let key;
    let params;
    let floors;
    let expected;

    assert.equal(STAGES.length, 4);
    assert.equal(DEFAULTS.dragonStage, 3);
    assert.equal(DEFAULTS.wingLaunch, 2100);
    assert.equal(DEFAULTS.rules.fireAura, 18);
    assert.equal(DEFAULTS.dashSpeed, 1250);
    expected = [2.08, 2.72, 3.45, 4.27];
    for (stage = 0; stage < STAGES.length; stage++)
    {
        abilities = stageAbilities(stage);
        assert.equal(abilities.index, stage);
        assert.equal(abilities.nameKey, 'stage.' + stage);
        for (key of ['wingLaunch', 'fireAura', 'dashSpeed'])
        {
            if (stage > 0)
                assert.ok(abilities[key] > stageAbilities(stage - 1)[key]);
            if (stage === 3)
                assert.equal(abilities[key], 1);
        }
        params = parseParams('?evre=' + stage);
        floors = jumpHeight(params.wingLaunch, params) / params.floorGap;
        assert.equal(Number(floors.toFixed(2)), expected[stage]);
        assert.equal(params.dashSpeed * params.rules.dashTime, 175 + stage * 25);
        assert.equal(params.rules.fireAura, DEFAULTS.rules.bobberRadius * abilities.fireAura);
        assert.deepEqual(params, {
            ...DEFAULTS, dragonStage: stage,
            wingLaunch: DEFAULTS.wingLaunch * abilities.wingLaunch,
            dashSpeed: DEFAULTS.dashSpeed * abilities.dashSpeed,
            rules: { ...DEFAULTS.rules, fireAura: DEFAULTS.rules.fireAura * abilities.fireAura },
        });
    }
});

test('saved stages and both lodestone levels apply, evre overrides only the stage', () =>
{
    let save;
    let params;
    let level;

    save = loadSave(null);
    assert.equal(parseParams('', save).dragonStage, 0);
    save.dragons.zeryn.stage = 2;
    for (level = 0; level <= 5; level++)
    {
        save.upgrades = { magnetTime: level, magnetRadius: 5 - level };
        params = parseParams('?evre=invalid', save);
        assert.equal(params.dragonStage, 2);
        assert.equal(params.wingLaunch, 1890);
        assert.equal(params.magnetTime, 6 + level);
        assert.equal(params.rules.magnetRadius, 460 - 40 * level);
    }
    params = parseParams('?evre=3', save);
    assert.equal(params.dragonStage, 3);
    assert.equal(params.wingLaunch, 2100);
    assert.equal(params.magnetTime, 11);
    assert.equal(save.dragons.zeryn.stage, 2);
});

function funded(scales)
{
    let save;

    save = loadSave(null);
    save.wallet.scales = scales;
    Object.freeze(save.wallet);
    Object.freeze(save.dragon);
    Object.freeze(save.upgrades);
    return (Object.freeze(save));
}

test('evolution to Efsane takes about 42 average 100-floor runs and charges once per stage', () =>
{
    let save;
    let next;
    let price;
    let total;
    let runs;
    let stage;
    let prices;
    let run_floors;
    let run_scales;

    save = funded(740);
    prices = [100, 220, 420];
    total = 0;
    for (stage = 0; stage < 3; stage++)
    {
        price = evolveCost(stage);
        assert.equal(price, prices[stage]);
        assert.ok(canEvolve(save));
        next = evolve(save);
        assert.equal(save.dragons.zeryn.stage, stage);
        assert.equal(next.dragons.zeryn.stage, stage + 1);
        assert.equal(next.wallet.scales, save.wallet.scales - price);
        total += price;
        save = next;
    }
    run_floors = 100;
    run_scales = run_floors * SCALES_PER_FLOOR
        + Math.floor(run_floors / DEFAULTS.rules.milestoneEvery) * DEFAULTS.rules.milestoneScales;
    runs = total / run_scales;
    assert.equal(total, 740);
    assert.equal(Number(run_scales.toFixed(1)), 17.6);
    assert.ok(Math.abs(runs - 42) <= 42 * 0.15);
    assert.equal(evolveCost(3), null);
    assert.equal(canEvolve(save), false);
    assert.equal(evolve(save), save);
    save = funded(evolveCost(0) - 1);
    assert.equal(canEvolve(save), false);
    assert.equal(evolve(save), save);
    assert.equal(evolve(funded(evolveCost(0))).wallet.scales, 0);
});

test('both upgrades use the five prices, and only a successful purchase changes the selected level', () =>
{
    let id;
    let save;
    let next;
    let price;
    let prices;
    let level;

    assert.deepEqual(Object.keys(UPGRADES), ['magnetTime', 'magnetRadius']);
    prices = [50, 80, 130, 210, 340];
    for (id of Object.keys(UPGRADES))
    {
        save = funded(1000);
        for (level = 0; level < 5; level++)
        {
            price = upgradeCost(id, level);
            assert.equal(price, prices[level]);
            assert.ok(canBuyUpgrade(save, id));
            next = buyUpgrade(save, id);
            assert.equal(save.upgrades[id], level);
            assert.deepEqual(next.upgrades, { ...save.upgrades, [id]: level + 1 });
            assert.equal(next.wallet.scales, save.wallet.scales - price);
            save = next;
        }
        assert.equal(upgradeCost(id, 5), null);
        assert.equal(canBuyUpgrade(save, id), false);
        assert.equal(buyUpgrade(save, id), save);
        save = funded(upgradeCost(id, 0) - 1);
        assert.equal(canBuyUpgrade(save, id), false);
        assert.equal(buyUpgrade(save, id), save);
        save = funded(upgradeCost(id, 0));
        assert.equal(buyUpgrade(save, id).wallet.scales, 0);
        assert.equal(buyUpgrade(save, 'constructor'), save);
    }
});

test('the hatchling momentum bot reproduces its run and earnings', () =>
{
    let params;
    let result;

    params = parseParams('', loadSave(null));
    result = runBot('m-0', params, 'momentum');
    assert.equal(result.state, 'dead');
    assert.ok(result.coins > 0);
    assert.deepEqual(runBot('m-0', params, 'momentum'), result);
});
