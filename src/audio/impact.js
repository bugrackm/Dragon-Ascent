import { bandpass, limit, noise, tone } from './layers.js';
import { pentatonic } from './scale.js';

function click()
{
    return ([
        noise(bandpass(1200, 1050), 0.025, 0.28, { attack: 0.002, hold: 0.01 }),
        tone('sine', 160, 108, 0.096, 0.09, { hold: 0.014 }),
        tone('triangle', 710, 1600, 0.028, 0.05, { attack: 0.002, hold: 0.006 }),
    ]);
}

// The small jump's sideways sibling: the same round pop, squeezed first and then let go.
function rebound(hz)
{
    return ([
        tone('sine', hz * 1.12, hz * 0.8, 0.05, 0.13, { attack: 0.004, hold: 0.01 }),
        tone('sine', hz * 0.8, hz * 1.34, 0.095, 0.12, { start: 0.036, attack: 0.008, hold: 0.022 }),
        tone('triangle', hz * 1.6, hz * 2.68, 0.06, 0.022, { start: 0.038, attack: 0.008 }),
    ]);
}

// A wooden bar: one struck note with the short high partial that makes a mallet sound like wood.
function bar(hz, start, gain)
{
    return ([
        tone('sine', hz, hz, 0.12, gain, { start, attack: 0.003, hold: 0.012 }),
        tone('sine', hz * 4, hz * 4, 0.032, gain * 0.3, { start, attack: 0.002 }),
    ]);
}

export function wallKick({ speed }, variant)
{
    let force;
    let degree;

    if (variant === 'B')
        return (click());
    force = limit(speed, 0, 1, 0);
    degree = Math.round(2 * force) - 3;
    if (variant === 'D')
        return (bar(pentatonic(degree), 0, 0.17));
    if (variant === 'E')
        return ([...bar(pentatonic(degree), 0, 0.13), ...bar(pentatonic(degree + 2), 0.058, 0.13)]);
    return (rebound(300 + 80 * force));
}
