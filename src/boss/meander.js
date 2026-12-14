import { nextRandom } from '../rng.js';

function roll(game)
{
    let next;

    next = nextRandom(game.rng);
    game.rng = next.state;
    return (next.value);
}

function prepare(game)
{
    let attack;
    let width;
    let count;
    let i;

    width = game.params.rules.width;
    attack = { kind: game.nextKind, start: game.tick, fast: game.boss.phase === 2 };
    if (attack.kind === 'fist')
    {
        attack.launch = game.tick + 96;
        attack.duration = attack.fast ? 104 : 140;
        attack.fromLeft = roll(game) < 0.5;
        attack.y = roll(game) < 0.5 ? 0.54 : 0.79;
        game.nextKind = attack.fast ? 'ember' : 'rock';
    }
    else if (attack.kind === 'rock')
    {
        attack.launch = game.tick + 72;
        attack.duration = attack.fast ? 144 : 198;
        attack.columns = [];
        count = roll(game) < 0.5 ? 3 : 4;
        for (i = 0; i < count; i++)
            attack.columns.push(width * (i + 0.25 + 0.5 * roll(game)) / count);
        game.nextKind = 'fist';
    }
    else
    {
        attack.launch = game.tick + 72;
        attack.duration = 320;
        attack.x = game.boss.x;
        game.nextKind = 'rock';
    }
    return (attack);
}

function sweep(attack, width, height, t)
{
    let half;
    let reach;
    let x;

    half = Math.min(height / 6, 172);
    // The fist pulls back before the far edge, preserving a refuge even in the warned band.
    reach = width - 96;
    x = reach * Math.sin(Math.PI * t) - half * 0.75;
    if (!attack.fromLeft)
        x = width - x;
    return ({ kind: 'fist', x, y: attack.y * height, rx: half * 0.75, ry: half,
        left: attack.fromLeft ? 0 : width - reach, right: attack.fromLeft ? reach : width });
}

export function threatsAt(game)
{
    let attack;
    let width;
    let height;
    let t;
    let threats;
    let x;
    let y;
    let i;
    let angle;
    let distance;

    attack = game.attack;
    if (!attack)
        return ([]);
    width = game.params.rules.width;
    height = game.viewHeight;
    t = Math.max(0, (game.tick - attack.launch) / attack.duration);
    if (attack.kind === 'fist')
        return ([sweep(attack, width, height, t)]);
    threats = [];
    if (attack.kind === 'rock')
    {
        y = (0.12 + 0.94 * t) * height;
        for (x of attack.columns)
            threats.push({ kind: 'rock', x, y, rx: 21, ry: 23 });
    }
    else
    {
        distance = t * height * 0.94;
        for (i = -3; i <= 3; i++)
        {
            angle = i * 0.21;
            x = attack.x + Math.sin(angle) * distance;
            y = game.boss.y + Math.cos(angle) * distance;
            threats.push({ kind: 'ember', angle, x, y, rx: 10, ry: 10 });
        }
    }
    return (threats);
}

export function stepMeander(game)
{
    let boss;
    let attack;

    boss = game.boss;
    attack = game.attack;
    if (attack && game.tick >= attack.launch + attack.duration)
    {
        attack = null;
        game.nextAttack = game.tick + (boss.phase === 2 ? 8 : 38);
    }
    if (!attack && game.tick >= game.nextAttack)
        attack = prepare(game);
    game.attack = attack;
    if (attack && game.tick === attack.launch)
        game.events.push({ type: 'boss_attack', kind: attack.kind });
    if (attack?.kind !== 'ember' || game.tick > attack.launch)
        boss.drift += game.params.rules.step;
    boss.x = game.params.rules.width / 2 + 145 * Math.sin(boss.drift * 0.82);
    game.threats = threatsAt(game);
}
