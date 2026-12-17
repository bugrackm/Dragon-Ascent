import { overlapsX } from './physics.js';
import { isLandable, recordLanding } from './world/platforms.js';

export function createDeathHistory(y, tick = 0)
{
    return ({ enemy: null, platform: null, support: null, peaks: [{ tick, y }] });
}

function recent(entry, tick, seconds, dt)
{
    return (entry && tick >= entry.tick && (tick - entry.tick) * dt <= seconds);
}

export function classifyDeath(history, tick, y, floor_gap, dt)
{
    let peak;

    if (recent(history.enemy, tick, 2.5, dt))
        return (history.enemy.kind);
    if (recent(history.platform, tick, 2.5, dt))
        return (history.platform.kind);
    for (peak of history.peaks)
    {
        if (recent(peak, tick, 5, dt) && y - peak.y >= 4 * floor_gap)
            return ('fall');
    }
    return ('ember');
}

function recentPeaks(peaks, tick, y, dt)
{
    let first;
    let end;

    first = 0;
    end = peaks.length;
    while (first < end && !recent(peaks[first], tick, 5, dt))
        first++;
    // A higher (or equal) position reached later outlasts every lower candidate.
    while (end > first && peaks[end - 1].y >= y)
        end--;
    return ([...peaks.slice(first, end), { tick, y }]);
}

export function trackDeathHistory(game, player, landing, landing_x, events, tick, dt)
{
    let enemy;
    let platform;
    let support;
    let end_time;
    let x;
    let event;

    ({ enemy, platform, support } = game.deathHistory);
    end_time = tick * dt;
    for (event of events)
    {
        if (event.type === 'enemy_bump')
            enemy = { kind: event.kind, tick };
    }
    x = player.x;
    // Each landing auto-bounces. Keep that platform as support while it stays under the dragon.
    if (landing)
    {
        if (platform && (platform.index !== landing.index || platform.backbone !== landing.backbone))
            platform = null;
        support = null;
        if (landing.type === 'crumbling' || landing.type === 'vanishing')
            support = recordLanding(landing, end_time, game.params.crumbleFactor);
        x = landing_x;
    }
    if (support && (player.y > support.y || !overlapsX(x, game.params.rules.playerWidth / 2,
        support.x, support.width, game.params)))
        support = null;
    if (support && isLandable(support, (tick - 1) * dt) && !isLandable(support, end_time))
    {
        platform = {
            kind: support.type === 'crumbling' ? 'crumble' : 'vanish',
            tick, index: support.index, backbone: support.backbone,
        };
        support = null;
    }
    return ({ enemy, platform, support, peaks: recentPeaks(game.deathHistory.peaks, tick, player.y, dt) });
}
