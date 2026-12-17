import { storeItem } from './inventory.js';
import { coinProgress, collectCoin, flyCoins, launchCoins } from './world/coins.js';
import { touchesItem } from './world/pickups.js';
import { recordLanding } from './world/platforms.js';

export function updatePlatforms(game, player, landing, dt, events)
{
    const { tower, params: p } = game;
    let tick;
    let time;
    let platforms;
    let effects;
    let inventory;
    let stored;
    let progress;
    let flying_coins;
    let platform;
    let next;
    let pickup;
    let kind;
    let i;

    tick = game.tick + 1;
    time = game.tick * dt;
    platforms = tower.platforms;
    effects = game.effects;
    inventory = game.inventory;
    progress = coinProgress(game, tick, dt);
    flying_coins = game.flyingCoins;
    for (i = 0; i < platforms.length; i++)
    {
        platform = platforms[i];
        next = platform;
        if (platform === landing)
            next = recordLanding(platform, tick * dt, p.crumbleFactor);
        if (platform.coin && effects.magnetUntil <= tick && touchesItem(player, platform.coin, platform, time, p))
        {
            collectCoin(progress, tick, events);
            next = { ...next, coin: undefined };
        }
        pickup = platform.pickup;
        if (pickup && touchesItem(player, pickup, platform, time, p))
        {
            kind = pickup.kind ?? 'boost';
            if (kind === 'boost')
            {
                player = { ...player, boostLeft: p.boost[1] };
                if (!game.dash)
                    player.vy = -p.boost[0];
                events.push({ type: 'boost' });
            }
            else if (kind === 'magnet')
            {
                effects = { ...effects, magnetUntil: tick + Math.ceil(p.magnetTime / dt) };
                events.push({ type: 'magnet' });
            }
            else
            {
                stored = storeItem(inventory, kind);
                if (stored === inventory)
                {
                    progress.coins += p.rules.itemCoins;
                    events.push({ type: 'item_full', kind });
                }
                else
                {
                    inventory = stored;
                    events.push({ type: 'pickup', kind });
                }
            }
            next = { ...next, pickup: undefined };
        }
        if (next === platform)
            continue;
        if (platforms === tower.platforms)
            platforms = platforms.slice();
        platforms[i] = next;
    }
    if (effects.magnetUntil > tick)
        ({ platforms, coins: flying_coins } = launchCoins(platforms, flying_coins, player, time, p));
    flying_coins = flyCoins(flying_coins, player, progress, tick, dt, p, events);
    if (platforms !== tower.platforms)
        return ({ player, ...progress, inventory, effects, flyingCoins: flying_coins, tower: { ...tower, platforms } });
    return ({ player, ...progress, inventory, effects, flyingCoins: flying_coins, tower });
}
