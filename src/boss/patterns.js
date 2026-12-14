import { nextRandom } from '../rng.js';
import { sailAttack, sailThreats } from './sailwing.js';
import { smithAttack, smithThreats } from './thunderanvil.js';

export function patternThreats(game)
{
    if (!game.attack)
        return ([]);
    if (game.id === 'sailwing')
        return (sailThreats(game));
    return (smithThreats(game));
}

function prepare(game)
{
    let attack;
    let random;

    random = nextRandom(game.rng);
    game.rng = random.state;
    attack = { kind: game.nextKind, start: game.tick, fast: game.boss.phase === 2 };
    if (game.id === 'sailwing')
        sailAttack(game, attack, random.value);
    else
        smithAttack(game, attack, random.value);
    return (attack);
}

export function holdingThrow(game)
{
    let attack;

    attack = game.attack;
    return (attack?.x != null && game.tick <= attack.launch + (attack.emitTicks ?? 0));
}

export function stepPatterns(game)
{
    let range;
    let boss;
    let attack;

    boss = game.boss;
    attack = game.attack;
    if (attack && game.tick >= attack.launch + attack.duration)
    {
        attack = null;
        game.nextAttack = game.tick + (boss.phase === 2 ? 16 : 32);
    }
    if (!attack && game.tick >= game.nextAttack)
        attack = prepare(game);
    if (attack && game.tick === attack.launch)
    {
        if (attack.kind === 'bolt')
            attack = { ...attack, targetX: game.player.x, targetY: game.player.y / game.viewHeight };
        game.events.push({ type: 'boss_attack', kind: attack.kind });
    }
    game.attack = attack;
    if (holdingThrow(game))
        boss.x = attack.x;
    else
    {
        boss.drift += game.params.rules.step;
        range = game.id === 'sailwing' ? 116 : 135;
        boss.x = game.params.rules.width / 2 + range * Math.sin(boss.drift * 1.34);
    }
    game.threats = patternThreats(game);
}
