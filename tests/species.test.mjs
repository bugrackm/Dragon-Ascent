import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlow, transition } from '../src/app-flow.js';
import { dragonSkin } from '../src/dragon-skins.js';
import { DEFAULTS, parseParams } from '../src/params.js';
import { loadSave } from '../src/save.js';
import { shopView } from '../src/shop.js';
import { SPECIES } from '../src/species.js';

test('all species share the same hitbox and only playable species accept previews', () =>
{
    let id;
    let stage;
    let params;
    let species;

    assert.deepEqual(Object.keys(SPECIES), ['zeryn', 'orhun', 'sema', 'bora']);
    assert.equal(DEFAULTS.species, 'zeryn');
    for (id of Object.keys(SPECIES))
    {
        species = SPECIES[id];
        assert.equal(species.warden, { zeryn: null, orhun: 'meander', sema: 'sailwing', bora: 'thunderanvil' }[id]);
        assert.equal(species.playable, true);
        assert.equal(species.power, { zeryn: null, orhun: 'stoneScale', sema: 'glide', bora: 'stormDash' }[id]);
        for (stage = 0; stage < 4; stage++)
        {
            params = parseParams('?soy=' + id + '&evre=' + stage);
            assert.equal(params.species, id);
            assert.equal(params.power, stage === 3 ? species.power : null);
            assert.equal(params.rules.playerWidth, 34);
            assert.equal(params.rules.playerHeight, 40);
            assert.equal(dragonSkin(params), SPECIES[params.species].stages[stage]);
            assert.ok(species.stages[stage].frames.stand);
        }
    }
});

test('v1 and v2 keep Zeryn’s stage and wallet and start with locked companions', () =>
{
    let version;
    let save;

    for (version of [1, 2])
    {
        save = loadSave({ getItem: () => JSON.stringify({ version, dragon: { stage: 2 }, wallet: { scales: 321 } }) });
        assert.equal(save.version, 3);
        assert.deepEqual(save.dragon, { selected: 'zeryn' });
        assert.equal(save.dragons.zeryn.stage, 2);
        assert.deepEqual(save.dragons.orhun, { unlocked: false, stage: 0, hatched: false });
        assert.equal(save.wallet.scales, 321);
    }
});

test('v3 rejects locked and unknown selections and clamps progress', () =>
{
    let save;
    let id;
    let restored;

    save = loadSave();
    for (id of ['sema', 'bora', 'orhun', 'constructor', '__proto__'])
    {
        save.dragon.selected = id;
        restored = loadSave({ getItem: () => JSON.stringify(save) });
        assert.equal(restored.dragon.selected, 'zeryn');
        assert.equal(restored.dragons.sema.unlocked, false);
    }
    for (id of ['orhun', 'sema', 'bora'])
    {
        save.dragon.selected = id;
        save.dragons[id] = { unlocked: true, stage: 7 };
        restored = loadSave({ getItem: () => JSON.stringify(save) });
        assert.equal(restored.dragon.selected, id);
        assert.equal(restored.dragons[id].stage, 3);
    }
});

test('params, evolution prices and Warden eligibility follow the selected species', () =>
{
    let save;
    let flow;

    save = loadSave();
    save.progress = { ...save.progress, tutorialDone: true, introSeen: true, bossUnlocked: true };
    save.dragon.selected = 'orhun';
    save.dragons.orhun = { unlocked: true, stage: 0, hatched: true };
    save.dragons.zeryn.stage = 3;
    save.wallet.scales = 100;
    flow = createFlow('', save, 'tr', 'species');
    assert.equal(flow.game.params.species, 'orhun');
    assert.equal(flow.game.params.dragonStage, 0);
    assert.equal(shopView(save).price, 100);
    flow = transition(flow, 'wardens');
    assert.equal(transition(flow, 'fight', 'meander'), flow);
    flow = transition(transition(transition(flow, 'back'), 'dragon'), 'evolve');
    assert.equal(flow.game.params.dragonStage, 1);
    assert.deepEqual(flow.save.dragons.orhun, { unlocked: true, stage: 1, hatched: true });
    assert.equal(flow.save.dragons.zeryn.stage, 3);
    assert.equal(save.dragons.orhun.stage, 0);
    flow = transition(transition(flow, 'back'), 'wardens');
    assert.equal(transition(flow, 'fight', 'meander').game.mode, 'boss');
});

test('the shop persists only available species and shares magnet upgrades across them', () =>
{
    let save;
    let flow;
    let id;

    save = loadSave();
    save.progress.introSeen = true;
    save.progress.tutorialDone = true;
    save.wallet.scales = 150;
    flow = transition(createFlow('', save, 'tr', 'shop'), 'dragon');
    for (id of ['orhun', 'sema', 'bora', 'zeryn', '__proto__'])
        assert.equal(transition(flow, 'species', id), flow);
    save.dragons.orhun = { unlocked: true, stage: 0, hatched: true };
    flow = transition(flow, 'species', 'orhun');
    assert.equal(flow.game.params.species, 'orhun');
    assert.equal(save.dragon.selected, 'zeryn');
    flow = transition(transition(flow, 'evolve'), 'upgrade', 'magnetTime');
    assert.equal(flow.save.wallet.scales, 0);
    assert.deepEqual(loadSave({ getItem: () => JSON.stringify(flow.save) }), flow.save);
    flow = transition(flow, 'species', 'zeryn');
    assert.equal(flow.game.params.dragonStage, 0);
    assert.equal(flow.game.params.magnetTime, 7);
    assert.equal(flow.save.dragons.orhun.stage, 1);
});
