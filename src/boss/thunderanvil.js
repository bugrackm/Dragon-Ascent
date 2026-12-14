const LANES = 6;

export function smithAttack(game, attack, random)
{
    let count;
    let lane;
    let i;
    let width;

    width = game.params.rules.width;
    if (attack.kind === 'lightning')
    {
        attack.launch = game.tick + 96;
        attack.duration = 30;
        attack.columns = [];
        lane = Math.min(LANES - 1, Math.floor(game.player.x * LANES / width));
        count = random < 0.5 ? 2 : 3;
        for (i = 0; i < count; i++)
            attack.columns.push(((lane + 2 * i) % LANES + 0.5) * width / LANES);
        game.nextKind = 'gear';
        if (attack.fast && game.lastVolley === 'gear')
            game.nextKind = 'bolt';
        return;
    }
    attack.x = game.boss.x;
    game.lastVolley = attack.kind;
    game.nextKind = 'lightning';
    if (attack.kind === 'gear')
    {
        attack.launch = game.tick + 78;
        attack.duration = 300;
        attack.speeds = [-325, 325];
        if (random >= 0.5)
            attack.speeds.push(random < 0.75 ? 485 : -485);
    }
    else
    {
        attack.launch = game.tick + 60;
        attack.duration = 216;
    }
}

function gearX(origin, speed, elapsed, width)
{
    let span;
    let travel;

    span = width - 44;
    travel = Math.abs(origin - 22 + speed * elapsed) % (2 * span);
    return (22 + span - Math.abs(span - travel));
}

function bolts(game, age)
{
    let attack;
    let height;
    let dx;
    let dy;
    let base;
    let angle;
    let spread;
    let threats;
    let distance;
    let x;
    let y;

    attack = game.attack;
    height = game.viewHeight;
    base = game.params.rules.minViewHeight;
    dx = (attack.targetX ?? game.player.x) - attack.x;
    dy = (attack.targetY ?? game.player.y / height) - game.boss.y / height;
    threats = [];
    // Work in the original arena proportions so a resize preserves the shot line.
    distance = age * 5.5;
    for (spread of [-0.16, 0, 0.16])
    {
        angle = Math.atan2(dx, dy * base) + spread;
        x = attack.x + Math.sin(angle) * distance;
        y = game.boss.y + Math.cos(angle) * distance * height / base;
        threats.push({ kind: 'bolt', x, y, angle: Math.atan2(Math.sin(angle), Math.cos(angle) * height / base),
            rx: 11, ry: 11 });
    }
    return (threats);
}

export function smithThreats(game)
{
    let attack;
    let age;
    let height;
    let threats;
    let x;
    let y;
    let speed;

    attack = game.attack;
    height = game.viewHeight;
    age = Math.max(0, game.tick - attack.launch);
    if (attack.kind === 'bolt')
        return (bolts(game, age));
    threats = [];
    if (attack.kind === 'lightning')
    {
        for (x of attack.columns)
            threats.push({ kind: 'lightning', x, y: height / 2, rx: 27, ry: height / 2, rect: true });
    }
    else
    {
        y = game.boss.y + height * 0.82 * age / attack.duration;
        for (speed of attack.speeds)
        {
            x = gearX(attack.x, speed, age * game.params.rules.step, game.params.rules.width);
            threats.push({ kind: 'gear', x, y, rx: 22, ry: 22, speed });
        }
    }
    return (threats);
}
