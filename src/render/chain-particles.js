import { BACKDROP_FRAMES } from '../backdrop-frames.js';
import { PROJECTILE_FRAMES } from '../boss-frames.js';
import { wrapX } from '../physics.js';
import { ROCK_FRAMES } from '../rock-frames.js';
import { WORLD_FRAMES } from '../world-frames.js';
import { drawFrame } from './sprites.js';

const CAPACITY = 40;
const CLOUDS = BACKDROP_FRAMES.clouds;
const WISPS = [CLOUDS.wisps, CLOUDS.cloud, CLOUDS.lowCloud, CLOUDS.cumulus];
const CHIPS = [ROCK_FRAMES.debris, ROCK_FRAMES.stone1, ROCK_FRAMES.stone2, ROCK_FRAMES.stone3];

export function trailNoise(seed)
{
    let bits;

    bits = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
    bits = Math.imul(bits ^ (bits >>> 15), 0x846ca68b);
    return (((bits ^ (bits >>> 16)) >>> 0) / 4294967296);
}

function paintGlow(ctx, glow, size, alpha)
{
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.scale(size, size);
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
}

function chooseSprite(piece, art, species, seed)
{
    let variant;
    let scale;

    variant = trailNoise(seed + 1);
    scale = trailNoise(seed + 2);
    scale *= scale;
    piece.atlas = art.projectiles;
    piece.frame = PROJECTILE_FRAMES.ember;
    piece.size = 4 + 10 * scale;
    if (species === 'orhun')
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
    else if (species === 'bora')
    {
        if (variant < 0.32)
        {
            piece.frame = PROJECTILE_FRAMES.lightning;
            piece.life = 0.08 + 0.07 * trailNoise(seed + 3);
            piece.size = 17 + 23 * scale;
        }
        else
        {
            piece.atlas = art.world;
            piece.frame = WORLD_FRAMES.sparkle;
            piece.size = 3 + 6 * scale;
        }
    }
}

function emit(piece, art, game, from, to, start, seed)
{
    let blend;

    blend = 1;
    if (to.time > from.time)
        blend = (start - from.time) / (to.time - from.time);
    piece.start = start;
    piece.life = 0.35 + 0.45 * trailNoise(seed + 4);
    piece.x = from.x + (to.x - from.x) * blend + (trailNoise(seed + 5) - 0.5) * 16;
    piece.y = from.y + (to.y - from.y) * blend + (trailNoise(seed + 6) - 0.5) * 14;
    piece.vx = (trailNoise(seed + 7) - 0.5) * 116 - game.facing * 22;
    piece.vy = (trailNoise(seed + 8) - 0.5) * 96 - 21;
    piece.angle = (trailNoise(seed + 9) - 0.5) * Math.PI * 2;
    piece.spin = (trailNoise(seed + 10) - 0.5) * 10;
    chooseSprite(piece, art, game.params.species, seed);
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
    if (p.species === 'sema')
    {
        size = piece.size * (1.8 - fade);
        ctx.globalAlpha *= 0.75;
    }
    else if (p.species === 'bora')
    {
        ctx.globalCompositeOperation = 'lighter';
        if (piece.frame === WORLD_FRAMES.sparkle)
            paintGlow(ctx, art.blue, size * 1.5, 0.8);
        else
            ctx.globalAlpha = Math.sqrt(fade) * (0.72 + 0.28 * Math.cos(age * 140));
    }
    else if (p.species === 'zeryn')
        paintGlow(ctx, art.glow, size * 1.25, 0.72);
    size /= Math.max(piece.frame.w, piece.frame.h);
    width = size * piece.frame.w;
    height = size * piece.frame.h;
    drawFrame(ctx, piece.atlas, piece.frame, -width / 2, -height / 2, width, height);
    ctx.restore();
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
    art.blue = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    art.blue.addColorStop(0, '#cefaff');
    art.blue.addColorStop(0.38, '#42baff');
    art.blue.addColorStop(1, '#086aff00');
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
        while (start <= to.time)
        {
            seed = Math.floor(start / game.params.rules.step) * 1024 + next * 16;
            emit(pool[next], art, game, from, to, start, seed);
            start += (0.38 + 1.24 * trailNoise(seed + 11)) / rate;
            next = (next + 1) % CAPACITY;
        }
        for (index = 0; index < CAPACITY; index++)
            drawPiece(ctx, art, game.params, pool[index], to.time);
    });
}
