import { BACKDROP_FRAMES } from '../backdrop-frames.js';
import { PROJECTILE_FRAMES } from '../boss-frames.js';
import { BREATH_FRAMES } from '../breath-frames.js';
import { wrapX } from '../physics.js';
import { ROCK_FRAMES } from '../rock-frames.js';
import { drawFrame } from './sprites.js';

const CAPACITY = 40;
// Dense enough that single wisps close into one flame; CAPACITY still holds them all.
const BREATH_RATE = 84;
const CLOUDS = BACKDROP_FRAMES.clouds;
const WISPS = [CLOUDS.wisps, CLOUDS.cloud, CLOUDS.lowCloud, CLOUDS.cumulus];
const CHIPS = [ROCK_FRAMES.debris, ROCK_FRAMES.stone1, ROCK_FRAMES.stone2, ROCK_FRAMES.stone3];
// Painted from the hottest flame to the last smoke; a wisp plays them once as it cools.
const BREATH = [BREATH_FRAMES.breath_0, BREATH_FRAMES.breath_1, BREATH_FRAMES.breath_2,
    BREATH_FRAMES.breath_3, BREATH_FRAMES.breath_4, BREATH_FRAMES.breath_5];
const STORM_TINT = '#2e3d5cc4';

export function trailNoise(seed)
{
    let bits;

    bits = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
    bits = Math.imul(bits ^ (bits >>> 15), 0x846ca68b);
    return (((bits ^ (bits >>> 16)) >>> 0) / 4294967296);
}

function chooseSprite(piece, art, species, flight, speed, seed)
{
    let variant;
    let scale;

    variant = trailNoise(seed + 1);
    scale = trailNoise(seed + 2);
    scale *= scale;
    piece.atlas = null;
    if (species === 'zeryn')
    {
        // The wake is torn back by speed, so every wisp lies along the flight.
        piece.atlas = art.breath;
        piece.frame = BREATH[0];
        piece.size = (34 + 16 * scale) * (1 + 0.4 * speed);
        piece.life = (0.36 + 0.22 * trailNoise(seed + 3)) * (1 - 0.25 * speed);
        piece.vx *= 0.3;
        piece.vy *= 0.3;
        piece.angle = flight + (variant - 0.5) * 0.5;
        piece.spin *= 0.05;
    }
    else if (species === 'orhun')
    {
        piece.atlas = art.rocks;
        piece.frame = CHIPS[Math.floor(variant * CHIPS.length)];
        piece.size = 4 + 9 * scale;
        if (piece.frame === ROCK_FRAMES.debris)
            piece.size *= 1.6;
        piece.spin *= 2;
    }
    else if (species === 'sema')
    {
        piece.atlas = art.clouds;
        piece.frame = WISPS[Math.floor(variant * WISPS.length)];
        piece.size = 16 + 24 * scale;
        piece.angle *= 0.16;
        piece.spin *= 0.18;
    }
    else if (species === 'bora' && variant < 0.32)
    {
        piece.atlas = art.projectiles;
        piece.frame = PROJECTILE_FRAMES.lightning;
        piece.life = 0.08 + 0.07 * trailNoise(seed + 3);
        piece.size = 17 + 23 * scale;
    }
    else if (species === 'bora')
    {
        // Dark storm wisps, so the bolts flicker out of a cloud instead of empty sky.
        piece.atlas = art.storm;
        piece.frame = WISPS[Math.floor(variant * WISPS.length)];
        piece.size = 13 + 19 * scale;
        piece.angle *= 0.16;
        piece.spin *= 0.18;
    }
}

function emit(piece, art, game, from, to, start, speed, seed)
{
    let blend;
    let spread;

    blend = 1;
    if (to.time > from.time)
        blend = (start - from.time) / (to.time - from.time);
    piece.start = start;
    piece.life = 0.35 + 0.45 * trailNoise(seed + 4);
    spread = 1;
    if (game.params.species === 'zeryn')
        spread = 0.5;
    piece.x = from.x + (to.x - from.x) * blend + (trailNoise(seed + 5) - 0.5) * 16 * spread;
    piece.y = from.y + (to.y - from.y) * blend + (trailNoise(seed + 6) - 0.5) * 14 * spread;
    piece.vx = (trailNoise(seed + 7) - 0.5) * 116 - game.facing * 22;
    piece.vy = (trailNoise(seed + 8) - 0.5) * 96 - 21;
    piece.angle = (trailNoise(seed + 9) - 0.5) * Math.PI * 2;
    piece.spin = (trailNoise(seed + 10) - 0.5) * 10;
    chooseSprite(piece, art, game.params.species, Math.atan2(game.player.vy, game.player.vx), speed, seed);
}

