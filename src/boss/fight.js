import { WARDEN_FRAMES } from '../boss-frames.js';
import { bossFlapRate } from '../dragon.js';
import { clamp } from '../params.js';
import { hashString } from '../rng.js';
import { stepMeander, threatsAt } from './meander.js';
import { patternThreats, stepPatterns } from './patterns.js';
import { windSpeed } from './sailwing.js';
import { wardenById } from './wardens.js';

const DAMAGE = [1, 1.15, 1.3, 1.5];
export const SPEED = 440;
export const DASH_COOLDOWN = 144;
export const MARGIN = 24;
export const RADIUS = 9;

export function createFight(seed, params, height = params.rules.minViewHeight, id = 'meander')
{
    let x;
    let box;
    let scale;
    let warden;

    warden = wardenById(id);
    if (!warden?.enabled)
        throw new RangeError('Unavailable Warden');
    x = params.rules.width / 2;
    box = WARDEN_FRAMES[id + '_idle'].hurt_box;
    scale = 0.70;
    return ({
        mode: 'boss', id, zone: warden.zone, params, seed, rng: hashString(seed + ':' + id),
        state: 'running', tick: 0, viewHeight: height, accumulator: 0, danger: 1,
        boss: { x, y: height * 0.22, drift: 0, phase: 1, hp: warden.hp, maxHp: warden.hp,
            scale, rx: box.w * scale / 2, ry: box.h * scale / 2, hitTick: -100, phaseTick: -100, impacts: [] },
        player: { x, y: height * 0.74, facing: 1, rising: false, hearts: 3, hitTick: -100,
            flap_phase: 0, flap_rate: 1,
            immuneUntil: 0, dashUntil: 0, dashReady: 0, dx: 0, dy: 0, vx: 0 },
        shots: [], fired: 0, hits: 0, attack: null, nextAttack: 150, nextKind: warden.first,
        threats: [], events: [],
    });
}

export function resizeFight(game, height)
{
    let ratio;
    let player;
    let next;
    let shot;

    ratio = height / game.viewHeight;
    player = { ...game.player, y: game.player.y * ratio, dx: 0, dy: 0, vx: 0, flap_rate: 1 };
    player.y = Math.min(player.y, height - 100);
    // The next collision check is at tick + 1 and immuneUntil is exclusive.
    player.immuneUntil = Math.max(player.immuneUntil, game.tick + 1 + 60);
    next = { ...game, viewHeight: height, player, boss: { ...game.boss, y: height * 0.22 }, shots: [] };
    for (shot of game.shots)
        next.shots.push({ ...shot, y: shot.y * ratio });
    next.threats = game.id === 'meander' ? threatsAt(next) : patternThreats(next);
    return (next);
}

export function dashCooldown(params)
{
    return (Math.ceil(DASH_COOLDOWN / params.dashRechargeFactor));
}

function startDash(game, direction)
{
    let player;

    player = game.player;
    player.facing = direction || player.facing;
    player.dashUntil = game.tick + 16;
    player.dashReady = game.tick + dashCooldown(game.params);
    player.immuneUntil = Math.max(player.immuneUntil, game.tick + 30);
    player.dx = 0;
    player.dy = 0;
    game.events.push({ type: 'player_dash', direction: player.facing });
}

function move(game, input)
{
    let player;
    let dx;
    let dy;
    let speed;
    let distance;
    let old_x;
    let old_y;
    let stick;

    player = game.player;
    speed = SPEED * game.params.rules.step;
    dx = Number(!!input.right) - Number(!!input.left);
    dy = Number(!!input.down) - Number(!!input.up);
    stick = input.stick ?? { x: 0, y: 0 };
    if (input.dash && game.tick >= player.dashReady)
        startDash(game, input.swipe || dx || Math.sign(stick.x));
    if (game.tick < player.dashUntil)
    {
        dx = player.facing * game.params.dashSpeed * game.params.rules.step;
        dy = 0;
    }
    else if (dx || dy)
    {
        player.dx = 0;
        player.dy = 0;
        distance = Math.hypot(dx, dy);
        dx *= speed / distance;
        dy *= speed / distance;
    }
    else if (stick.x || stick.y)
    {
        player.dx = 0;
        player.dy = 0;
        dx = stick.x * speed;
        dy = stick.y * speed;
    }
    else
    {
        player.dx += input.dx ?? 0;
        player.dy += input.dy ?? 0;
        distance = Math.max(speed, Math.hypot(player.dx, player.dy));
        dx = player.dx * speed / distance;
        dy = player.dy * speed / distance;
        player.dx -= dx;
        player.dy -= dy;
    }
    if (Math.abs(dx) > 0.01)
        player.facing = Math.sign(dx);
    dx += windSpeed(game) * game.params.rules.step;
    old_x = player.x;
    old_y = player.y;
    player.x = clamp(player.x + dx, MARGIN, game.params.rules.width - MARGIN);
    player.y = clamp(player.y + dy, game.viewHeight * 0.4, game.viewHeight - 100);
    player.vx = (player.x - old_x) / game.params.rules.step;
    player.flap_rate = bossFlapRate(player.vx, SPEED);
    player.flap_phase += player.flap_rate * game.params.rules.step;
    player.rising = player.y < old_y;
}

