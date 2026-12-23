import { clamp } from './params.js';

const TURN = 2 * Math.PI;
const IGNITE = 0.25;
export const EXTINGUISH = 0.3;
const SPACING = 22.5;
const TONGUE_TIME = 0.6;
// Longer than the slowest spark's life, so every spark on screen was born after ignition.
export const FIRE_RISE_TIME = 2.4;

function smooth(value)
{
    let t;

    t = clamp(value, 0, 1);
    return (t * t * (3 - 2 * t));
}

function sample(seed, slot, cycle)
{
    let bits;

    bits = seed ^ Math.imul(slot + 1, 0x9e3779b1) ^ Math.imul(cycle, 0x85ebca6b);
    bits = Math.imul(bits ^ (bits >>> 16), 0x7feb352d);
    bits = Math.imul(bits ^ (bits >>> 15), 0x846ca68b);
    return (((bits ^ (bits >>> 16)) >>> 0) / 4294967296);
}

function particles(count)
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

export function fireLayout(width, back)
{
    let flames;
    let i;
    let x;
    let row;
    let size;
    let phase;

    flames = [];
    row = 0;
    if (back)
        row = 1;
    for (i = 0; i <= Math.ceil(width / SPACING) + row; i++)
    {
        x = (i - row * 0.5) * SPACING;
        size = sample(17, i, row);
        phase = sample(51, i, row) * 6;
        if (back)
            flames.push({ left: x - 26, width: 52, height: 52 + size * 16, phase });
        else
            flames.push({ left: x - 21, width: 42, height: 39 + size * 19, phase });
    }
    return (flames);
}

// Flames catch one after another; each one licks slightly past its height before settling.
export function flameRise(age, phase)
{
    let t;

    t = clamp((age - 0.25 - phase * 0.16) / 1.15, 0, 1) - 1;
    return (Math.max(0, 1 + 2.2 * t * t * t + 1.2 * t * t));
}

export function fireBedRise(age)
{
    return (smooth(age / 1.4));
}

export function fireFrameIndex(time, phase)
{
    return (Math.floor(time / 0.08 + phase) % 6);
}

export function fireIntensity(danger, hurry)
{
    if (hurry)
        return (1);
    return (clamp((danger - 0.45) / 0.45, 0, 1));
}

export function createEmber(width)
{
    let tongues;
    let i;

    tongues = [];
    for (i = 0; i < 4; i++)
        tongues.push({ x: 0, height: 0, alpha: 0, frame: 0 });
    return ({
        width, front: fireLayout(width, false), back: fireLayout(width, true),
        tongues, sparks: particles(24), time: 0, clock: 0, ramp: 0, intensity: 0,
    });
}

function stepTongues(ember, seed, age)
{
    let i;
    let tongue;
    let phase;
    let cycle;
    let rise;

    for (i = 0; i < ember.tongues.length; i++)
    {
        tongue = ember.tongues[i];
        phase = ember.time / TONGUE_TIME + (i % 2) * 0.5;
        if (i >= 2)
            phase += 0.25;
        cycle = Math.floor(phase);
        rise = Math.sin(Math.PI * (phase - cycle));
        tongue.x = 20 + (ember.width - 40) * sample(seed, i, cycle);
        tongue.height = 44 * (1 + rise * 0.8) * (1 + 0.24 * ember.intensity);
        tongue.frame = fireFrameIndex(ember.clock, i * 1.7);
        tongue.alpha = smooth(rise) * smooth((age - 1.4) / 0.8);
        if (i >= 2)
            tongue.alpha *= ember.intensity;
    }
}

function stepEmbers(ember, seed, age)
{
    let i;
    let spark;
    let phase;
    let cycle;
    let t;
    let drift;

    for (i = 0; i < ember.sparks.length; i++)
    {
        spark = ember.sparks[i];
        phase = ember.clock * (0.58 + i % 5 * 0.09) + i * 0.618;
        cycle = Math.floor(phase);
        t = phase - cycle;
        drift = Math.sin(5 * t + i * 2.4) * 11;
        spark.x = (i % 12 + sample(seed, i, cycle)) * ember.width / 12 + drift;
        spark.y = -24 - t * (75 + 39 * sample(seed + 1, i, cycle) + 26 * ember.intensity);
        spark.size = 1.4 + sample(seed + 2, i, cycle) * 1.5;
        spark.alpha = Math.sin(Math.PI * t);
        if (i >= 12)
            spark.alpha *= ember.intensity;
        if (age < FIRE_RISE_TIME && cycle === Math.floor(i * 0.618))
            spark.alpha = 0;
    }
}

export function stepEmber(ember, time, danger, hurry, seed, age = Infinity)
{
    let dt;
    let target;
    let delta;

    if (time < ember.time)
    {
        ember.time = 0;
        ember.clock = 0;
        ember.ramp = 0;
    }
    dt = time - ember.time;
    target = fireIntensity(danger, hurry);
    delta = target - ember.ramp;
    ember.ramp += clamp(delta, -dt / 0.45, dt / 0.3);
    ember.intensity = smooth(ember.ramp);
    // Integrate speed instead of rescaling elapsed time when the warning changes.
    ember.clock += dt * (1 + ember.intensity * 0.55);
    ember.time = time;
    stepTongues(ember, seed, age);
    stepEmbers(ember, seed, age);
}
