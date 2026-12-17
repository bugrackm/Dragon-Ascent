import { pentatonic } from './scale.js';
import { launch, summon } from './flight.js';
import { bandpass, bell, limit, lowpass, noise, pluck, tone } from './layers.js';

function flap(start, gain)
{
    return (noise(lowpass(500, 160, 0.7), 0.07, gain, { start, attack: 0.004, hold: 0.012 }));
}

function wingBeat(start, gain)
{
    return (noise(bandpass(600, 1800, 1.1), 0.095, gain, { start, attack: 0.012, hold: 0.026 }));
}

function jump({ speed }, variant)
{
    let layers, hz;

    if (variant === 'D')
    {
        hz = 420 + 70 * limit(speed, 0, 1);
        return ([
            tone('sine', hz, hz * 1.12, 0.068, 0.115, { attack: 0.009, hold: 0.009 }),
            tone('triangle', hz * 2, hz * 2.16, 0.041, 0.02, { attack: 0.01 }),
        ]);
    }
    if (variant === 'E')
    {
        hz = pentatonic(1);
        return ([
            noise(bandpass(620, 2600, 1.15), 0.086, 0.155, { attack: 0.021, hold: 0.012 }),
            bell(hz, 0.024, 0.069, 0.052, 2.01, 0.25),
        ]);
    }
    if (variant === 'F')
    {
        return ([
            noise(bandpass(950, 490, 0.85), 0.076, 0.18, { attack: 0.009, hold: 0.015 }),
            tone('sine', 188, 112, 0.062, 0.083, { attack: 0.009, hold: 0.012 }),
        ]);
    }
    layers = [wingBeat(0, 0.23), flap(0.004, 0.14)];
    if (variant === 'C')
    {
        hz = 310 + 190 * limit(speed, 0, 1);
        layers.push(tone('triangle', hz, hz * 1.35, 0.073, 0.0082, { start: 0.012, hold: 0.012 }));
    }
    return (layers);
}

function downstroke(start, gain)
{
    return ([
        noise(lowpass(780, 180), 0.074, gain * 0.55, { start, attack: 0.009, hold: 0.014 }),
        tone('sine', 116, 84, 0.082, gain * 0.096, { start, attack: 0.007, hold: 0.012 }),
        noise(bandpass(2400, 720, 1.2), 0.021, gain * 0.16, { start, attack: 0.002 }),
        // Carry the pulse on speakers that lose the fundamental.
        tone('triangle', 348, 252, 0.052, gain * 0.061, { start, attack: 0.005 }),
    ]);
}

function ruffle(start, hz, gain)
{
    return ([
        noise(bandpass(hz, 380, 1.3), 0.054, gain, { start, attack: 0.005, hold: 0.008 }),
        noise(lowpass(670, 240), 0.048, gain * 0.8, { start, attack: 0.009 }),
    ]);
}

function jumpBig(state, variant)
{
    let layers;

    if (variant === 'G' || variant === 'H' || variant === 'I')
        return (launch(variant));
    if (variant === 'D')
    {
        return ([
            ...downstroke(0, 0.86),
            ...downstroke(0.07, 1),
            noise(bandpass(1200, 480), 0.14, 0.09, { start: 0.124, attack: 0.022 }),
        ]);
    }
    if (variant === 'E')
    {
        return ([
            ...downstroke(0, 1.3),
            noise(bandpass(430, 2900, 1.25), 0.25, 0.22, { start: 0.028, attack: 0.084, hold: 0.035 }),
        ]);
    }
    if (variant === 'F')
    {
        return ([
            tone('sine', 145, 86, 0.132, 0.115, { attack: 0.006, hold: 0.018 }),
            ...ruffle(0, 1400, 0.4),
            ...ruffle(0.051, 1850, 0.31),
            ...ruffle(0.094, 1150, 0.26),
        ]);
    }
    layers = [
        wingBeat(0, 0.26), flap(0, 0.26),
        wingBeat(0.07, 0.32), flap(0.07, 0.32),
        tone('sawtooth', 300, 600, 0.2, 0.036, { attack: 0.025, hold: 0.088, filter: lowpass(700, 1600) }),
    ];
    if (variant === 'C')
        layers.push(bell(1320, 0.086, 0.19, 0.014, 2.03, 0.6));
    return (layers);
}

