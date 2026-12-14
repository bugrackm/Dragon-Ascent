import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkEscape } from './boss-path.mjs';
import { createFight, MARGIN, RADIUS, SPEED, stepFight } from '../src/boss/fight.js';
import { patternThreats } from '../src/boss/patterns.js';
import { windSpeed } from '../src/boss/sailwing.js';
import { parseParams } from '../src/params.js';
import { drawWarden } from '../src/render/boss/index.js';

function fight(id, stage, seed, height)
{
    return (createFight(seed, parseParams('?evre=' + stage), height, id));
}

function subtract(gaps, hazard, margin)
{
    let left;
    let right;
    let next;
    let start;
    let end;

    left = hazard.x - hazard.rx - margin;
    right = hazard.x + hazard.rx + margin;
    next = [];
    for ([start, end] of gaps)
    {
        if (start < left)
            next.push([start, Math.min(end, left)]);
        if (end > right)
            next.push([Math.max(start, right), end]);
    }
    return (next);
}

// Expand only by travel guaranteed against the wind, merging adjacent intervals.
function reachable(game, gaps)
{
    let travel;
    let next;
    let start;
    let end;
    let last;

    travel = (SPEED - Math.abs(windSpeed(game))) * game.params.rules.step;
    next = [];
    for ([start, end] of gaps)
    {
        start = Math.max(MARGIN, start - travel);
        end = Math.min(game.params.rules.width - MARGIN, end + travel);
        last = next.at(-1);
        if (last && last[1] >= start)
            last[1] = end;
        else
            next.push([start, end]);
    }
    return (next);
}

function wideEnough(game, gaps)
{
    let start;
    let end;
    let largest;

    largest = 0;
    for ([start, end] of gaps)
        largest = Math.max(largest, end - start);
    assert.ok(largest >= 3 * RADIUS, game.id + ' tick ' + game.tick + ' gap ' + largest);
}

// Check the whole band's projection and separately propagate continuous paths
// at a fixed altitude. A bouncing gear can pass overhead on its return trip.
function checkFlightBand(game, gaps)
{
    let hazard;
    let projection;
    let y;

    y = game.viewHeight * 0.74;
    projection = [[MARGIN, game.params.rules.width - MARGIN]];
    gaps = reachable(game, gaps);
    for (hazard of game.threats)
    {
        projection = subtract(projection, hazard, RADIUS);
        if (game.tick < game.attack.launch || Math.abs(hazard.y - y) > hazard.ry + RADIUS)
            continue;
        gaps = subtract(gaps, hazard, RADIUS);
    }
    wideEnough(game, projection);
    wideEnough(game, gaps);
    return (gaps);
}

function dodge(game, aim)
{
    let attack;
    let hazard;
    let player;
    let y;
    let x;
    let gaps;
    let ahead;
    let start;
    let end;
    let nearest;
    let best;
    let cost;

    player = game.player;
    attack = game.attack;
    x = aim;
    y = game.viewHeight * 0.74;
    if (attack?.kind === 'chain')
    {
        if (attack.y > 0.68)
            y = game.viewHeight * 0.57;
    }
    else if (attack && (game.tick >= attack.launch || attack.kind === 'lightning'))
    {
        gaps = [[MARGIN, game.params.rules.width - MARGIN]];
        for (ahead = 0; ahead <= 48; ahead += 4)
        {
            if (game.tick + ahead >= attack.launch + attack.duration)
                break;
            for (hazard of patternThreats({ ...game, tick: game.tick + ahead }))
            {
                if (Math.abs(y - hazard.y) <= hazard.ry + 14)
                    gaps = subtract(gaps, hazard, 18);
            }
        }
        best = Infinity;
        for ([start, end] of gaps)
        {
            nearest = Math.max(start, Math.min(aim, end));
            cost = Math.abs(nearest - aim);
            if (player.x < start || player.x > end)
                cost += 2 * Math.abs(nearest - player.x);
            if (cost < best)
            {
                x = nearest;
                best = cost;
            }
        }
    }
    return ({ left: player.x > x + 3, right: player.x < x - 3,
        up: player.y > y + 3, down: player.y < y - 3 });
}

