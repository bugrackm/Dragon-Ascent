import { wrapX } from '../physics.js';
import { createTail, stepTail } from './chain-tail.js';
import { createChainParticles, trailNoise, WAKE_GROWTH } from './chain-particles.js';

const SAMPLES = 80;
const DURATION = 0.32;
const BURN_OUT = 0.75;
const RELIGHT = 0.12;

function ribbon(ctx, radius, head, middle, tip, core)
{
    let wash;
    let light;

    wash = ctx.createLinearGradient(0, 0, 1, 0);
    wash.addColorStop(0, head);
    wash.addColorStop(0.44, middle);
    wash.addColorStop(1, tip);
    light = ctx.createLinearGradient(0, 0, 1, 0);
    light.addColorStop(0, core);
    light.addColorStop(0.85, tip);
    return ({ radius, wash, light });
}

// A broken chain starves the wake: everything in it burns out sooner and sooner, so it dies from its far tip
// up to the tail. A new chain feeds it again.
function stepFlame(path, game, time)
{
    let lit;
    let dt;

    lit = game.state === 'running' && !!game.chain?.links;
    if (lit)
        path.links = game.chain.links;
    if (!path.count || path.seed !== game.seed)
    {
        path.flame = Number(lit);
        return;
    }
    dt = Math.max(0, time - path.points[path.head].time);
    if (lit)
        path.flame = Math.min(1, path.flame + dt / RELIGHT);
    else
        path.flame = Math.max(0, path.flame - dt / BURN_OUT);
}

function sample(path, game, x, feet, time, pose, placement)
{
    let last;
    let point;
    let dt;
    let reset;
    let tail;

    last = path.points[path.head];
    if (path.count && time === last.time && path.seed === game.seed)
        return (false);
    path.head = (path.head + 1) % SAMPLES;
    point = path.points[path.head];
    tail = stepTail(path.tail, game, pose, placement, time);
    point.x = x + tail.x;
    point.y = feet + tail.y;
    if (!game.params.walls)
        point.x = wrapX(point.x, game.params.rules.width);
    point.time = time;
    dt = time - last.time;
    reset = !path.count || path.seed !== game.seed || dt < 0 || dt > 0.1
        || Math.abs(x - path.x) > game.params.rules.width / 2
        || Math.hypot(point.x - last.x, point.y - last.y) > Math.min(180, 32 + dt * 3200);
    if (reset)
        path.count = 0;
    path.seed = game.seed;
    path.x = x;
    path.count = Math.min(SAMPLES, path.count + 1);
    while (time - path.points[(path.head + SAMPLES + 1 - path.count) % SAMPLES].time > DURATION * path.flame)
        path.count--;
    return (reset);
}

function shape(path, radius, crackle)
{
    let head;
    let point;
    let newer;
    let older;
    let index;
    let i;
    let dx;
    let dy;
    let length;
    let taper;
    let offset;

    head = path.points[path.head];
    newer = head;
    for (i = 0; i < path.count; i++)
    {
        index = (path.head + SAMPLES - i) % SAMPLES;
        point = path.points[index];
        older = point;
        if (i + 1 < path.count)
            older = path.points[(index + SAMPLES - 1) % SAMPLES];
        dx = newer.x - older.x;
        dy = newer.y - older.y;
        length = Math.max(0.01, Math.hypot(dx, dy));
        taper = (1 - (head.time - point.time) / (DURATION * path.flame)) * (0.4 + 0.6 * path.flame);
        if (i === path.count - 1)
            taper = 0;
        offset = 0;
        if (crackle && i > 0)
            offset = (trailNoise(Math.floor(head.time * 240) * SAMPLES + index) - 0.5) * 8 * taper;
        point.cx = point.x - dy * offset / length;
        point.cy = point.y + dx * offset / length;
        point.nx = -dy * radius * taper / length;
        point.ny = dx * radius * taper / length;
        newer = point;
    }
}