function coin({ streak }, variant)
{
    let hz;

    hz = pentatonic(Math.floor(limit(streak, 1, 8)) - 1);
    if (variant === 'C')
        return ([bell(hz, 0, 0.14, 0.075), pluck(hz, 0, 0.18, 0.055)]);
    return ([pluck(hz, 0, 0.18, 0.16)]);
}

function milestone(state, variant)
{
    let layers, hz, start, i;
    const degrees = [0, 1, 3, 5];

    layers = [];
    for (i = 0; i < degrees.length; i++)
    {
        hz = pentatonic(degrees[i]);
        start = i * 0.095;
        layers.push(pluck(hz, start, 0.29, 0.095));
        layers.push({ ...bell(hz, start, 0.32, 0.11, 2.01, 0.55), hold: 0.044 });
    }
    if (variant === 'C')
    {
        for (const degree of [-5, -2, 1])
        {
            hz = pentatonic(degree);
            layers.push(tone('triangle', hz, hz, 0.66, 0.038, { attack: 0.16, hold: 0.2 }));
        }
    }
    return (layers);
}

function death(state, variant)
{
    let layers;

    layers = [
        tone('sawtooth', 400, 80, 0.7, 0.115, {
            attack: 0.025, hold: 0.24, filter: lowpass(1900, 410), saturate: true,
        }),
        noise(bandpass(1450, 540), 0.23, 0.25, { attack: 0.012, hold: 0.044 }),
    ];
    if (variant === 'C')
    {
        layers.push(tone('sine', 165, 59, 0.35, 0.13, { hold: 0.05 }));
        layers.push({ ...bell(880, 0.052, 0.27, 0.062), f1: 330 });
    }
    return (layers);
}

function pickup(state, variant)
{
    let layers, hz, i;
    const triad = [0, 4, 7];

    layers = [];
    for (i = 0; i < triad.length; i++)
    {
        hz = 440 * 2 ** (triad[i] / 12);
        if (variant === 'C')
            layers.push(pluck(hz, i * 0.058, 0.15, 0.15));
        else
            layers.push(bell(hz, i * 0.058, 0.15, 0.093, 3.01, 0.48));
    }
    layers.push(noise(bandpass(2500, 5200), 0.14, 0.042, { start: 0.11, attack: 0.03 }));
    return (layers);
}

function wallKick()
{
    return ([
        noise(bandpass(1200, 1050), 0.025, 0.28, { attack: 0.002, hold: 0.01 }),
        tone('sine', 160, 108, 0.096, 0.09, { hold: 0.014 }),
        tone('triangle', 710, 1600, 0.028, 0.05, { attack: 0.002, hold: 0.006 }),
    ]);
}

function spring()
{
    return ([
        { ...bell(220, 0, 0.22, 0.11, 1.5, 1.1), f1: 520, hold: 0.16, linear: true },
        bell(1040, 0.156, 0.104, 0.059, 2.73),
    ]);
}

function wings(state, variant)
{
    if (variant !== 'B')
        return (summon(variant));
    return ([
        flap(0, 0.52),
        noise(bandpass(520, 2100), 0.21, 0.28, { attack: 0.026, hold: 0.056 }),
    ]);
}

function dash({ direction })
{
    let pan;

    pan = 0.6 * limit(direction, -1, 1, 0);
    return ([noise(bandpass(650, 2900, 1), 0.16, pan ? 0.45 : 0.32, { attack: 0.019, hold: 0.056, pan })]);
}

