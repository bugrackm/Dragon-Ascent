import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkEscape, escapePath } from './boss-path.mjs';
import { createFight, MARGIN, RADIUS, resizeFight, stepFight } from '../src/boss/fight.js';
import { parseParams } from '../src/params.js';
import { windSpeed } from '../src/boss/sailwing.js';
import { advance } from '../src/sim.js';

function fight(stage, seed = 'valley', height)
{
    return (createFight(seed, parseParams('?evre=' + stage), height));
}

function ticks(game, count, input)
{
    let i;

    for (i = 0; i < count; i++)
        game = stepFight(game, input);
    return (game);
}

function steer(game, aim)
{
    let target_x;
    let target_y;
    let hazard;
    let attack;
    let player;
    let x;
    let distance;
    let best;
    let i;

    player = game.player;
    attack = game.attack;
    target_x = aim;
    target_y = game.viewHeight * 0.74;
    if (attack?.kind === 'fist')
        target_y = game.viewHeight * (attack.y < 0.7 ? 0.83 : 0.5);
    if (attack?.kind === 'rock')
    {
        for (hazard of game.threats)
        {
            if (Math.abs(target_x - hazard.x) < 46)
                target_x = hazard.x + (target_x < hazard.x ? -46 : 46);
        }
    }
    if (attack?.kind === 'ember')
    {
        best = Infinity;
        for (i = -3; i < 3; i++)
        {
            x = attack.x + Math.tan((i + 0.5) * 0.21) * (target_y - game.boss.y);
            distance = Math.abs(x - aim);
            if (x > 24 && x < 516 && distance < best)
            {
                best = distance;
                target_x = x;
            }
        }
    }
    return ({ left: player.x > target_x + 3, right: player.x < target_x - 3,
        up: player.y > target_y + 3, down: player.y < target_y - 3 });
}

// Project onto the whole band, including the entire path of a warned fist.
// Expand each forbidden interval by the chest radius before measuring free space.
function gap(game)
{
    let edge;
    let largest;
    let threat;
    let left;
    let right;
    let warning;

    edge = MARGIN;
    largest = 0;
    warning = game.attack && game.tick < game.attack.launch;
    for (threat of game.threats)
    {
        left = threat.x - threat.rx;
        right = threat.x + threat.rx;
        if (warning && threat.kind === 'fist')
        {
            left = threat.left;
            right = threat.right;
        }
        left = Math.min(game.params.rules.width - MARGIN, left - RADIUS);
        largest = Math.max(largest, left - edge);
        edge = Math.max(edge, right + RADIUS);
    }
    return (Math.max(largest, game.params.rules.width - MARGIN - edge));
}

function bot(stage, seed, height)
{
    let game;
    let aim;
    let warnings;
    let warned;
    let event;
    let phases;
    let previous;
    let types;
    let trace;

    game = fight(stage, seed, height);
    warnings = new Set();
    phases = 0;
    types = [];
    trace = [];
    while (game.state === 'running' && game.tick < 14400)
    {
        // Track the Warden intermittently while steering continuously around its attacks.
        if (game.tick % 100 === 0)
            aim = game.boss.x;
        previous = game;
        game = stepFight(game, steer(game, aim));
        checkEscape(game);
        assert.ok(gap(game) >= 3 * RADIUS, 'tick ' + game.tick);
        if (game.attack && game.attack !== previous.attack)
        {
            warned = game.tick;
            assert.ok(game.threats.length);
            trace.push(game.attack);
        }
        for (event of game.events)
        {
            types.push(event.type);
            if (event.type === 'boss_phase')
            {
                phases++;
                assert.ok(previous.boss.hp > game.boss.maxHp / 2);
                assert.ok(game.boss.hp <= game.boss.maxHp / 2);
            }
            if (event.type !== 'boss_attack')
                continue;
            assert.equal(event.kind, game.attack.kind);
            assert.equal(game.tick, game.attack.launch);
            assert.ok((game.tick - warned) * game.params.rules.step >= 0.5);
            if (event.kind === 'ember')
            {
                assert.equal(game.boss.phase, 2);
                assert.equal(game.threats.length, 7);
            }
            else if (event.kind === 'rock')
            {
                assert.equal(game.tick - warned, 72);
                assert.ok([3, 4].includes(game.threats.length));
            }
            else
                assert.equal(game.tick - warned, 96);
            warnings.add(event.kind);
        }
    }
    assert.equal(phases, 1);
    assert.deepEqual(warnings, new Set(['fist', 'rock', 'ember']));
    return ({ game, types, trace });
}