function edge(ctx, path, start, step, width)
{
    let i;
    let point;
    let x;
    let y;
    let last_x;
    let last_y;

    for (i = start; i >= 0 && i < path.count; i += step)
    {
        point = path.points[(path.head + SAMPLES - i) % SAMPLES];
        x = point.cx + point.nx * width;
        y = point.cy + point.ny * width;
        if (i !== start)
            ctx.quadraticCurveTo(last_x, last_y, (last_x + x) / 2, (last_y + y) / 2);
        else if (step > 0)
            ctx.moveTo(x, y);
        last_x = x;
        last_y = y;
    }
    ctx.lineTo(last_x, last_y);
}

function strip(ctx, path, width, paint, opacity)
{
    let head;
    let tip;
    let dx;
    let dy;

    head = path.points[path.head];
    tip = path.points[(path.head + SAMPLES + 1 - path.count) % SAMPLES];
    dx = tip.x - head.x;
    dy = tip.y - head.y;
    if (dx * dx + dy * dy < 1)
        return;
    ctx.beginPath();
    edge(ctx, path, 0, 1, width);
    edge(ctx, path, path.count - 1, -1, -width);
    ctx.closePath();
    // Transform only the unit gradient after tracing the path in world space.
    ctx.save();
    ctx.transform(dx, dy, -dy, dx, head.x, head.y);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = paint;
    ctx.fill();
    ctx.restore();
}

function drawRibbon(ctx, path, style, game)
{
    let strength;

    if (path.count < 2 || !WAKE_GROWTH[game.params.dragonStage].ribbon)
        return;
    strength = (0.7 + 0.05 * Math.min(6, path.links)) * WAKE_GROWTH[game.params.dragonStage].ribbon;
    shape(path, style.radius * strength, game.params.species === 'bora');
    ctx.save();
    strip(ctx, path, 1, style.wash, 0.16);
    strip(ctx, path, 0.72, style.wash, 0.28);
    strip(ctx, path, 0.43, style.wash, 0.48);
    strip(ctx, path, 0.18, style.light, 0.85);
    ctx.restore();
}

export function createChainTrail(ctx, atlas)
{
    let styles;
    let path;
    let i;
    let particles;

    styles = {
        zeryn: ribbon(ctx, 5, '#ff8a1e70', '#e2441c58', '#c8200000', '#ffd25a80'),
        orhun: ribbon(ctx, 5, '#b9874a70', '#92775850', '#ac917200', '#f0cd9070'),
        sema: ribbon(ctx, 7, '#eefaff80', '#bbddff60', '#9ecaff00', '#ffffff80'),
        bora: ribbon(ctx, 6, '#38b6ff80', '#2f7bff60', '#0a2fd000', '#e9fcff'),
    };
    path = { points: [], head: 0, count: 0, seed: null, x: 0, flame: 0, links: 0, tail: createTail() };
    for (i = 0; i < SAMPLES; i++)
        path.points.push({ x: 0, y: 0, time: 0, cx: 0, cy: 0, nx: 0, ny: 0 });
    particles = createChainParticles(ctx, atlas);

    return (function drawChainTrail(game, x, feet, camera_y, time, pose, placement)
    {
        let reset;
        let from;
        let to;

        // The run's clock stops at death, but the wake still has to burn out.
        time += (game.deadTicks ?? 0) * game.params.rules.step;
        stepFlame(path, game, time);
        if (game.tutorial || game.grounded || !path.flame)
        {
            path.count = 0;
            return;
        }
        reset = sample(path, game, x, feet + camera_y, time, pose, placement);
        to = path.points[path.head];
        from = to;
        if (path.count > 1)
            from = path.points[(path.head + SAMPLES - 1) % SAMPLES];
        ctx.save();
        ctx.translate(0, -camera_y);
        // Lightning runs over its storm cloud; the other ribbons only warm the wake from below.
        if (game.params.species !== 'bora')
            drawRibbon(ctx, path, styles[game.params.species], game);
        particles(game, from, to, reset, camera_y, path.flame);
        if (game.params.species === 'bora')
            drawRibbon(ctx, path, styles.bora, game);
        ctx.restore();
    });
}
