import { particles, sample, smooth } from './fire-motion.js';
import { clamp } from './params.js';

const SHAPES = 6;
const FRONT = 17;
const DEEP = 13;
// Longer than the slowest spark's life, so every spark on screen was born after ignition.
export const FIRE_RISE_TIME = 2.4;

// Flames catch one after another; each one licks slightly past its height before settling.
export function flameRise(age, phase)
{
    let t;

    t = clamp((age - 0.25 - phase * 0.96) / 1.15, 0, 1) - 1;
    return (Math.max(0, 1 + 2.2 * t * t * t + 1.2 * t * t));
}

export function fireBedRise(age)
{
    return (smooth(age / 1.4));
}

// Kor lunges when it catches the dragon, then settles lower behind the result.
export function deathSurge(seconds)
{
    let rise;

    if (!(seconds > 0))
        return (0);
    rise = 1 - (1 - clamp(seconds / 0.34, 0, 1)) ** 3;
    return (165 * rise - 55 * smooth((seconds - 0.3) / 0.7));
}

export function fireIntensity(danger, hurry)
{
    if (hurry)
        return (1);
    return (clamp((danger - 0.45) / 0.45, 0, 1));
}

function tongueRow(width, count, row)
{
    let tongues;
    let i;

    tongues = [];
    for (i = 0; i < count; i++)
        tongues.push({
            home: (i + 0.5) * width / count, phase: sample(51, i, row), life: 1.05 + 0.5 * sample(17, i, row), row,
            x: 0, lift: 0, height: 0, squeeze: 1, sway: 0, alpha: 0, shape: 0, flip: 1,
        });
    return (tongues);
}

export function createKor(width)
{
    return ({
        width, front: tongueRow(width, FRONT, 0), deep: tongueRow(width, DEEP, 1),
        sparks: particles(24), time: 0, clock: 0, ramp: 0, intensity: 0,
    });
}

// A tongue is born in the bed, stretches, sways, then tears off and burns out above it.
function stepTongue(tongue, slot, kor, seed, age)
{
    let phase;
    let cycle;
    let t;
    let loose;
    let size;

    phase = kor.clock / tongue.life + tongue.phase;
    cycle = Math.floor(phase);
    t = phase - cycle;
    slot += tongue.row * 40;
    size = 60 + 30 * sample(seed + 1, slot, cycle);
    if (tongue.row)
        size = 70 + 26 * sample(seed + 1, slot, cycle);
    loose = clamp((t - 0.52) / 0.48, 0, 1);
    tongue.x = tongue.home + 34 * (sample(seed, slot, cycle) - 0.5);
    tongue.height = size * (0.34 + 0.66 * smooth(t / 0.55) + 0.16 * loose);
    tongue.height *= (1 + 0.24 * kor.intensity) * flameRise(age, tongue.phase);
    tongue.lift = 22 * loose * loose;
    tongue.squeeze = 1 - 0.3 * loose;
    tongue.sway = 0.17 * Math.sin(kor.clock * 3.1 + slot * 1.9) + 0.1 * Math.sin(kor.clock * 1.3 + slot);
    tongue.alpha = smooth(t / 0.2) * (1 - smooth((t - 0.6) / 0.4));
    tongue.shape = Math.floor(sample(seed + 2, slot, cycle) * SHAPES);
    tongue.flip = 1;
    if (sample(seed + 3, slot, cycle) < 0.5)
        tongue.flip = -1;
}

function stepSparks(kor, seed, age)
{
    let i;
    let spark;
    let phase;
    let cycle;
    let t;
    let drift;

    for (i = 0; i < kor.sparks.length; i++)
    {
        spark = kor.sparks[i];
        phase = kor.clock * (0.58 + i % 5 * 0.09) + i * 0.618;
        cycle = Math.floor(phase);
        t = phase - cycle;
        drift = Math.sin(5 * t + i * 2.4) * 11;
        spark.x = (i % 12 + sample(seed, i, cycle)) * kor.width / 12 + drift;
        spark.y = -24 - t * (95 + 49 * sample(seed + 1, i, cycle) + 26 * kor.intensity);
        spark.size = 1.4 + sample(seed + 2, i, cycle) * 1.5;
        spark.alpha = Math.sin(Math.PI * t);
        if (i >= 12)
            spark.alpha *= kor.intensity;
        if (age < FIRE_RISE_TIME && cycle === Math.floor(i * 0.618))
            spark.alpha = 0;
    }
}

export function stepKor(kor, time, danger, hurry, seed, age = Infinity)
{
    let dt;
    let delta;
    let i;

    if (time < kor.time)
    {
        kor.time = 0;
        kor.clock = 0;
        kor.ramp = 0;
    }
    dt = time - kor.time;
    delta = fireIntensity(danger, hurry) - kor.ramp;
    kor.ramp += clamp(delta, -dt / 0.45, dt / 0.3);
    kor.intensity = smooth(kor.ramp);
    // Integrate speed instead of rescaling elapsed time when the warning changes.
    kor.clock += dt * (1 + kor.intensity * 0.55);
    kor.time = time;
    for (i = 0; i < kor.front.length; i++)
        stepTongue(kor.front[i], i, kor, seed, age);
    for (i = 0; i < kor.deep.length; i++)
        stepTongue(kor.deep[i], i, kor, seed, age);
    stepSparks(kor, seed, age);
}
