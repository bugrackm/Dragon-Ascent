import { bandpass, bell, limit, lowpass, noise, tone } from './layers.js';
import { pentatonic } from './scale.js';

// A padded body against stone: the triangle falls like a drum skin, its octave carries it on phone speakers.
function thud(force)
{
    return ([
        tone('triangle', 150 + 22 * force, 84, 0.115 + 0.03 * force, 0.3, { attack: 0.003, hold: 0.012 }),
        tone('triangle', 312 + 40 * force, 176, 0.075, 0.12, { attack: 0.002, hold: 0.008 }),
        noise(lowpass(620 + 420 * force, 170), 0.06 + 0.02 * force, 0.3, { attack: 0.002, hold: 0.008 }),
    ]);
}

function pushOff(start, force)
{
    return (noise(lowpass(380, 980 + 260 * force, 0.9), 0.085, 0.15, { start, attack: 0.024, hold: 0.012 }));
}

function click()
{
    return ([
        noise(bandpass(1200, 1050), 0.025, 0.28, { attack: 0.002, hold: 0.01 }),
        tone('sine', 160, 108, 0.096, 0.09, { hold: 0.014 }),
        tone('triangle', 710, 1600, 0.028, 0.05, { attack: 0.002, hold: 0.006 }),
    ]);
}

export function wallKick({ speed }, variant)
{
    let force;
    let layers;
    let hz;

    if (variant === 'B')
        return (click());
    force = limit(speed, 0, 1, 0);
    layers = thud(force);
    if (variant === 'D')
        layers.push(pushOff(0.048, force));
    if (variant === 'E')
    {
        hz = pentatonic(Math.round(-5 + 2 * force));
        layers.push(bell(hz, 0.03, 0.15, 0.1, 2, 0.22));
        layers.push(tone('triangle', hz, hz, 0.12, 0.05, { start: 0.03, attack: 0.006, hold: 0.02 }));
    }
    return (layers);
}
