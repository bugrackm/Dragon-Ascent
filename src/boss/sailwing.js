const WIND_TICKS = 240;
const PAIR_PERIOD = 26;
const PAIRS = 10;

export function sailAttack(game, attack, random)
{
    attack.direction = random < 0.5 ? 1 : -1;
    if (attack.kind === 'chain')
    {
        attack.launch = game.tick + 84;
        attack.duration = 156;
        attack.y = game.player.y / game.viewHeight;
        game.nextKind = 'wind';
        return;
    }
    attack.launch = game.tick + 72;
    attack.duration = WIND_TICKS;
    if (attack.fast)
    {
        attack.kind = 'spiral';
        attack.x = game.boss.x;
        attack.emitTicks = (PAIRS - 1) * PAIR_PERIOD;
        attack.duration = attack.emitTicks + 390;
    }
    game.nextKind = 'chain';
}

export function windSpeed(game)
{
    let attack;
    let age;

    attack = game.attack;
    if (attack?.kind !== 'wind' && attack?.kind !== 'spiral')
        return (0);
    age = game.tick - attack.launch;
    if (age < 0 || age >= WIND_TICKS)
        return (0);
    return (attack.direction * 128);
}

function chain(game, age)
{
    let attack;
    let width;
    let reach;
    let x;

    attack = game.attack;
    width = game.params.rules.width;
    reach = width - 96;
    if (age >= 0)
        reach *= Math.sin(Math.PI * age / attack.duration);
    x = reach / 2;
    if (attack.direction < 0)
        x = width - x;
    return ({ kind: 'chain', x, y: attack.y * game.viewHeight, rx: reach / 2, ry: 17, rect: true });
}

function shards(game, age)
{
    let attack;
    let threats;
    let pair;
    let angle;
    let distance;
    let arm;
    let x;
    let y;

    attack = game.attack;
    threats = [];
    for (pair = 0; pair < PAIRS && age >= 0; pair++)
    {
        angle = attack.direction * (pair * Math.PI / 6 - 0.9);
        distance = age * game.viewHeight / 400;
        for (arm of [-1, 1])
        {
            x = attack.x + arm * Math.sin(angle) * distance;
            y = game.boss.y + arm * Math.cos(angle) * distance;
            if (x < -16 || x > game.params.rules.width + 16 || y < -16 || y > game.viewHeight + 16)
                continue;
            threats.push({ kind: 'shard', x, y, angle, rx: 10, ry: 12 });
        }
        age -= PAIR_PERIOD;
    }
    return (threats);
}

export function sailThreats(game)
{
    let age;

    age = game.tick - game.attack.launch;
    if (game.attack.kind === 'chain')
        return ([chain(game, age)]);
    if (game.attack.kind === 'spiral')
        return (shards(game, age));
    return ([]);
}