function bot(id, stage, seed, height)
{
    let game;
    let aim;
    let gaps;
    let warnings;
    let event;
    let attack;

    game = fight(id, stage, seed, height);
    gaps = [[MARGIN, game.params.rules.width - MARGIN]];
    warnings = {};
    while (game.state === 'running' && game.tick < 17000)
    {
        if (game.tick % 150 === 0)
            aim = game.boss.x;
        game = stepFight(game, dodge(game, aim));
        checkEscape(game);
        gaps = checkFlightBand(game, gaps);
        for (event of game.events)
        {
            if (event.type !== 'boss_attack')
                continue;
            attack = game.attack;
            assert.equal(game.tick, attack.launch);
            assert.ok((attack.launch - attack.start) * game.params.rules.step >= 0.5);
            warnings[event.kind] = attack.launch - attack.start;
            if (event.kind === 'bolt' || event.kind === 'spiral')
                assert.equal(game.boss.phase, 2);
            if (event.kind === 'lightning')
            {
                assert.equal(attack.duration, 30);
                assert.ok([2, 3].includes(new Set(attack.columns).size));
            }
        }
    }
    if (id === 'sailwing')
        assert.deepEqual(warnings, { wind: 72, chain: 84, spiral: 72 });
    else
        assert.deepEqual(warnings, { lightning: 96, gear: 78, bolt: 60 });
    return (game);
}

test('both phases leave reachable gaps and a dodging player wins within budget', (t) =>
{
    let id;
    let stage;
    let target;
    let game;
    let seconds;

    for ([id, stage, target] of [['sailwing', 3, 65], ['sailwing', 0, 100],
        ['thunderanvil', 3, 70], ['thunderanvil', 0, 110]])
    {
        game = bot(id, stage, 'valley', 960);
        seconds = game.tick * game.params.rules.step;
        t.diagnostic(id + ' HP ' + game.boss.maxHp + ' stage ' + stage + ' ' + seconds.toFixed(2)
            + ' s ' + (100 * game.hits / game.fired).toFixed(1) + '% hits ' + game.player.hearts + ' hearts');
        assert.equal(game.state, 'victory');
        assert.ok(Math.abs(seconds - target) <= target * 0.25);
        assert.deepEqual(bot(id, stage, 'valley', 960), game);
        game = bot(id, stage, 'cloud', 1170);
        assert.equal(game.state, 'victory');
        assert.ok(Math.abs(game.tick / 120 - target) <= target * 0.25);
        game = bot(id, stage, 'wind-7', 1600);
        assert.equal(game.state, 'victory');
        assert.ok(Math.abs(game.tick / 120 - target) <= target * 0.25);
    }
});

function warning(id, kind, phase = 1)
{
    let game;

    game = fight(id, 3, 'gust', 960);
    game.boss.phase = phase;
    while (game.attack?.kind !== kind && game.tick < 1500)
        game = stepFight(game);
    assert.equal(game.attack?.kind, kind);
    return (game);
}

test('wind fades in harmlessly, remains resistible for two seconds and also accompanies shards', () =>
{
    let game;
    let still;
    let facing;
    let next;
    let i;

    game = warning('sailwing', 'wind');
    still = game.player.x;
    while (game.tick < game.attack.launch - 1)
        game = stepFight(game);
    assert.equal(game.player.x, still);
    facing = game.attack.direction;
    next = stepFight(game, { left: facing > 0, right: facing < 0 });
    assert.ok((next.player.x - still) * facing < 0);
    for (i = 0; i < 240; i++)
    {
        game = stepFight(game);
        assert.equal(windSpeed(game), facing * 128);
    }
    assert.equal(windSpeed(stepFight(game)), 0);
    game = warning('sailwing', 'spiral', 2);
    while (game.tick < game.attack.launch + 10)
        game = stepFight(game);
    assert.ok(windSpeed(game));
    assert.equal(game.threats.length, 2);
    assert.ok(Math.abs(game.threats[0].x + game.threats[1].x - 2 * game.boss.x) < 1e-8);
    assert.ok(Math.abs(game.threats[0].y + game.threats[1].y - 2 * game.boss.y) < 1e-8);
});

