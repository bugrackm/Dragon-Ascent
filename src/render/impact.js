import { clamp } from '../params.js';
import { jumpHeight, relativeX, wrapX } from '../physics.js';
import { hashString, nextRandom } from '../rng.js';
import { HUD, mixColor, zoneAtFloor, zoneIdAtFloor, zonePalette } from '../theme.js';
import { platformPose } from '../world-sprites.js';
import { platformX } from '../world/platforms.js';
import { dustGradient } from './dust.js';

const GROWTH = [0.6, 0.8, 1, 1.2];
const SHAPE_LIMIT = 24;
const BURST_EXTRAS = 4; // Two puffs, wedge and ring.
const DIP = { time: 0.26, peak: 0.06, rebound: 0.17, overshoot: 0.17, soft: 5, hard: 7 };
const SOFT_DROP = 0.25;
const HARD_DROP = 2;
const SOFT_SCALE = 0.65;
const LAND = { time: 0.32, min: 4, max: 7 };
const WALL = { time: 0.38, min: 5, max: 9 };
const CHIP = { size: 4.8, spread: 195, lift: 275, gravity: 1850, spin: 12, ink: 0.34, tint: 0.62 };
const SPREAD = { min: 0.45, range: 0.75 };
const LIFT = { min: 0.6, range: 0.55 };
const SIZE = { min: 0.7, range: 0.5 };
const PUFF = { time: 0.25, radius: 4.5, drift: 18, lift: 9, alpha: 0.8, start: 0.85, stretch: 0.75 };
const WEDGE = { time: 0.12, height: 70, width: 17, ink: 2 };
const RING = { time: 0.2, radius: 13, spread: 21, width: 3.4, aspect: 0.2 };
const BIG_CHIPS = 1.45;
const WALL_STONE = { fill: 0.3, light: 0.68 };
const NUDGE = { time: 0.13, jump: 3, wall: 2.5, fast: 0.7 };
const TIME_EPSILON = 1e-9;
const CHIP_FACE = [-1, -0.3, -0.3, -1, 0.9, -0.55, 0.65, 0.7, -0.55, 0.85];
const CHIP_FACET = [-0.76, -0.28, -0.28, -0.8, 0.68, -0.47, 0.1, -0.08];
const WEDGE_FACE = [0, -WEDGE.height / 2, WEDGE.width, 0, 0, WEDGE.height / 2];
const WEDGE_FACET = [1, -WEDGE.height / 2 + WEDGE.ink, WEDGE.width - WEDGE.ink, 0, 1, 0];

function createBurst(settings)
{
    let chips, i;

    chips = [];
    for (i = 0; i < Math.round(settings.max * GROWTH[3]); i++)
        chips.push({ size: 0, vx: 0, vy: 0, spin: 0 });
    return ({
        settings, chips, count: 0, tick: -Infinity, age: Infinity, x: 0, y: 0, ring_x: 0, scale: 1, side: 0,
        floor: 0, backbone: false, big: false, growth: 1, depth: 0, speed: 0, light: '', fill: '',
    });
}

export function createImpact(ctx, zone)
{
    return ({
        landing: createBurst(LAND), wall: createBurst(WALL), dust: dustGradient(ctx, zone),
        seed: null, tick: -1, reduced: false, dx: 0, dy: 0, dip: 0,
    });
}

function emit(burst, game, tick, strength)
{
    let growth, settings, roll, direction, chip, i;

    growth = GROWTH[game.params.dragonStage];
    settings = burst.settings;
    burst.tick = tick;
    burst.growth = growth;
    burst.count = Math.round((settings.min + (settings.max - settings.min) * strength) * growth);
    burst.scale = growth * (SOFT_SCALE + (1 - SOFT_SCALE) * strength);
    roll = nextRandom(hashString(game.seed) ^ tick ^ burst.side);
    for (i = 0; i < burst.count; i++)
    {
        chip = burst.chips[i];
        direction = -burst.side;
        if (!direction)
            direction = i % 2 ? 1 : -1;
        chip.vx = direction * CHIP.spread * (SPREAD.min + roll.value * SPREAD.range) * burst.scale;
        roll = nextRandom(roll.state);
        chip.vy = -CHIP.lift * (LIFT.min + roll.value * LIFT.range) * burst.scale;
        roll = nextRandom(roll.state);
        chip.size = CHIP.size * burst.scale * (SIZE.min + SIZE.range * roll.value);
        chip.spin = direction * CHIP.spin * roll.value;
        roll = nextRandom(roll.state);
    }
}

function landedPlatform(game, x, time)
{
    let best, distance, platform, center, gap;

    distance = Infinity;
    for (platform of game.tower.platforms)
    {
        if (platform.index !== game.takeoff.floor)
            continue;
        center = platformX(platform, time) + platform.width / 2;
        gap = Math.abs(relativeX(x, center, game.params)) - platform.width / 2;
        if (gap < distance)
        {
            distance = gap;
            best = platform;
        }
    }
    return (best);
}