function drawChipDust(ctx, dust, x, y, fade)
{
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(17 - 10 * fade, 12 - 7 * fade);
    ctx.fillStyle = dust;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
}

function drawPiece(ctx, art, p, piece, time)
{
    let age;
    let fade;
    let size;
    let x;
    let y;
    let width;
    let height;
    let burnt;

    age = time - piece.start;
    if (!piece.atlas || age < 0 || age >= piece.life)
        return;
    fade = 1 - age / piece.life;
    fade *= fade;
    size = piece.size * (0.52 + 0.48 * fade);
    x = piece.x + piece.vx * age;
    y = piece.y + piece.vy * age;
    if (!p.walls)
        x = wrapX(x, p.rules.width);
    ctx.save();
    ctx.globalAlpha = fade;
    if (p.species === 'orhun')
    {
        drawChipDust(ctx, art.dust, x, y, fade);
        y += 260 * age * age;
    }
    ctx.translate(x, y);
    ctx.rotate(piece.angle + piece.spin * age);
    if (p.species === 'zeryn')
    {
        burnt = age / piece.life;
        piece.frame = BREATH[Math.floor(burnt * BREATH.length)];
        size = piece.size * (0.8 + 0.5 * burnt);
        ctx.globalAlpha = 1 - 0.7 * burnt * burnt;
    }
    else if (p.species === 'sema' || (p.species === 'bora' && piece.frame !== PROJECTILE_FRAMES.lightning))
    {
        size = piece.size * (1.8 - fade);
        ctx.globalAlpha *= 0.75;
    }
    else if (p.species === 'bora')
    {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.sqrt(fade) * (0.72 + 0.28 * Math.cos(age * 140));
    }
    size /= Math.max(piece.frame.w, piece.frame.h);
    width = size * piece.frame.w;
    height = size * piece.frame.h;
    drawFrame(ctx, piece.atlas, piece.frame, -width / 2, -height / 2, width, height);
    ctx.restore();
}

function stormClouds(clouds)
{
    let canvas;
    let paint;

    if (!clouds || typeof clouds !== 'object' || typeof document === 'undefined')
        return (clouds);
    canvas = document.createElement('canvas');
    canvas.width = clouds.width;
    canvas.height = clouds.height;
    paint = canvas.getContext('2d');
    paint.drawImage(clouds, 0, 0);
    paint.globalCompositeOperation = 'source-atop';
    paint.fillStyle = STORM_TINT;
    paint.fillRect(0, 0, canvas.width, canvas.height);
    return (canvas);
}

export function createChainParticles(ctx, art)
{
    let pool;
    let i;
    let next;
    let start;

    art.dust = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    art.dust.addColorStop(0, '#b39876a3');
    art.dust.addColorStop(1, '#ab937b00');
    art.storm = stormClouds(art.clouds);
    pool = [];
    for (i = 0; i < CAPACITY; i++)
    {
        pool.push({
            start: -Infinity, life: 0, x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0,
            atlas: null, frame: null, size: 0,
        });
    }

    return (function drawParticles(game, from, to, reset)
    {
        let speed;
        let rate;
        let seed;
        let index;

        if (reset)
        {
            for (index = 0; index < CAPACITY; index++)
                pool[index].start = -Infinity;
            next = 0;
            start = to.time;
        }
        speed = Math.min(1, Math.hypot(game.player.vx, game.player.vy) / game.params.jumpMax);
        rate = (13 + 23 * speed) * (0.65 + Math.min(6, game.chain.links) * 0.11);
        if (game.params.species === 'zeryn')
            rate = BREATH_RATE * (0.4 + 0.6 * speed);
        while (start <= to.time)
        {
            seed = Math.floor(start / game.params.rules.step) * 1024 + next * 16;
            emit(pool[next], art, game, from, to, start, speed, seed);
            start += (0.38 + 1.24 * trailNoise(seed + 11)) / rate;
            next = (next + 1) % CAPACITY;
        }
        // Oldest first, so fresh pieces cover the ones they leave behind.
        for (index = 0; index < CAPACITY; index++)
            drawPiece(ctx, art, game.params, pool[(next + index) % CAPACITY], to.time);
    });
}
