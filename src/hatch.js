import { clamp } from './params.js';
import { hashString, nextRandom } from './rng.js';

const KNOCKS = [0.5, 1.04, 1.48, 1.85];
const BURST = 2.1;
const IDLE = 2.7;

function knockAt(time)
{
    let i;
    let progress;
    let strength;

    for (i = 0; i < KNOCKS.length; i++)
    {
        progress = (time - KNOCKS[i]) / 0.24;
        if (progress < 0 || progress > 1)
            continue;
        strength = (i + 1) / KNOCKS.length;
        if (i % 2)
            strength = -strength;
        return (strength * Math.sin(progress * Math.PI * 2) * (1 - progress));
    }
    return (0);
}

export function hatchStateAt(time, reduced, has_egg)
{
    let fade;
    let cracks;
    let age;
    let t;
    let scale;

    if (reduced || !has_egg)
        return ({ egg: false, scale: 1, halo: 0.7, caption: true });
    if (time < BURST)
    {
        fade = clamp(time / KNOCKS[0], 0, 1);
        cracks = clamp((time - KNOCKS[0]) / (BURST - KNOCKS[0]), 0, 1);
        return ({
            egg: true, fade, cracks, knock: knockAt(time), caption: false,
            scale: 0.92 + 0.08 * fade, halo: 0.65 + 0.15 * Math.sin(time * 6),
        });
    }
    age = time - BURST;
    if (time < IDLE)
    {
        // Ease out past full size, then settle back onto the base of the shell.
        t = age / (IDLE - BURST) - 1;
        scale = 1 + 0.14 * t * t * (2.70158 * t + 1.70158);
        return ({ egg: false, scale, halo: 1, flash: t * t, caption: false });
    }
    t = time - IDLE;
    return ({
        egg: false, scale: 1 + 0.015 * Math.sin(t * 4),
        halo: 0.8 + 0.2 * Math.cos(t * 4), caption: true,
    });
}

export function hatchParticles(id)
{
    let seed;
    let stones;
    let sparkles;
    let i;
    let start;
    let side;
    let angle;
    let speed;

    function random()
    {
        let next;

        next = nextRandom(seed);
        seed = next.state;
        return (next.value);
    }

    seed = hashString(id);
    stones = [];
    sparkles = [];
    for (i = 0; i < 16; i++)
    {
        angle = (i + random()) * Math.PI / 8;
        speed = 125 + random() * 110;
        stones.push({
            start: BURST, life: 0.6, size: 4 + random() * 6,
            x: Math.cos(angle) * 54, y: Math.sin(angle) * 45,
            vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 95,
            spin: random() * 24 - 12,
        });
    }
    for (start of KNOCKS)
    {
        for (i = 0; i < 3; i++)
        {
            side = random() < 0.5 ? -1 : 1;
            stones.push({
                start, life: 0.46, size: 1.6 + random() * 2,
                x: side * 66, y: random() * 48 - 40,
                vx: side * (28 + random() * 60), vy: -random() * 85,
                spin: side * (6 + random() * 10),
            });
        }
    }
    for (i = 0; i < 9; i++)
    {
        angle = (i + random()) * Math.PI * 2 / 9;
        sparkles.push({
            start: BURST + random() * 0.27, size: 3 + random() * 4,
            x: Math.cos(angle) * 93, y: Math.sin(angle) * 75,
        });
    }
    return ({ stones, sparkles });
}
