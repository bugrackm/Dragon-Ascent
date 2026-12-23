import { wrapX } from '../physics.js';
import { createChainParticles, trailNoise, WAKE_GROWTH } from './chain-particles.js';

const SAMPLES = 80;
const DURATION = 0.32;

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

function tailPoint(point, game, x, y, time, pose, placement)
{
    let height;
    let back;
    let lift;
    let cos;
    let sin;

    // The tail rises above the feet when the dragon pitches into a dive.
    height = 0.16;
    if (pose.frame.startsWith('fall'))
        height = 0.34;
    else if (game.params.dragonStage < 2 && pose.frame.startsWith('rise'))
        height = 0.29;
    else if (game.params.dragonStage === 0 && (pose.frame.startsWith('flap') || pose.frame === 'soar'))
        height = 0.03;
    back = placement.x * 0.76 * pose.scale_x;
    lift = placement.x * height * pose.scale_y;
    cos = Math.cos(pose.tilt);
    sin = Math.sin(pose.tilt);
    point.x = x + pose.facing * (back * cos - lift * sin);
    point.y = y + back * sin + lift * cos;
    if (!game.params.walls)
        point.x = wrapX(point.x, game.params.rules.width);
    point.time = time;
}

function sample(path, game, x, feet, time, pose, placement)
{
    let last;
    let point;
    let dt;
    let reset;

    last = path.points[path.head];
    if (path.count && time === last.time && path.seed === game.seed)
        return (false);
    path.head = (path.head + 1) % SAMPLES;
    point = path.points[path.head];
    tailPoint(point, game, x, feet, time, pose, placement);
    dt = time - last.time;
    reset = !path.count || path.seed !== game.seed || dt < 0 || dt > 0.1
        || Math.abs(x - path.x) > game.params.rules.width / 2
        || Math.hypot(point.x - last.x, point.y - last.y) > Math.min(180, 32 + dt * 3200);
    if (reset || pose.facing !== path.facing)
        path.count = 0;
    path.seed = game.seed;
    path.facing = pose.facing;
    path.x = x;
    path.count = Math.min(SAMPLES, path.count + 1);
    while (time - path.points[(path.head + SAMPLES + 1 - path.count) % SAMPLES].time > DURATION)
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
        taper = 1 - (head.time - point.time) / DURATION;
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
    strength = (0.7 + 0.05 * Math.min(6, game.chain.links)) * WAKE_GROWTH[game.params.dragonStage].ribbon;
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
    path = { points: [], head: 0, count: 0, seed: null, facing: 0, x: 0 };
    for (i = 0; i < SAMPLES; i++)
        path.points.push({ x: 0, y: 0, time: 0, cx: 0, cy: 0, nx: 0, ny: 0 });
    particles = createChainParticles(ctx, atlas);

    return (function drawChainTrail(game, x, feet, camera_y, time, pose, placement)
    {
        let reset;
        let from;
        let to;

        if (game.tutorial || game.grounded || game.state !== 'running' || !game.chain?.links)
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
        particles(game, from, to, reset, camera_y);
        if (game.params.species === 'bora')
            drawRibbon(ctx, path, styles.bora, game);
        ctx.restore();
    });
}