test('a seeded dodging bot wins both stages with safe, telegraphed patterns throughout', (t) =>
{
    let stage;
    let run;
    let game;
    let seconds;
    let accuracy;
    let target;

    for (stage of [3, 0])
    {
        run = bot(stage, 'valley', 960);
        game = run.game;
        assert.equal(game.state, 'victory');
        assert.equal(run.types.at(-1), 'victory');
        assert.equal(game.boss.hp, 0);
        assert.deepEqual(stepFight(game).events, []);
        assert.deepEqual(bot(stage, 'valley', 960), run);
        seconds = game.tick * game.params.rules.step;
        accuracy = game.hits / game.fired;
        target = stage === 3 ? 50 : 80;
        assert.ok(Math.abs(seconds - target) < 5);
        assert.ok(Math.abs(accuracy - 0.70) < 0.04);
        t.diagnostic('HP ' + game.boss.maxHp + ', stage ' + stage + ', ' + seconds.toFixed(2)
            + ' s, ' + (accuracy * 100).toFixed(1) + '% hits');
    }
});

test('full fights preserve gaps and lead times on taller phones and other seeded columns', () =>
{
    let seed;
    let run;

    for (seed of ['cloud', 'meander', 'stair', 'torch'])
    {
        run = bot(3, seed, 1170);
        assert.notDeepEqual(run.trace[0], ticks(fight(3), 150).attack);
    }
});

test('shots use stage damage, the atlas hurt box and a drift-free 0.22 second cadence', () =>
{
    let stage;
    let damage;
    let game;
    let hit;

    damage = [1, 1.15, 1.3, 1.5];
    for (stage = 0; stage < 4; stage++)
    {
        game = fight(stage);
        game.shots = [{ x: game.boss.x, y: game.boss.y }, { x: 1, y: game.boss.y }];
        hit = stepFight(game);
        assert.equal(hit.boss.hp, game.boss.hp - damage[stage]);
        assert.deepEqual(hit.events, [{ type: 'boss_hit', damage: damage[stage] }]);
        assert.equal(ticks(game, 263).fired, 10);
        assert.equal(ticks(game, 264).fired, 11);
    }
});

test('rage begins on exactly half HP, once', () =>
{
    let game;

    game = fight(3);
    game.boss.hp = game.boss.maxHp / 2 + 1.5;
    game.shots.push({ x: game.boss.x, y: game.boss.y });
    game = stepFight(game);
    assert.equal(game.boss.phase, 2);
    assert.equal(game.events.at(-1).type, 'boss_phase');
    assert.equal(stepFight(game).events.length, 0);
});

function impact(game)
{
    let launch;

    launch = game.tick + 1 - 62;
    game = { ...game, attack: { kind: 'rock', columns: [game.player.x], launch, duration: 94 } };
    return (stepFight(game));
}

test('damage protects for 144 ticks and the third hit emits defeat once', () =>
{
    let game;

    game = impact(fight(0));
    assert.equal(game.player.hearts, 2);
    assert.equal(game.events.at(-1).type, 'player_hit');
    assert.equal(game.player.immuneUntil, 145);
    game = impact(ticks(game, 142));
    assert.equal(game.player.hearts, 2);
    game = impact(game);
    assert.equal(game.player.hearts, 1);
    game = impact(ticks(game, 143));
    assert.equal(game.state, 'defeat');
    assert.equal(game.events.at(-1).type, 'defeat');
    assert.deepEqual(stepFight(game).events, []);
});