function fallHeight(game, y)
{
    let peaks, i;

    // The history retains consecutive descending samples from the last apex.
    peaks = game.deathHistory.peaks;
    i = peaks.length - 1;
    while (i >= 0 && peaks[i].tick >= game.takeoff.tick)
        i--;
    if (i < 0)
        return (0);
    while (i > 0 && peaks[i - 1].tick === peaks[i].tick - 1)
        i--;
    return (Math.max(0, y - peaks[i].y));
}

function land(burst, game)
{
    let p, jump, lag, x, platform, pose, drop, gained, chip, reach, center;

    p = game.params;
    jump = game.takeoff;
    // A paint may follow several simulation steps. Back up to the bounce once.
    lag = (game.tick - jump.tick) * p.rules.step;
    x = game.player.x - game.player.vx * lag;
    if (p.walls)
        x = clamp(x, p.rules.playerWidth / 2, p.rules.width - p.rules.playerWidth / 2);
    else
        x = wrapX(x, p.rules.width);
    platform = landedPlatform(game, x, (jump.tick - 1) * p.rules.step);
    if (!platform)
        return;
    pose = platformPose(platform, jump.tick * p.rules.step, zoneIdAtFloor(jump.floor, p));
    if (!pose)
        return;
    drop = fallHeight(game, platform.y) / p.floorGap;
    gained = game.pop?.tick === jump.tick ? game.pop.gained : 0;
    burst.big = Math.max(gained * p.floorGap, jumpHeight(jump.speed, p)) >= p.rules.bigJumpHeight;
    burst.depth = drop >= HARD_DROP ? DIP.hard : DIP.soft;
    burst.floor = jump.floor;
    burst.backbone = platform.backbone;
    burst.x = x;
    // At the very edge the ring stays on the stone.
    reach = Math.min(platform.width / 2, (RING.radius + RING.spread) * GROWTH[p.dragonStage]);
    center = platformX(platform, (jump.tick - 1) * p.rules.step) + platform.width / 2;
    burst.ring_x = center + clamp(relativeX(x, center, p), reach - platform.width / 2, platform.width / 2 - reach);
    burst.y = platform.y;
    burst.light = pose.slab.light;
    burst.fill = mixColor(pose.slab.ink, burst.light, CHIP.tint);
    emit(burst, game, jump.tick, clamp((drop - SOFT_DROP) / (HARD_DROP - SOFT_DROP), 0, 1));
    if (burst.big)
    {
        for (chip of burst.chips)
            chip.vy *= BIG_CHIPS;
    }
}

function hitWall(burst, game)
{
    let p, kick, speed, stone;

    p = game.params;
    kick = game.kick;
    speed = Math.abs(game.player.vx);
    if (p.wallBounce)
        speed /= p.wallBounce;
    burst.speed = clamp(speed / p.maxSpeed, 0, 1);
    burst.side = kick.side;
    burst.x = kick.side > 0 ? p.rules.width : 0;
    burst.y = kick.y - p.rules.playerHeight / 2;
    stone = zonePalette(zoneAtFloor(game.floor, p).zone).wall;
    burst.light = mixColor(stone, HUD.parchment, WALL_STONE.light);
    burst.fill = mixColor(stone, HUD.parchment, WALL_STONE.fill);
    emit(burst, game, kick.tick, burst.speed);
}

function dipAt(age, depth)
{
    let progress;

    if (age >= DIP.time - TIME_EPSILON)
        return (0);
    if (age < DIP.peak)
        return (depth * Math.sin(age / DIP.peak * Math.PI / 2));
    if (age < DIP.rebound)
    {
        progress = (age - DIP.peak) / (DIP.rebound - DIP.peak);
        return (depth * (1 - (1 + DIP.overshoot) * (1 - Math.cos(progress * Math.PI)) / 2));
    }
    progress = (age - DIP.rebound) / (DIP.time - DIP.rebound);
    return (-depth * DIP.overshoot * (1 + Math.cos(progress * Math.PI)) / 2);
}

export function stepImpact(impact, game, time, reduced)
{
    let landing, wall, step;

    landing = impact.landing;
    wall = impact.wall;
    impact.dx = 0;
    impact.dy = 0;
    impact.dip = 0;
    impact.reduced = reduced;
    if (impact.seed !== game.seed || game.tick < impact.tick || game.grounded || game.mode === 'boss')
    {
        landing.tick = -Infinity;
        wall.tick = -Infinity;
        landing.count = 0;
        wall.count = 0;
        landing.big = false;
        wall.speed = 0;
        impact.seed = game.seed;
    }
    impact.tick = game.tick;
    step = game.params.rules.step;
    if (!game.grounded && game.mode !== 'boss')
    {
        if (game.takeoff?.floor > 0 && game.takeoff.tick !== landing.tick && time < game.takeoff.tick * step + LAND.time)
            land(landing, game);
        if (game.kick && game.kick.tick > game.firstJumpTick && game.kick.tick !== wall.tick)
            hitWall(wall, game);
    }
    landing.age = Math.max(0, time - landing.tick * step);
    wall.age = Math.max(0, time - wall.tick * step);
    if (reduced)
        return;
    if (landing.big && landing.age < RING.time && wall.age < WALL.time)
        wall.count = Math.min(wall.count, SHAPE_LIMIT - BURST_EXTRAS - landing.count);
    impact.dip = dipAt(landing.age, landing.depth);
    if (landing.big && landing.age < NUDGE.time - TIME_EPSILON)
        impact.dy = NUDGE.jump * (1 - landing.age / NUDGE.time) ** 2;
    if (wall.speed >= NUDGE.fast && wall.age < NUDGE.time - TIME_EPSILON)
        impact.dx = wall.side * NUDGE.wall * wall.speed * (1 - wall.age / NUDGE.time) ** 2;
}

