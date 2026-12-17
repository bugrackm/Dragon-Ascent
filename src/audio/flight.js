import { bandpass, bell, noise, pluck, tone } from './layers.js';
import { minor, pentatonic } from './scale.js';

function lift(wave, from, to, duration, gain)
{
    // Reach most of the interval before the volume falls away.
    return (tone(wave, from, to, duration, gain, {
        attack: 0.004, hold: duration * 0.34,
        pitchDip: { at: duration * 0.42, hz: to * 0.84 },
    }));
}

export function launch(variant)
{
    let layers, root, duration, harmonic;

    root = pentatonic(-4);
    duration = 0.19;
    harmonic = 3;
    if (variant === 'G')
    {
        root = pentatonic(-5);
        duration = 0.15;
        harmonic = 4;
    }
    else if (variant === 'I')
    {
        root = minor(-3);
        duration = 0.23;
    }
    layers = [
        noise(bandpass(3200, 680, 1.1), 0.026, 0.21, { attack: 0.002, hold: 0.003 }),
        lift('sine', 90, root, duration, 0.106),
        lift('triangle', 90 * harmonic, root * harmonic, duration, 0.1),
        tone('triangle', 1350, 320, 0.032, 0.074, { attack: 0.002 }),
        tone('sine', root * 4, root * 6, 0.145, 0.026, { start: duration * 0.6, attack: 0.036 }),
        noise(bandpass(2700, 5400), 0.12, 0.021, { start: duration * 0.6, attack: 0.04 }),
    ];
    if (variant === 'H')
    {
        layers.push(pluck(root * 2, 0.064, 0.126, 0.105));
        layers.push(pluck(pentatonic(4), 0.131, 0.166, 0.118));
    }
    else if (variant === 'I')
        layers.push(bell(root * 4, 0.168, 0.192, 0.054, 2.01, 0.42));
    return (layers);
}

function flap(start, gain)
{
    return ([
        tone('sine', 188, 92, 0.114, gain, { start, attack: 0.012, hold: 0.01 }),
        tone('triangle', 564, 276, 0.082, gain * 0.64, { start, attack: 0.009 }),
        noise(bandpass(1350, 390), 0.085, gain * 1.8, { start, attack: 0.013 }),
    ]);
}

function shimmer(root, steps, spacing, variant)
{
    let layers, hz, start, i;

    layers = [];
    for (i = 0; i < steps.length; i++)
    {
        hz = root * 2 ** (steps[i] / 12);
        start = 0.032 + i * spacing;
        if (variant === 'C')
            layers.push(pluck(hz, start, 0.18, 0.094));
        else if (variant === 'D')
            layers.push(tone('sine', hz * 2.01, hz * 2, 0.14, 0.018, { start, attack: 0.023 }));
        layers.push(bell(hz, start, 0.29, 0.093, 2.02, 0.56));
    }
    return (layers);
}

export function summon(variant)
{
    let root, steps, spacing;

    root = pentatonic(1);
    steps = [0, 4, 7, 12];
    spacing = 0.1;
    if (variant === 'C')
    {
        root = minor(-2);
        steps = [0, 4, 7];
        spacing = 0.12;
    }
    else if (variant === 'E')
    {
        root = pentatonic(-1);
        steps = [0, 4, 7, 12, 16, 19];
        spacing = 0.065;
    }
    return ([
        ...flap(0, 0.089),
        ...flap(2 * spacing, 0.078),
        tone('sine', root * 0.22, root / 4, 0.44, 0.058, { attack: 0.128, hold: 0.042 }),
        tone('triangle', root / 2, root / 2, 0.4, 0.044, { attack: 0.15 }),
        ...shimmer(root, steps, spacing, variant),
    ]);
}
