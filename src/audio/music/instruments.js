export const SENDS = { pad: 0.35, melody: 0.25, counter: 0.25, arp: 0.2 };

function fm(ratio, index, decay, release, gain)
{
    return ({ wave: 'sine', ratio, index, decay, attack: 0.008, release, gain });
}

export const PATCHES = {
    pad: {
        wave: 'triangle', second: 'sawtooth', detune: 6, blend: 0.38,
        cutoff: 1900, attack: 0.6, release: 0.8, gain: 0.102,
    },
    strings: {
        wave: 'sawtooth', second: 'sawtooth', detune: 8, blend: 0.8,
        cutoff: 1600, attack: 0.72, release: 0.9, gain: 0.085,
    },
    bass: {
        wave: 'sine', second: 'triangle', detune: 0, blend: 0.32,
        cutoff: 600, attack: 0.018, release: 0.065, gain: 0.133,
    },
    pluck: { attack: 0.002, release: 0.08, gain: 0.35 },
    bell: fm(3.5, 0.65, 0.5, 0.62, 0.2),
    celesta: fm(6, 0.28, 0.32, 0.39, 0.19),
    flute: {
        wave: 'sine', vibrato: 11, delay: 0.2, breath: 0.13,
        attack: 0.065, release: 0.12, gain: 0.114,
    },
    horn: { wave: 'sawtooth', vibrato: 6, cutoff: 1550, attack: 0.16, release: 0.19, gain: 0.144 },
    choir: { wave: 'sawtooth', formants: [800, 1150], attack: 0.58, release: 0.82, gain: 0.158 },
    glass: fm(5.1, 0.37, 0.18, 0.22, 0.2),
    metal: fm(1.41, 0.87, 0.28, 0.28, 0.14),
    piano: { ...fm(1, 1.45, 0.13, 0.34, 0.135), second: 'sine', detune: 4, blend: 0.35 },
    kick: { sweep: [120, 45], attack: 0.004, duration: 0.29, gain: 0.235 },
    hat: { noise: 'highpass', cutoff: 7100, attack: 0.002, duration: 0.082, gain: 0.067 },
    openHat: { noise: 'highpass', cutoff: 6200, attack: 0.002, duration: 0.34, gain: 0.076 },
    clap: { noise: 'bandpass', cutoff: 1550, attack: 0.002, duration: 0.145, gain: 0.19 },
    tom: { sweep: [180, 90], attack: 0.006, duration: 0.28, gain: 0.19 },
};

const SWELL = { ...PATCHES.strings, attack: 1.55, release: 1.25, bounded: true };
const DRONE = { ...PATCHES.bass, attack: 0.12, release: 3.2, bounded: true };
const DARK = { ...PATCHES.pad, cutoff: 1200 };
const AIR = { ...PATCHES.pad, wave: 'sine', second: 'triangle', blend: 0.18 };

export function patchFor(instrument, zone)
{
    if (instrument === 'swell')
        return (SWELL);
    if (instrument === 'drone')
        return (DRONE);
    if (instrument === 'pad' && zone === 'storm')
        return (DARK);
    if (instrument === 'pad' && zone === 'space')
        return (AIR);
    return (PATCHES[instrument]);
}