export function platformDip(impact, platform)
{
    let landing;

    landing = impact.landing;
    if (platform.index === landing.floor && platform.backbone === landing.backbone)
        return (impact.dip);
    return (0);
}

export function nudgeWorld(ctx, impact, game)
{
    if (!impact.dx && !impact.dy)
        return (false);
    // Anchor the opposite edge so even the furthest pixel stays within the nudge.
    ctx.translate(Math.min(0, impact.dx), 0);
    ctx.scale(1 + Math.abs(impact.dx) / game.params.rules.width, 1 + impact.dy / game.viewHeight);
    return (true);
}

function drawPuff(ctx, impact, burst, camera_y)
{
    let age, radius, direction, count, i;

    if (burst.age >= PUFF.time)
        return;
    age = burst.age / PUFF.time;
    radius = PUFF.radius * burst.scale * (PUFF.start + age);
    if (impact.reduced)
        radius *= SOFT_SCALE;
    count = impact.reduced ? 1 : 2;
    for (i = 0; i < count; i++)
    {
        ctx.save();
        ctx.globalAlpha = PUFF.alpha * (1 - age);
        ctx.fillStyle = impact.dust;
        direction = impact.reduced ? -burst.side : 2 * i - 1;
        ctx.translate(burst.x + direction * PUFF.drift * age, burst.y - camera_y - PUFF.lift * age);
        ctx.scale(radius, radius * PUFF.stretch);
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
    }
}

function polygon(ctx, points, fill, ink = 0)
{
    let i;

    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (i = 2; i < points.length; i += 2)
        ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (ink)
    {
        ctx.lineWidth = ink;
        ctx.stroke();
    }
}

function drawChips(ctx, burst, camera_y, p)
{
    let age, shrink, chip, size, x, y, i;

    age = burst.age;
    if (age >= burst.settings.time)
        return;
    shrink = 1 - (age / burst.settings.time) ** 2;
    for (i = 0; i < burst.count; i++)
    {
        chip = burst.chips[i];
        size = chip.size * shrink;
        x = burst.x + chip.vx * age;
        if (!p.walls)
            x = wrapX(x, p.rules.width);
        y = burst.y + chip.vy * age + CHIP.gravity * burst.scale * age * age / 2;
        ctx.save();
        ctx.translate(x, y - camera_y);
        ctx.rotate(chip.spin * age);
        ctx.scale(size, size);
        polygon(ctx, CHIP_FACE, burst.fill, CHIP.ink);
        polygon(ctx, CHIP_FACET, burst.light);
        ctx.restore();
    }
}

function drawWedge(ctx, wall, camera_y)
{
    let scale;

    scale = wall.scale / GROWTH[3] * (1 - wall.age / WEDGE.time);
    ctx.save();
    ctx.translate(wall.x, wall.y - camera_y);
    ctx.scale(-wall.side * scale, scale);
    polygon(ctx, WEDGE_FACE, wall.fill, WEDGE.ink);
    polygon(ctx, WEDGE_FACET, wall.light);
    ctx.restore();
}

function outlinedStroke(ctx, width)
{
    ctx.lineWidth = width * 2;
    ctx.stroke();
    ctx.strokeStyle = HUD.parchment;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.strokeStyle = HUD.ink;
}

function drawRing(ctx, landing, y)
{
    let age, radius;

    age = landing.age / RING.time;
    radius = (RING.radius + RING.spread * age) * landing.growth;
    ctx.beginPath();
    ctx.ellipse(landing.ring_x, y, radius, radius * RING.aspect, 0, 0, Math.PI * 2);
    outlinedStroke(ctx, RING.width * (1 - age) * landing.growth);
}

export function drawImpact(ctx, impact, game, camera_y)
{
    let landing, wall;

    landing = impact.landing;
    wall = impact.wall;
    if (landing.age >= LAND.time && wall.age >= WALL.time)
        return;
    drawPuff(ctx, impact, landing, camera_y);
    if (impact.reduced)
    {
        drawPuff(ctx, impact, wall, camera_y);
        return;
    }
    ctx.save();
    ctx.strokeStyle = HUD.ink;
    ctx.lineJoin = 'round';
    if (landing.big && landing.age < RING.time)
        drawRing(ctx, landing, landing.y - camera_y + impact.dip);
    if (wall.age < WEDGE.time)
        drawWedge(ctx, wall, camera_y);
    drawChips(ctx, landing, camera_y, game.params);
    drawChips(ctx, wall, camera_y, game.params);
    ctx.restore();
}
