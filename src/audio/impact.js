import { bandpass, bell, limit, lowpass, noise, pluck, tone } from './layers.js';
import { pentatonic } from './scale.js';

function click()
{
    return ([
        noise(bandpass(1200, 1050), 0.025, 0.28, { attack: 0.002, hold: 0.01 }),
        tone('sine', 160, 108, 0.096, 0.09, { hold: 0.014 }),
        tone('triangle', 710, 1600, 0.028, 0.05, { attack: 0.002, hold: 0.006 }),
    ]);
}

// A short padded knock: enough body to feel the wall, too brief to sound like a drum.
function knock(force, gain)
{
    return ([
        tone('triangle', 196 + 24 * force, 118, 0.062, 0.2 * gain, { attack: 0.003, hold: 0.008 }),
        tone('sine', 392 + 40 * force, 250, 0.034, 0.07 * gain, { attack: 0.002 }),
        noise(lowpass(900 + 300 * force, 320), 0.026, 0.11 * gain, { attack: 0.002, hold: 0.004 }),
    ]);
}

// The knock carries the string that already sings in the coins and the high leap.
export function wallKick({ speed }, variant)
{
    let force;
    let degree;
    let hz;

    if (variant === 'B')
        return (click());
    force = limit(speed, 0, 1, 0);
    degree = Math.round(2 * force) - 2;
    hz = pentatonic(degree);
    if (variant === 'D')
        return ([...knock(force, 0.8), pluck(hz, 0.012, 0.13, 0.1), pluck(pentatonic(degree + 2), 0.066, 0.17, 0.11)]);
    if (variant === 'E')
        return ([...knock(force, 0.8), bell(hz, 0.01, 0.2, 0.085, 2.01, 0.5), tone('sine', hz / 2, hz / 2, 0.12, 0.05, { start: 0.01, attack: 0.006 })]);
    if (variant === 'F')
        return ([...knock(force, 1.25), noise(lowpass(500, 160, 0.7), 0.075, 0.3, { start: 0.05, attack: 0.008, hold: 0.012 })]);
    return ([...knock(force, 1), pluck(hz, 0.012, 0.17, 0.13)]);
}
