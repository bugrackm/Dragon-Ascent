import { hashString, nextRandom } from '../rng.js';

export const SUN = Object.freeze({ x: 0.46, y: 0.32 });
const GLOW = { x: 0.24, y: 0.845 };
const TAU = Math.PI * 2;
const EMBERS = 32;
const STARS = 16;
const MOTES = 20;

export function createMenuParticles(theme, seed)
{
    let state;
    let dark;
    let pool;
    let count;
    let i;
    let kind;
    let x;
    let y;

    function random()
    {
        let next;

        next = nextRandom(state);
        state = next.state;
        return (next.value);
    }

    state = hashString(seed);
    dark = theme === 'dark';
    pool = [];
    count = dark ? EMBERS + STARS : MOTES;
    for (i = 0; i < count; i++)
    {
        if (dark && i >= EMBERS)
        {
            kind = 'star';
            x = (i - EMBERS + random()) / STARS;
            y = 0.015 + random() * 0.30;
        }
        else if (dark)
        {
            kind = 'ember';
            x = GLOW.x + (random() - 0.5) * 0.06;
            y = GLOW.y + (random() - 0.5) * 0.035;
        }
        else
        {
            kind = 'mote';
            x = SUN.x + (random() - 0.5) * 0.45;
            y = SUN.y + random() * 0.24;
        }
        pool.push({
            kind, origin: x, start: y, phase: random(), period: 5 + random() * 5,
            spread: random() * 0.16 + 0.015, lift: 0.27 + random() * 0.23,
            radius: 1.2 + random() * 2.5, x: 0, y: 0, size: 0, alpha: 0, age: 0,
        });
    }
    return (pool);
}

// Stagger looping trajectories so recycling a particle needs no new random samples.
export function stepMenuParticles(pool, view, time)
{
    let i;
    let point;
    let age;
    let sway;

    for (i = 0; i < pool.length; i++)
    {
        point = pool[i];
        age = (point.phase + time / point.period) % 1;
        point.age = age;
        point.size = point.radius;
        if (point.kind === 'star')
        {
            point.x = point.origin * view.width;
            point.y = point.start * view.height;
            point.alpha = 0.52 + 0.45 * Math.sin(age * TAU * 3);
            continue;
        }
        sway = Math.sin(time * 1.7 + point.phase * TAU) * 0.017;
        point.alpha = Math.sin(age * Math.PI);
        if (point.kind === 'ember')
        {
            point.x = view.left + (point.origin + point.spread * age + sway) * view.w;
            point.y = view.top + (point.start - point.lift * age) * view.h;
            point.size *= 1.25 - age * 0.6;
        }
        else
        {
            point.x = view.left + (point.origin + sway + 0.055 * age) * view.w;
            point.y = view.top + (point.start - 0.19 * age) * view.h;
        }
    }
}
