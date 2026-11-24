import { relativeX, wrapX } from '../physics.js';
import { platformX } from './platforms.js';

const COIN_STREAK_TIME = 1.5;

export function coinProgress(game, tick, dt)
{
    let streak;

    streak = game.coinStreak;
    if ((tick - game.lastCoinTick) * dt > COIN_STREAK_TIME)
        streak = 0;
    return ({ coins: game.coins, coinStreak: streak, lastCoinTick: game.lastCoinTick });
}

export function collectCoin(progress, tick, events)
{
    progress.coins++;
    progress.lastCoinTick = tick;
    progress.coinStreak = Math.min(8, progress.coinStreak + 1);
    events.push({ type: 'coin', streak: progress.coinStreak });
}

function magnetCoin(player, platform, time, p)
{
    let coin;
    let x;
    let dy;

    coin = platform.coin;
    x = platformX(platform, time) + coin.offset;
    dy = coin.y - (player.y - p.rules.playerHeight / 2);
    if (Math.hypot(relativeX(x, player.x, p), dy) > p.rules.magnetRadius)
        return (null);
    if (!p.walls)
        x = wrapX(x, p.rules.width);
    return ({ x, y: coin.y, size: coin.size });
}

export function launchCoins(platforms, coins, player, time, p)
{
    let next_platforms;
    let next_coins;
    let platform;
    let coin;
    let i;

    next_platforms = platforms;
    next_coins = coins;
    for (i = 0; i < platforms.length; i++)
    {
        platform = platforms[i];
        if (!platform.coin)
            continue;
        coin = magnetCoin(player, platform, time, p);
        if (!coin)
            continue;
        if (next_platforms === platforms)
        {
            next_platforms = platforms.slice();
            next_coins = coins.slice();
        }
        next_platforms[i] = { ...platform, coin: undefined };
        next_coins.push(coin);
    }
    return ({ platforms: next_platforms, coins: next_coins });
}

export function flyCoins(coins, player, progress, tick, dt, p, events)
{
    let flying;
    let target_y;
    let travel;
    let coin;
    let dx;
    let dy;
    let distance;
    let reach;
    let x;

    if (!coins.length)
        return (coins);
    flying = [];
    target_y = player.y - p.rules.playerHeight / 2;
    travel = p.rules.magnetSpeed * dt;
    for (coin of coins)
    {
        dx = relativeX(player.x, coin.x, p);
        dy = target_y - coin.y;
        distance = Math.hypot(dx, dy);
        reach = (p.rules.playerWidth + coin.size) / 2;
        if (distance <= reach + travel)
            collectCoin(progress, tick, events);
        else
        {
            x = coin.x + dx * travel / distance;
            if (!p.walls)
                x = wrapX(x, p.rules.width);
            flying.push({ ...coin, x, y: coin.y + dy * travel / distance });
        }
    }
    return (flying);
}