function fireBreath(state, variant)
{
    if (variant === 'C')
    {
        return ([
            noise(lowpass(480, 480, 0.7), 2, 0.135, {
                lfo: { target: 'gain', rate: 1.35, depth: 0.023 }, role: 'flame_rumble',
            }),
            noise(bandpass(1060, 1060, 0.9), 2, 0.16, {
                rhythm: { type: 'crackle', minInterval: 0.07, maxInterval: 0.19 }, role: 'soft_crackle',
            }),
            noise(bandpass(2920, 2920, 1.15), 2, 0.093, {
                rhythm: { type: 'crackle', minInterval: 0.12, maxInterval: 0.31 }, role: 'ember_crackle',
            }),
            noise(bandpass(640, 640, 0.8), 2, 0.026, {
                lfo: { target: 'cutoff', rate: 3.1, depth: 150 }, role: 'flame_flicker',
            }),
        ]);
    }
    return ([
        noise(lowpass(400, 400, 0.7), 2, 0.22, {
            lfo: { target: 'cutoff', rate: 0.32, depth: 90 }, role: 'flame_rumble',
        }),
        noise(bandpass(1750, 2350, 0.85), 2, 0.125, {
            rhythm: { type: 'crackle', minInterval: 0.092, maxInterval: 0.32 }, role: 'soft_crackle',
        }),
    ]);
}

function enemyBump()
{
    return ([
        tone('sine', 140, 92, 0.15, 0.12, { hold: 0.027 }),
        noise(bandpass(900), 0.06, 0.24, { hold: 0.022 }),
        tone('sawtooth', 600, 300, 0.135, 0.1, { filter: lowpass(1700, 740), start: 0.023, hold: 0.053 }),
    ]);
}

function crumble()
{
    let layers, hz, i;

    layers = [noise(lowpass(360, 150), 0.23, 0.21, { hold: 0.053 })];
    for (i = 0; i < 5; i++)
    {
        hz = i % 2 === 0 ? 2000 : 800;
        layers.push(noise(bandpass(hz, hz * 0.7, 1.2), 0.047, 0.22 * 0.84 ** i,
            { start: i * 0.03, attack: 0.002, hold: 0.008 }));
    }
    return (layers);
}

function vanishWarn()
{
    return ([bell(1320, 0, 0.077, 0.046, 5.1, 0.23), bell(1568, 0.091, 0.08, 0.04, 5.1, 0.23)]);
}

function speedUp()
{
    let layers, hz, start;

    layers = [tone('sine', 175, 75, 0.18, 0.14, { hold: 0.036 })];
    start = 0.025;
    for (hz of [440, pentatonic(3)])
    {
        layers.push(tone('sawtooth', hz, hz, 0.25, 0.12, {
            start, attack: 0.023, hold: 0.139, filter: lowpass(1400, 900),
            lfo: { target: 'detune', rate: 5, depth: 10 },
        }));
        start += 0.225;
    }
    return (layers);
}

function danger()
{
    let rhythm;

    rhythm = { type: 'heartbeat', bpm: 100, secondBeat: 0.155 };
    return ([
        tone('sine', 115, 115, 0.6, 0.175, { rhythm, role: 'heartbeat' }),
        tone('sine', 510, 510, 0.6, 0.103, { rhythm: { ...rhythm, click: true } }),
        noise(bandpass(930, 930, 1.1), 0.6, 0.17, { rhythm: { ...rhythm, click: true } }),
    ]);
}

function uiTap()
{
    return ([pluck(1200, 0, 0.047, 0.16)]);
}

function uiStart()
{
    return ([
        noise(bandpass(470, 1920), 0.148, 0.18, { attack: 0.021, hold: 0.035 }),
        bell(440, 0.04, 0.15, 0.092), bell(pentatonic(3), 0.124, 0.19, 0.085),
    ]);
}

export const candidates = {
    jump, jump_big: jumpBig, coin, milestone, death, pickup,
    wall_kick: wallKick, spring, wings, dash, fire_breath: fireBreath,
    enemy_bump: enemyBump, crumble, vanish_warn: vanishWarn, speed_up: speedUp,
    danger, ui_tap: uiTap, ui_start: uiStart,
};
