import { wrapX } from '../physics.js';
import { mixColor, zonePalette } from '../theme.js';
import { drawParticles } from './fire.js';

const LIFETIME = 0.35;
const CAPACITY = 32;

export function createDust()
{
    let pool;
    let i;

    pool = [];
    for (i = 0; i < CAPACITY; i++)
    {
        pool.push({
            start: -Infinity, origin: 0, ground: 0, drift: 0, lift: 0, radius: 0,
            x: 0, y: 0, size: 0, alpha: 0,
        });
    }
    return ({ pool, next: 0, tick: 0, run_step: 0, seed: null, active: false });
}

function resetDust(dust, seed)
{
    let i;

    dust.seed = seed;
    dust.next = 0;
    dust.tick = 0;
    dust.run_step = 0;
    dust.active = false;
    for (i = 0; i < dust.pool.length; i++)
    {
        dust.pool[i].start = -Infinity;
        dust.pool[i].alpha = 0;
    }
}

function emit(dust, time, x, ground, direction, burst)
{
    let count;
    let radius;
    let i;
    let puff;
    let spread;

    count = burst ? 9 : 3;
    radius = burst ? 9 : 6;
    for (i = 0; i < count; i++)
    {
        puff = dust.pool[dust.next];
        dust.next = (dust.next + 1) % dust.pool.length;
        spread = (i + 1) / count;
        puff.start = time;
        puff.origin = x - direction * spread * radius;
        puff.ground = ground;
        puff.drift = -direction * radius * (1 + 3 * spread);
        puff.lift = radius * (1 + (i * 5 % 7) / 4);
        puff.radius = radius * (0.7 + (i * 3 % 5) / 8);
        if (burst)
            direction = -direction;
    }
    dust.active = true;
}

function contacts(dust, pose, time, x, ground)
{
    let step;
    let foot;

    // At most two frames can pass in a paint (18 fps, 0.1 s max frame time).
    for (step = Math.max(dust.run_step + 1, pose.run_step - 1); step <= pose.run_step; step++)
    {
        if (step % 4 === 1)
            foot = 9;
        else if (step % 4 === 2)
            foot = -6;
        else
            continue;
        emit(dust, time, x + foot * pose.facing, ground, pose.facing, false);
    }
    dust.run_step = pose.run_step;
}

function bursts(dust, game, time, facing)
{
    let kick;
    let edge;
    let rules;
    let start;

    rules = game.params.rules;
    kick = game.kick;
    if (kick && kick.tick > dust.tick && (game.grounded || kick.tick <= game.firstJumpTick))
    {
        edge = rules.playerWidth / 2;
        if (kick.side > 0)
            edge = rules.width - edge;
        start = Math.min(time, kick.tick * rules.step);
        emit(dust, start, edge, kick.y, kick.side, true);
    }
    if (game.firstJumpTick > dust.tick)
    {
        start = Math.min(time, game.firstJumpTick * rules.step);
        emit(dust, start, game.firstJumpX, 0, facing, true);
    }
    dust.tick = game.tick;
}

export function stepDust(dust, game, pose, time, x, ground)
{
    let i;
    let puff;
    let age;

    if (dust.seed !== game.seed || game.tick < dust.tick)
        resetDust(dust, game.seed);
    if (game.grounded)
        contacts(dust, pose, time, x, ground);
    bursts(dust, game, time, pose.facing);
    if (!dust.active)
        return (false);
    dust.active = false;
    for (i = 0; i < dust.pool.length; i++)
    {
        puff = dust.pool[i];
        age = (time - puff.start) / LIFETIME;
        puff.alpha = 0;
        if (age < 0 || age >= 1)
            continue;
        dust.active = true;
        puff.x = puff.origin + puff.drift * age;
        if (!game.params.walls)
            puff.x = wrapX(puff.x, game.params.rules.width);
        puff.y = puff.ground - 2 - puff.lift * age;
        puff.size = puff.radius * (0.85 + age);
        puff.alpha = 0.8 * (1 - age);
    }
    return (dust.active);
}

export function dustGradient(ctx, zone)
{
    let art;
    let shade;
    let light;
    let gradient;

    art = zonePalette(zone);
    light = mixColor('#fff0d3', art.sky[1], 0.16);
    shade = mixColor('#a5846b', art.sky[1], 0.16);
    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, light);
    gradient.addColorStop(0.42, light + 'd9');
    gradient.addColorStop(0.72, shade + '88');
    gradient.addColorStop(1, shade + '00');
    return (gradient);
}

export function createDustPainter(ctx, zone)
{
    let dust;
    let gradient;

    dust = createDust();
    gradient = dustGradient(ctx, zone);

    return (function drawDust(game, pose, time, x, ground, camera_y)
    {
        let width;

        if (!stepDust(dust, game, pose, time, x, ground))
            return;
        width = game.params.rules.width;
        ctx.save();
        drawParticles(ctx, dust.pool, gradient, 0, -camera_y, 0.75);
        if (!game.params.walls)
        {
            drawParticles(ctx, dust.pool, gradient, -width, -camera_y, 0.75);
            drawParticles(ctx, dust.pool, gradient, width, -camera_y, 0.75);
        }
        ctx.restore();
    });
}
