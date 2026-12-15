import { consumeItem, selectSlot } from './inventory.js';
import { moveDirection } from './physics.js';
import { fireBurst } from './world/enemies.js';

function startDash(game, input, tick, dt, events)
{
    let direction;
    let steps;

    direction = input.swipe || moveDirection(input) || Math.sign(game.player.vx) || game.facing;
    steps = Math.ceil(game.params.rules.dashTime / dt);
    events.push({ type: 'dash' });
    return ({
        ...game, dash: { direction, endTick: tick + steps - 1 },
        player: { ...game.player, boostLeft: 0 },
    });
}

function useWings(game, tick, dt, events)
{
    let p;

    p = game.params;
    events.push({ type: 'wings' });
    return ({
        ...game, flap: { tick },
        player: { ...game.player, vy: Math.min(game.player.vy, -p.wingLaunch) },
        immuneUntil: Math.max(game.immuneUntil, tick + Math.ceil(p.rules.wingImmunity / dt)),
    });
}

function useFire(game, tick, dt, events)
{
    let p;
    let result;

    p = game.params;
    result = fireBurst(game.tower.enemies, game.cameraY, game.viewHeight, game.tick * dt, p);
    events.push(...result.events, { type: 'fire_burst', burned: result.events.length });
    if (game.fireUntil < tick)
        events.push({ type: 'fire_start' });
    return ({
        ...game, fireUntil: tick + Math.ceil(p.fireTime / dt),
        burst: { tick, x: game.player.x, y: game.player.y - p.rules.playerHeight / 2 },
        tower: { ...game.tower, enemies: result.enemies },
        coins: game.coins + result.coins,
    });
}

export function applyItemInput(game, input, tick, dt, events)
{
    let inventory;
    let kind;

    inventory = selectSlot(game.inventory, input.slot);
    if (inventory !== game.inventory)
        game = { ...game, inventory };
    if (game.grounded)
        return (game);
    kind = inventory.slots[inventory.selected];
    if (!kind || !(input.use || (input.swipe && kind === 'dash')))
        return (game);
    game = { ...game, inventory: consumeItem(inventory) };
    if (kind === 'dash')
        return (startDash(game, input, tick, dt, events));
    if (kind === 'wings')
        return (useWings(game, tick, dt, events));
    return (useFire(game, tick, dt, events));
}
