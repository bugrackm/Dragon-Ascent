import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, stepGame } from '../src/game.js';
import { consumeItem, createInventory, selectSlot, storeItem } from '../src/inventory.js';
import { parseParams } from '../src/params.js';
import { advance } from '../src/sim.js';

test('pickup fills the selected empty slot first and accepts duplicates in the other', () =>
{
    let empty;
    let first;
    let second;

    empty = selectSlot(createInventory(2, null), 1);
    first = storeItem(empty, 'fire');
    second = storeItem(first, 'fire');
    assert.deepEqual(empty.slots, [null, null]);
    assert.deepEqual(first, { slots: [null, 'fire'], selected: 1 });
    assert.deepEqual(second, { slots: ['fire', 'fire'], selected: 1 });
    assert.equal(storeItem(second, 'wings'), second);
    assert.deepEqual(consumeItem(second), { slots: ['fire', null], selected: 0 });
    assert.deepEqual(second.slots, ['fire', 'fire']);
});

test('one slot keeps its held pickup until use and ignores slot 2', () =>
{
    let inventory;

    inventory = createInventory(1, 'wings');
    assert.deepEqual(inventory, { slots: ['wings'], selected: 0 });
    assert.equal(selectSlot(inventory, 1), inventory);
    assert.equal(storeItem(inventory, 'fire'), inventory);
    inventory = consumeItem(inventory);
    assert.deepEqual(inventory, { slots: [null], selected: 0 });
    assert.equal(consumeItem(inventory), inventory);
    assert.deepEqual(storeItem(inventory, 'fire'), { slots: ['fire'], selected: 0 });
});

test('selection precedes use and a multi-step frame preserves the automatic switch', () =>
{
    let p;
    let game;
    let next;

    p = parseParams('?esya=wings');
    game = stepGame(createGame('select-use', p), { start: true }, p.rules.step);
    game = stepGame(game, { slot: 1, use: true }, p.rules.step);
    assert.deepEqual(game.inventory, { slots: ['wings', null], selected: 1 });
    assert.deepEqual(game.events, []);
    game.inventory = storeItem(game.inventory, 'dash');
    game = stepGame(game, { slot: 0, swipe: 1 }, p.rules.step);
    assert.equal(game.dash, null);
    assert.equal(game.inventory.selected, 0);

    next = advance(game, 3 * p.rules.step, { slot: 1, swipe: -1 });
    assert.deepEqual(next.events, [{ type: 'dash' }]);
    assert.equal(next.game.dash.direction, -1);
    assert.deepEqual(next.game.inventory, { slots: ['wings', null], selected: 0 });
    next = advance(next.game, p.rules.step, { use: true });
    assert.deepEqual(next.events, [{ type: 'wings' }]);
    assert.deepEqual(next.game.inventory, { slots: [null, null], selected: 0 });
});