test('a sideways burst scales by stage, protects for 30 ticks and recharges after 144', () =>
{
    let game;
    let stage;
    let start;
    let distance;

    for (stage of [0, 1, 2, 3])
    {
        start = fight(stage);
        game = stepFight(start, { dash: true, left: true });
        assert.equal(game.events[0].type, 'player_dash');
        assert.equal(game.player.immuneUntil, 31);
        game = ticks(game, 15);
        distance = (0.7 + stage * 0.1) * 1250 * 16 / 120;
        assert.ok(Math.abs(start.player.x - game.player.x - distance) < 1e-8);
        game = impact(ticks(game, 13));
        assert.equal(game.player.hearts, 3);
        assert.equal(impact(game).player.hearts, 2);
        game = stepFight(ticks(game, 113), { dash: true });
        assert.equal(game.player.dashReady, 145);
        game = stepFight(game, { dash: true, swipe: 1 });
        assert.equal(game.events[0].direction, 1);
        assert.equal(game.player.dashReady, 289);
    }
});

test('drag is relative, capped and consumed once per frame and resize keeps the flight band', () =>
{
    let game;
    let next;
    let distance;

    game = fight(1);
    next = advance(game, 0.1, { dx: 12, dy: -16 }).game;
    assert.ok(Math.abs(next.player.x - game.player.x - 12) < 1e-8);
    assert.ok(Math.abs(next.player.y - game.player.y + 16) < 1e-8);
    next = stepFight(game, { dx: 200, dy: -200 });
    distance = Math.hypot(next.player.x - game.player.x, next.player.y - game.player.y);
    assert.ok(Math.abs(distance - 440 / 120) < 1e-8);
    next = resizeFight(ticks(next, 180, { up: true }), 1300);
    assert.equal(next.player.y, 520);
    assert.equal(next.boss.y, 286);
    assert.equal(next.threats[0].y, 156);
});

test('resize shields the next 60 ticks without shortening hit immunity', () =>
{
    let game;
    let next;

    game = ticks(fight(0), 230);
    assert.equal(game.attack.kind, 'rock');
    next = resizeFight(game, 1170);
    assert.equal(impact(next).player.hearts, 3);
    next = impact(ticks(next, 59));
    assert.equal(next.player.hearts, 3);
    next = impact(next);
    assert.equal(next.player.hearts, 2);
    assert.equal(resizeFight(next, 960).player.immuneUntil, next.player.immuneUntil);
});

function wallBot(side, height, seed)
{
    let game;
    let wall;
    let attack;
    let path;
    let input;
    let y;
    let held;
    let push;

    game = createFight(seed, parseParams('?evre=3'), height, 'sailwing');
    wall = side < 0 ? MARGIN : game.params.rules.width - MARGIN;
    held = new Set();
    while (game.state === 'running' && game.tick < 100000)
    {
        attack = game.attack;
        input = { left: side < 0, right: side > 0 };
        if (attack?.kind === 'chain' && game.tick - attack.start < 160)
        {
            // Fire from the centre between gusts and dodge the warned chain.
            y = height * (attack.y > 0.68 ? 0.57 : 0.74);
            input = { left: game.player.x > 273, right: game.player.x < 267,
                up: game.player.y > y + 3, down: game.player.y < y - 3 };
        }
        if (attack?.kind === 'spiral')
        {
            if (game.tick === attack.start)
            {
                assert.equal(game.player.x, wall);
                path = escapePath(game, true);
                assert.ok(path, seed + ' wall ' + wall + ' tick ' + game.tick);
            }
            input = { dx: side * 2, dy: path[game.tick - attack.start]?.dy ?? 0 };
        }
        game = stepFight(game, input);
        push = windSpeed(game) * side;
        if (push > 0)
        {
            assert.equal(game.player.x, wall);
            held.add(game.attack.kind);
        }
        assert.equal(game.player.hearts, 3, seed + ' wall ' + wall + ' tick ' + game.tick);
    }
    assert.equal(game.state, 'victory');
    assert.deepEqual(held, new Set(['wind', 'spiral']));
}

test('Sailwing wall hold survives wind in both phases without a hit', () =>
{
    let side;

    for (side of [-1, 1])
    {
        wallBot(side, 960, 'valley');
        wallBot(side, 1170, 'cloud');
        wallBot(side, 1600, 'wind-7');
    }
});

test('a wide rock gap still needs enough warning to reach it', () =>
{
    let game;

    game = fight(0);
    game.attack = { kind: 'rock', start: 0, launch: 1, duration: 3, columns: [game.player.x] };
    assert.equal(escapePath(game), null);
    game.attack.launch = 72;
    checkEscape(game);
});
