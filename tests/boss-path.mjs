import assert from 'node:assert/strict';
import { MARGIN, RADIUS, SPEED, stepFight } from '../src/boss/fight.js';
import { threatsAt } from '../src/boss/meander.js';
import { patternThreats } from '../src/boss/patterns.js';
import { windSpeed } from '../src/boss/sailwing.js';

const CELL = 2.5;
const MOVES = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];

function safe(x, y, threats)
{
    let hazard;
    let dx;
    let dy;

    for (hazard of threats)
    {
        dx = (x - hazard.x) / (hazard.rx + RADIUS);
        dy = (y - hazard.y) / (hazard.ry + RADIUS);
        if (dx * dx + dy * dy <= 1)
            return (false);
    }
    return (true);
}

function forecast(game)
{
    let frames;
    let end;
    let threats;
    let travel;

    frames = [];
    end = game.attack.launch + game.attack.duration;
    game = { ...game };
    for (game.tick++; game.tick < end; game.tick++)
    {
        threats = [];
        if (game.tick >= game.attack.launch)
            threats = game.id === 'meander' ? threatsAt(game) : patternThreats(game);
        travel = (SPEED - Math.abs(windSpeed(game))) * game.params.rules.step;
        frames.push({ threats, travel, blocked: new Set() });
    }
    return (frames);
}

// Anchor the grid at the warning position. Only revisit a cell at a different tick.
export function escapePath(game, wall = false)
{
    let frames;
    let path;
    let width;
    let height;

    function visit(index, column, row)
    {
        let frame;
        let key;
        let dx;
        let dy;
        let x;
        let y;

        if (index === frames.length)
            return (true);
        frame = frames[index];
        key = column + ',' + row;
        if (frame.blocked.has(key))
            return (false);
        for ([dx, dy] of MOVES)
        {
            if (wall && dx)
                continue;
            if (CELL * Math.hypot(dx, dy) > frame.travel)
                continue;
            x = game.player.x + (column + dx) * CELL;
            y = game.player.y + (row + dy) * CELL;
            if (x < MARGIN || x > width - MARGIN || y < height * 0.4 || y > height - 100)
                continue;
            if (!safe(x, y, frame.threats))
                continue;
            if (visit(index + 1, column + dx, row + dy))
            {
                path[index] = { dx: dx * CELL, dy: dy * CELL };
                return (true);
            }
        }
        frame.blocked.add(key);
        return (false);
    }

    frames = forecast(game);
    path = [];
    width = game.params.rules.width;
    height = game.viewHeight;
    if (visit(0, 0, 0))
        return (path);
    return (null);
}

export function checkEscape(game)
{
    let attack;
    let path;
    let move;

    attack = game.attack;
    if (attack?.start !== game.tick || !['rock', 'ember', 'gear', 'spiral'].includes(attack.kind))
        return;
    path = escapePath(game);
    assert.ok(path, game.seed + ' ' + attack.kind + ' tick ' + game.tick);
    // Suppress auto-fire so victory cannot cut the last volley short.
    game = { ...game, shots: [], player: { ...game.player, immuneUntil: 0, dx: 0, dy: 0 } };
    for (move of path)
    {
        move.dx -= windSpeed({ ...game, tick: game.tick + 1 }) * game.params.rules.step;
        game = stepFight(game, move);
        game.shots = [];
        assert.equal(game.player.immuneUntil, 0, attack.kind + ' hit at ' + game.tick);
    }
    assert.equal(game.tick, attack.launch + attack.duration - 1);
}
