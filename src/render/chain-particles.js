import { wrapX } from '../physics.js';
import { WAKE_FRAMES } from '../wake-frames.js';
import { drawFrame } from './sprites.js';

const CAPACITY = 40;
// Dense enough that single wisps close into one wake; CAPACITY still holds them all.
const RATE = 84;
const STAGES = 6;

// The wake grows up with the dragon: a hatchling coughs small cooling puffs, a Legend trails the full flame.
export const WAKE_GROWTH = Object.freeze([
    Object.freeze({ size: 0.44, life: 0.62, rate: 0.26, first: 1, ribbon: 0 }),
    Object.freeze({ size: 0.6, life: 0.55, rate: 0.7, first: 1, ribbon: 0 }),
    Object.freeze({ size: 0.8, life: 0.8, rate: 0.9, first: 0, ribbon: 0.8 }),
    Object.freeze({ size: 1, life: 1, rate: 1, first: 0, ribbon: 1 }),
]);

// How each people's matter behaves once the dragon has left it: dust sinks, cloud rises.
const SINK = Object.freeze({ zeryn: -30, orhun: 170, sema: -70, bora: 0 });

export function trailNoise(seed)
{
    let bits;

    bits = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
    bits = Math.imul(bits ^ (bits >>> 15), 0x846ca68b);
    return (((bits ^ (bits >>> 16)) >>> 0) / 4294967296);
}

function wakeFrames(species)
{
    let frames;
    let i;

    frames = [];
    for (i = 0; i < STAGES; i++)
        frames.push(WAKE_FRAMES[species + '_' + i]);
    return (frames);
}

// The wake is torn back by speed, so every wisp lies along the flight.
function emit(piece, game, from, to, start, speed, growth, seed)
{
    let blend;
    let scale;

    blend = 1;
    if (to.time > from.time)
        blend = (start - from.time) / (to.time - from.time);
    scale = trailNoise(seed + 2);
    piece.start = start;
    piece.life = (0.36 + 0.22 * trailNoise(seed + 3)) * (1 - 0.25 * speed) * growth.life;
    piece.size = (34 + 16 * scale * scale) * (1 + 0.4 * speed) * growth.size;
    piece.x = from.x + (to.x - from.x) * blend + (trailNoise(seed + 5) - 0.5) * 8 * growth.size;
    piece.y = from.y + (to.y - from.y) * blend + (trailNoise(seed + 6) - 0.5) * 7 * growth.size;
    piece.vx = (trailNoise(seed + 7) - 0.5) * 35 - game.facing * 7;
    piece.vy = (trailNoise(seed + 8) - 0.5) * 29 - 6;
    piece.angle = Math.atan2(game.player.vy, game.player.vx) + (trailNoise(seed + 1) - 0.5) * 0.5;
    piece.spin = (trailNoise(seed + 10) - 0.5) * 0.5;
}

function drawPiece(ctx, atlas, frames, game, piece, first, time, camera_y, flame)
{
    let p;
    let age;
    let burnt;
    let frame;
    let size;
    let x;
    let y;
    let width;
    let height;
    let angle;
    let cos;
    let sin;
    let half_x;
    let half_y;

    age = time - piece.start;
    if (age >= piece.life * flame)
        piece.start = -Infinity;
    if (!atlas || age < 0 || age >= piece.life * flame)
        return;
    p = game.params;
    burnt = age / (piece.life * flame);
    frame = frames[first + Math.floor(burnt * (STAGES - first))];
    x = piece.x + piece.vx * age;
    y = piece.y + piece.vy * age + SINK[p.species] * age * age;
    if (!p.walls)
        x = wrapX(x, p.rules.width);
    size = piece.size * (0.8 + 0.5 * burnt) * (0.4 + 0.6 * flame) / Math.max(frame.w, frame.h);
    width = size * frame.w;
    height = size * frame.h;
    angle = piece.angle + piece.spin * age;
    cos = Math.abs(Math.cos(angle));
    sin = Math.abs(Math.sin(angle));
    half_x = (width * cos + height * sin) / 2;
    half_y = (width * sin + height * cos) / 2;
    if (x + half_x < 0 || x - half_x > p.rules.width
        || y + half_y < camera_y || y - half_y > camera_y + game.viewHeight)
        return;
    ctx.save();
    ctx.globalAlpha = 1 - 0.7 * burnt * burnt;
    ctx.translate(x, y);
    ctx.rotate(angle);
    drawFrame(ctx, atlas, frame, -width / 2, -height / 2, width, height);
    ctx.restore();
}

export function createChainParticles(ctx, atlas)
{
    let frames;
    let species;
    let pool;
    let i;
    let next;
    let start;

    pool = [];
    for (i = 0; i < CAPACITY; i++)
        pool.push({ start: -Infinity, life: 0, x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0, size: 0 });

    return (function drawParticles(game, from, to, reset, camera_y = 0, flame = 1)
    {
        let growth;
        let speed;
        let rate;
        let seed;
        let index;

        if (species !== game.params.species)
        {
            species = game.params.species;
            frames = wakeFrames(species);
        }
        if (reset)
        {
            for (index = 0; index < CAPACITY; index++)
                pool[index].start = -Infinity;
            next = 0;
            start = to.time;
        }
        growth = WAKE_GROWTH[game.params.dragonStage];
        speed = Math.min(1, Math.hypot(game.player.vx, game.player.vy) / game.params.jumpMax);
        rate = RATE * (0.4 + 0.6 * speed) * growth.rate;
        while (start <= to.time)
        {
            seed = Math.floor(start / game.params.rules.step) * 1024 + next * 16;
            emit(pool[next], game, from, to, start, speed, growth, seed);
            start += (0.38 + 1.24 * trailNoise(seed + 11)) / rate;
            next = (next + 1) % CAPACITY;
        }
        // Oldest first, so fresh pieces cover the ones they leave behind.
        for (index = 0; index < CAPACITY; index++)
            drawPiece(ctx, atlas, frames, game, pool[(next + index) % CAPACITY], growth.first, to.time, camera_y, flame);
    });
}
