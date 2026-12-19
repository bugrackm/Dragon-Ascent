import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterStep } from '../src/app-flow.js';
import { chainBonus, createChain, landChain } from '../src/chain.js';
import { createGame, stepGame } from '../src/game.js';
import { parseParams } from '../src/params.js';
import { loadSave } from '../src/save.js';
import { advance } from '../src/sim.js';
import { launch } from './launch.mjs';

const p = parseParams('');
const dt = p.rules.step;

function land(game, index)
{
    let y;
    let platform;

    y = -index * p.floorGap;
    platform = { index, y, x: 0, width: p.rules.width, type: 'solid' };
    return (stepGame({
        ...game,
        cameraY: y - 400,
        tower: { ...game.tower, platforms: [platform] },
        player: { ...game.player, y: y - 1, vx: 0, vy: 200 },
    }, {}, dt));
}

function runningChain()
{
    let game;

    game = launch('elder-chain', p);
    game = land(game, 2);
    game = land(game, 5);
    game = land(game, 7);
    game = land(game, 9);
    return (land(game, 11));
}

test('qualifying landings use the previous takeoff and grow links, floors and best', () =>
{
    let game;

    game = launch('elder-chain', p);
    assert.deepEqual(game.chain, { links: 0, floors: 0, best: 0 });
    game = land(game, 2);
    assert.deepEqual(game.events.find(({ type }) => type === 'chain_link'), { type: 'chain_link', links: 1, gained: 2 });
    game = land(game, 5);
    assert.deepEqual(game.events.find(({ type }) => type === 'chain_link'), { type: 'chain_link', links: 2, gained: 3 });
    assert.deepEqual(game.chain, { links: 2, floors: 5, best: 2 });
    assert.deepEqual(game.chainPop, { tick: game.tick });
});

test('one-floor, same-floor and lower landings pay once and preserve best', () =>
{
    let before;
    let after;
    let index;

    before = runningChain();
    for (index of [12, 11, 10])
    {
        after = land(before, index);
        assert.deepEqual(after.events.at(-1), { type: 'chain_end', links: 5, floors: 11, bonus: 1 });
        assert.deepEqual(after.chain, { links: 0, floors: 0, best: 5 });
        assert.deepEqual(after.chainEndPop, { tick: after.tick, links: 5, bonus: 1 });
        assert.equal(after.coins, before.coins + 1);
        assert.equal(land(after, index).coins, after.coins);
        assert.deepEqual(land(after, index + 2).chain, { links: 1, floors: 2, best: 5 });
    }
    assert.deepEqual(before.chain, { links: 5, floors: 11, best: 5 });
});

test('the chain pays one scale for every five links', () =>
{
    let chain;
    let index;

    chain = createChain();
    for (index = 1; index <= 4; index++)
    {
        chain = landChain(chain, 2, p).chain;
        assert.deepEqual(landChain(chain, 1, p), {
            chain: { links: 0, floors: 0, best: index },
            bonus: 0,
            events: [{ type: 'chain_end', links: index, floors: index * 2, bonus: 0 }],
        });
    }
    assert.equal(chainBonus(0, p), 0);
    assert.equal(chainBonus(4, p), 0);
    assert.equal(chainBonus(5, p), 1);
    assert.equal(chainBonus(9, p), 1);
    assert.equal(chainBonus(10, p), 2);
    assert.equal(chainBonus(20, p), 4);
});

test('a chain break at a milestone pays both rewards with independent feedback', () =>
{
    let game;
    let next;

    game = runningChain();
    game = { ...game, takeoff: { ...game.takeoff, floor: 49 } };
    next = land(game, 50);
    assert.equal(next.coins, game.coins + 1 + p.rules.milestoneScales);
    assert.deepEqual(next.chainEndPop, { tick: next.tick, links: 5, bonus: 1 });
    assert.deepEqual(next.bonusPop, { tick: next.tick, amount: p.rules.milestoneScales });
});

test('death pays before the death event and the result banks the whole reward once', () =>
{
    let game;
    let dead;
    let result;

    game = runningChain();
    dead = stepGame({
        ...game,
        player: { ...game.player, y: game.cameraY + game.viewHeight + p.rules.playerHeight + 10 },
        tower: { ...game.tower, platforms: [] },
    }, {}, dt);
    assert.equal(dead.state, 'dead');
    assert.deepEqual(dead.events.at(-2), { type: 'chain_end', links: 5, floors: 11, bonus: 1 });
    assert.equal(dead.events.at(-1).type, 'death');
    assert.equal(dead.coins, game.coins + 1);
    assert.equal(stepGame(dead, {}, dt).coins, dead.coins);
    assert.deepEqual(dead.chain, { links: 0, floors: 0, best: 5 });
    result = afterStep({ game, save: loadSave() }, dead);
    assert.equal(result.screen, 'over');
    assert.equal(result.save.wallet.scales, dead.coins);
    assert.deepEqual(afterStep(result, dead).save, result.save);
});

test('tutorial landings leave chain state and events alone', () =>
{
    let game;
    let next;

    game = runningChain();
    game = { ...game, tutorial: { normalSeed: game.seed, landing: { index: 0, y: 0 }, lesson: null } };
    next = land(game, 13);
    assert.equal(next.tutorial.landing.index, 13);
    assert.equal(next.chain, game.chain);
    assert.equal(next.chainPop, game.chainPop);
    assert.equal(next.chainEndPop, game.chainEndPop);
    assert.ok(next.events.every(({ type }) => !type.startsWith('chain_')));
    next = land(next, 14);
    assert.equal(next.chain, game.chain);
    assert.ok(next.events.every(({ type }) => !type.startsWith('chain_')));
});

test('zincir tunes and clamps the minimum qualifying gain', () =>
{
    let tuned;

    tuned = parseParams('?zincir=3');
    assert.equal(p.chainMinFloors, 2);
    assert.equal(tuned.chainMinFloors, 3);
    assert.equal(parseParams('?zincir=0').chainMinFloors, 1);
    assert.equal(parseParams('?zincir=6').chainMinFloors, 5);
    assert.equal(parseParams('?zincir=bad').chainMinFloors, 2);
    assert.deepEqual(landChain(createChain(), 2, tuned).events, []);
    assert.deepEqual(landChain(createChain(), 3, tuned).events, [{ type: 'chain_link', links: 1, gained: 3 }]);
});

test('a seeded full-speed launch produces a chain link through fixed-step advance', () =>
{
    let game;
    let next;
    let frame;
    let event;

    game = createGame('chain-0', p);
    for (frame = 0; frame < 60; frame++)
    {
        next = advance(game, 4 * dt, (time) => ({ start: time === 0, use: time >= 0.5, right: true }));
        game = next.game;
        event = next.events.find(({ type }) => type === 'chain_link');
        if (event)
            break;
    }
    assert.deepEqual(event, { type: 'chain_link', links: 1, gained: 3 });
    assert.deepEqual(game.chain, { links: 1, floors: 3, best: 1 });
});