function damageBoss(game, x, y)
{
    let boss;
    let damage;

    boss = game.boss;
    damage = DAMAGE[game.params.dragonStage];
    game.hits++;
    boss.hp = Math.max(0, Math.round((boss.hp - damage) * 100) / 100);
    boss.hitTick = game.tick;
    // Keep contact points across paints without changing the boss_hit event payload.
    boss.impacts = boss.impacts.slice(-3);
    boss.impacts.push({ x, y: y / game.viewHeight, tick: game.tick });
    game.events.push({ type: 'boss_hit', damage });
    if (boss.phase === 1 && boss.hp <= boss.maxHp / 2)
    {
        boss.phase = 2;
        boss.phaseTick = game.tick;
        game.events.push({ type: 'boss_phase' });
    }
    if (boss.hp === 0)
    {
        game.state = 'victory';
        game.events.push({ type: 'victory' });
    }
}

function fire(game, shots)
{
    let boss;
    let shot;
    let y;
    let travel;

    boss = game.boss;
    travel = 1020 * game.params.rules.step;
    // Keep shot travel time consistent with the new patterns on tall screens.
    if (game.id !== 'meander')
        travel *= game.viewHeight / game.params.rules.minViewHeight;
    // Schedule against total elapsed time so 26.4 ticks per shot never rounds cumulatively.
    if (game.tick * game.params.rules.step >= game.fired * 0.22)
    {
        game.shots.push({ x: game.player.x, y: game.player.y - 12, born: game.tick });
        game.fired++;
    }
    for (shot of shots)
    {
        y = shot.y - travel;
        if (Math.abs(shot.x - boss.x) <= boss.rx + 7 && Math.abs(y - boss.y) <= boss.ry + 7)
            damageBoss(game, shot.x, y);
        else if (y > -20)
            game.shots.push({ x: shot.x, y, born: shot.born });
        if (game.state === 'victory')
            break;
    }
}

function checkHits(game)
{
    let player;
    let hazard;
    let dx;
    let dy;

    player = game.player;
    if (!game.attack || game.tick < game.attack.launch || game.tick < player.immuneUntil)
        return;
    for (hazard of game.threats)
    {
        dx = (player.x - hazard.x) / (hazard.rx + RADIUS);
        dy = (player.y - hazard.y) / (hazard.ry + RADIUS);
        if (hazard.rect)
        {
            if (Math.abs(dx) > 1 || Math.abs(dy) > 1)
                continue;
        }
        else if (dx * dx + dy * dy > 1)
            continue;
        player.hearts--;
        player.hitTick = game.tick;
        player.immuneUntil = game.tick + 144;
        game.events.push({ type: 'player_hit', kind: hazard.kind });
        if (player.hearts === 0)
        {
            game.state = 'defeat';
            game.events.push({ type: 'defeat' });
        }
        break;
    }
}

export function stepFight(game, input = {})
{
    let next;

    if (game.state !== 'running')
        return ({ ...game, events: [] });
    next = { ...game, tick: game.tick + 1, player: { ...game.player }, boss: { ...game.boss },
        events: [], shots: [] };
    move(next, input);
    if (game.id === 'meander')
        stepMeander(next);
    else
        stepPatterns(next);
    fire(next, game.shots);
    if (next.state === 'running')
        checkHits(next);
    return (next);
}