test('every gear reverses at a wall, clears the bottom and expires', () =>
{
    let game;
    let previous;
    let bounced;
    let i;
    let gear;

    game = warning('thunderanvil', 'gear');
    assert.ok([2, 3].includes(game.threats.length));
    bounced = new Set();
    while (game.tick < game.attack.launch + game.attack.duration - 1)
    {
        previous = game;
        game = stepFight(game);
        for (i = 0; i < game.threats.length; i++)
        {
            gear = game.threats[i];
            assert.ok(gear.x >= gear.rx && gear.x <= 540 - gear.rx);
            if ((gear.x - previous.threats[i].x) * gear.speed < 0)
                bounced.add(i);
        }
    }
    assert.equal(bounced.size, game.threats.length);
    assert.ok(game.threats[0].y - game.threats[0].ry > game.viewHeight);
    assert.deepEqual(stepFight(game).threats, []);
});

test('spring bolts track through the warning and lock to the position after launch-tick movement', () =>
{
    let game;
    let shot;
    let target;
    let initial;
    let origin;
    let i;

    game = warning('thunderanvil', 'bolt', 2);
    initial = game.threats[1].angle;
    origin = game.attack.x;
    while (game.tick < game.attack.launch)
        game = stepFight(game, { left: true, up: true });
    target = game.player;
    assert.equal(game.threats.length, 3);
    for (i = 0; i < 30; i++)
        game = stepFight(game, { right: true, down: true });
    shot = game.threats[1];
    assert.notEqual(shot.angle, initial);
    assert.equal(shot.angle, Math.atan2(target.x - origin, target.y - game.boss.y));
    assert.ok(Math.abs((shot.x - origin) * (target.y - game.boss.y)
        - (shot.y - game.boss.y) * (target.x - origin)) < 1e-7);
});

test('the painted Warden holds the launch point through the last emission', () =>
{
    let game;
    let kind;
    let id;
    let phase;
    let last;
    let origin;
    let center;
    let ctx;
    let threat;
    let emitted;

    ctx = {
        drawImage(image, sx, sy, sw, sh, x, y, width)
        {
            center = x + width / 2;
        },
    };
    for ([id, kind, phase] of [['thunderanvil', 'gear', 1], ['thunderanvil', 'bolt', 2], ['sailwing', 'spiral', 2]])
    {
        game = warning(id, kind, phase);
        origin = game.boss.x;
        last = game.attack.launch + (game.attack.emitTicks ?? 0);
        emitted = 0;
        while (game.tick <= last)
        {
            drawWarden(ctx, game, {}, {}, true);
            assert.ok(Math.abs(center - origin) < 1e-8, kind + ' center ' + center + ' origin ' + origin);
            if (game.tick >= game.attack.launch)
            {
                for (threat of game.threats)
                {
                    if (threat.y === game.boss.y)
                    {
                        assert.ok(Math.abs(threat.x - center) < 1e-8);
                        emitted++;
                    }
                }
            }
            if (kind === 'gear' && game.tick === game.attack.launch - 2)
            {
                game.boss.hp = game.boss.maxHp / 2 + 1;
                game.shots.push({ x: origin, y: game.boss.y });
            }
            game = stepFight(game);
        }
        if (kind === 'gear')
            assert.equal(emitted, game.attack.speeds.length);
        else
            assert.equal(emitted, kind === 'spiral' ? 20 : 3);
        assert.notEqual(game.boss.x, origin);
    }
});
