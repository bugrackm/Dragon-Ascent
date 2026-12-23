import { clamp } from './params.js';

const TURN = 2 * Math.PI;
const IGNITE = 0.25;
export const EXTINGUISH = 0.3;

export function smooth(value)
{
    let t;

    t = clamp(value, 0, 1);
    return (t * t * (3 - 2 * t));
}

export function sample(seed, slot, cycle)
{
    let bits;

    bits = seed ^ Math.imul(slot + 1, 0x9e3779b1) ^ Math.imul(cycle, 0x85ebca6b);
    bits = Math.imul(bits ^ (bits >>> 16), 0x7feb352d);
    bits = Math.imul(bits ^ (bits >>> 15), 0x846ca68b);
    return (((bits ^ (bits >>> 16)) >>> 0) / 4294967296);
}

export function particles(count)
{
    let pool;
    let i;

    pool = [];
    for (i = 0; i < count; i++)
        pool.push({ x: 0, y: 0, size: 0, alpha: 0 });
    return (pool);
}

export function createAura()
{
    let flames;
    let i;

    flames = [];
    for (i = 0; i < 10; i++)
        flames.push({ x: 0, y: 0, rotation: 0, frame: 0, scale: 0 });
    return ({ flames, sparks: particles(6), smoke: particles(4), scale: 0, flash: 0, alpha: 0 });
}

// Sample each lifetime directly so a skipped frame never changes the next spawn.
function stepSparks(aura, age, seed, radius)
{
    let i;
    let spark;
    let phase;
    let cycle;
    let t;
    let angle;
    let distance;

    for (i = 0; i < aura.sparks.length; i++)
    {
        spark = aura.sparks[i];
        phase = age / 0.55 + i / aura.sparks.length;
        cycle = Math.floor(phase);
        t = phase - cycle;
        angle = TURN * sample(seed, i, cycle);
        distance = radius + 26 * t;
        spark.x = Math.cos(angle) * distance;
        spark.y = Math.sin(angle) * distance - 46 * t;
        spark.alpha = aura.alpha * aura.scale * Math.sin(t * Math.PI);
        spark.size = 1.4 + sample(seed + 1, i, cycle);
    }
}

function stepSmoke(smoke, t, seed, radius)
{
    let i;
    let puff;
    let angle;

    for (i = 0; i < smoke.length; i++)
    {
        puff = smoke[i];
        angle = TURN * (i + sample(seed + 1, i, 0)) / smoke.length;
        puff.x = Math.cos(angle) * (radius * 0.72 + t * 12) + Math.sin(angle * 3) * t * 9;
        puff.y = Math.sin(angle) * radius * 0.66 - t * (29 + 26 * sample(seed, i, 0));
        puff.size = 7 + (9 + 12 * sample(seed + 2, i, 0)) * t;
        puff.alpha = 0.75 * 4 * t * (1 - t);
    }
}

export function stepAura(aura, rules, age, remaining, seed)
{
    let radius_x;
    let radius_y;
    let i;
    let flame;
    let phase;
    let angle;
    let fade;

    radius_x = rules.playerWidth / 2 + rules.fireAura;
    radius_y = rules.playerHeight / 2 + rules.fireAura;
    fade = clamp(-remaining / EXTINGUISH, 0, 1);
    aura.alpha = 1 - smooth(fade);
    aura.scale = smooth(age / IGNITE) * aura.alpha;
    aura.flash = 1 - smooth(age / IGNITE);
    for (i = 0; i < aura.flames.length; i++)
    {
        flame = aura.flames[i];
        phase = i * 0.61803398875 % 1;
        angle = i * TURN / aura.flames.length + age * 0.72;
        flame.x = Math.cos(angle) * radius_x;
        flame.y = Math.sin(angle) * radius_y;
        flame.rotation = Math.atan2(flame.y, flame.x) + Math.PI / 2;
        flame.frame = Math.floor(age * 12 + phase * 6) % 6;
        flame.scale = (0.16 + 0.014 * Math.sin(age * 7 + phase * TURN)) * aura.scale;
        flame.x *= aura.scale;
        flame.y *= aura.scale;
    }
    stepSparks(aura, age, seed, radius_y);
    stepSmoke(aura.smoke, fade, seed, radius_x);
}
