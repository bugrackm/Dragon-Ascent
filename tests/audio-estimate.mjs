// Node has no OfflineAudioContext. Approximate the dry path for regression tests.
// The browser page is authoritative for reverb, band limiting and compressor timing.
import { CATALOG } from '../src/audio/catalog.js';
import { createBufferBank } from '../src/audio/buffers.js';
import { DEFAULT_VOLUMES } from '../src/audio/graph.js';
import { measureLoudness } from '../src/audio/loudness.js';
import { recipe } from '../src/audio/recipes.js';
import { rhythmBuffer } from '../src/audio/synth.js';
import { randomSource } from '../src/audio/variants.js';
import { STATES } from '../tools/audio-levels-render.js';

export const RATE = 48000;
const TAU = 2 * Math.PI;
const context = {
    sampleRate: RATE,
    createBuffer(channels, length, rate)
    {
        let samples;

        samples = new Float32Array(length);
        return ({
            duration: length / rate,
            getChannelData()
            {
                return (samples);
            },
        });
    },
};

function sweep(shape, t, duration, peak)
{
    let from, to;

    from = shape.f0;
    to = shape.f1;
    if (peak && t < peak.at)
        return (from * (peak.hz / from) ** (t / peak.at));
    if (peak)
    {
        from = peak.hz;
        t -= peak.at;
        duration -= peak.at;
    }
    return (from * (to / from) ** Math.min(1, t / duration));
}

function biquad(spec, duration)
{
    let y1, y2, x1, x2, q;

    y1 = y2 = x1 = x2 = 0;
    q = spec.type === 'bandpass' ? spec.q : 10 ** (spec.q / 20);
    return (function process(x, t, lfo)
    {
        let w, alpha, cos, y;

        w = TAU * (sweep(spec, t, duration, spec.peak) + lfo) / RATE;
        alpha = Math.sin(w) / (2 * q);
        cos = Math.cos(w);
        if (spec.type === 'bandpass')
            y = alpha * (x - x2);
        else if (spec.type === 'lowpass')
            y = (1 - cos) * (x + 2 * x1 + x2) / 2;
        else
            y = (1 + cos) * (x - 2 * x1 + x2) / 2;
        y = (y + 2 * cos * y1 - (1 - alpha) * y2) / (1 + alpha);
        x2 = x1;
        x1 = x;
        y2 = y1;
        y1 = y;
        return (y);
    });
}

function oscillator(spec)
{
    let phase, mod, hz, depth, value;

    phase = 0;
    mod = 0;
    return (function sample(t, detune)
    {
        hz = sweep(spec, t, spec.dur, spec.pitchDip) * 2 ** (detune / 1200);
        if (spec.fm)
        {
            depth = spec.f0 * spec.fm.ratio * spec.fm.index;
            hz += Math.sin(mod) * depth * (0.01 / depth) ** (t / spec.dur);
            mod += TAU * sweep(spec, t, spec.dur) * spec.fm.ratio / RATE;
        }
        value = Math.sin(phase);
        if (spec.wave === 'triangle')
            value = 2 / Math.PI * Math.asin(value);
        else if (spec.wave === 'sawtooth')
            value = 1.696 * (phase / TAU - Math.round(phase / TAU));
        else if (spec.wave === 'square')
            value = 0.848 * Math.sign(value);
        phase += TAU * hz / RATE;
        return (value);
    });
}

function envelope(spec, t)
{
    let attack, release, weight;

    attack = spec.attack ?? (spec.kind === 'tone' ? 0.005 : 0.004);
    release = spec.dur - attack - (spec.hold ?? 0);
    weight = Math.min(1, t / attack, (spec.dur - t) / release);
    if (spec.linear)
        return (spec.gain * weight);
    return (spec.gain * (0.0001 / spec.gain) ** (1 - weight));
}

function mix(output, layer, loop, bank, rng)
{
    let source, data, offset, rhythm, shift, filter, sustained;
    let i, start, count, t, lfo, value, gain, modulation;

    sustained = loop && !layer.once;
    start = Math.round(layer.start * RATE);
    count = sustained ? output.length - start : Math.round(RATE * layer.dur);
    if (layer.kind === 'tone')
        source = oscillator(layer);
    else
    {
        data = bank(layer.kind, layer.hz).getChannelData(0);
        offset = 0;
        if (layer.kind === 'noise')
            offset = Math.round(rng() * (data.length - (layer.once ? count : 0)));
    }
    if (layer.filter)
        filter = biquad(layer.filter, layer.dur);
    if (layer.rhythm)
    {
        rhythm = rhythmBuffer(context, layer.rhythm, layer.gain, rng).getChannelData(0);
        shift = layer.rhythm.type === 'heartbeat' ? 0 : Math.round(rng() * rhythm.length);
    }
    modulation = layer.lfo;
    for (i = 0; i < count; i++)
    {
        t = i / RATE;
        lfo = 0;
        if (modulation)
            lfo = modulation.depth * 2 / Math.PI * Math.asin(Math.sin(TAU * t * modulation.rate));
        if (source)
            value = source(t, modulation?.target === 'detune' ? lfo : 0);
        else
            value = data[(i + offset) % data.length];
        if (filter)
            value = filter(value, t, modulation?.target === 'cutoff' ? lfo : 0);
        if (layer.saturate)
            value = Math.tanh(1.65 * Math.max(-1, Math.min(1, value))) / Math.tanh(1.65);
        gain = sustained ? layer.gain : envelope(layer, t);
        if (rhythm)
            gain = rhythm[(i + shift) % rhythm.length];
        if (modulation?.target === 'gain')
            gain += lfo;
        output[start + i] += value * gain;
    }
}

// Approximate the -8 dB knee, 20:1 ratio, makeup gain and 6 ms lookahead.
function compress(samples, level)
{
    let detector, gain, i, amplitude, target, sample, bend, dest;
    let desired, difference, attack, release, reduction, recovery;

    detector = 1;
    reduction = 0;
    gain = 1;
    for (i = 0; i < samples.length; i++)
    {
        if (i % 32 === 0)
        {
            desired = 2 / Math.PI * Math.asin(detector);
            difference = 20 * Math.log10(gain / desired);
            if (difference < 0)
            {
                reduction = 0;
                recovery = Math.max(0, 1 + difference / 12);
                release = 10 ** (0.25 / (0.2 * RATE * (0.09 + 0.89 * recovery ** 2.6)));
            }
            else
            {
                reduction = Math.max(0.5, reduction, difference);
                attack = 1 - (0.25 / reduction) ** (1 / (0.002 * RATE));
            }
        }
        amplitude = Math.abs(samples[i] * level);
        target = 1;
        if (amplitude > 0.631)
            target = 0.4662 * (amplitude / 0.631) ** 0.05 / amplitude;
        else if (amplitude > 0.3981)
            target = (0.3981 + (1 - Math.exp(-14.15 * (amplitude - 0.3981))) / 14.15) / amplitude;
        if (target < detector)
            detector = target;
        else
            detector += (target - detector) * (10 ** (Math.max(2, -20 * Math.log10(target)) / 2400) - 1);
        if (difference < 0)
            gain = Math.min(1, gain * release);
        else
            gain += (desired - gain) * attack;
        dest = i - 288;
        if (dest < 0)
            continue;
        sample = samples[dest] * level * Math.sin(gain * Math.PI / 2) * 1.5591;
        bend = Math.min(0.14, Math.max(0, Math.abs(sample) - 0.76));
        samples[dest] = Math.sign(sample) * (Math.min(0.76, Math.abs(sample)) + bend - bend * bend / 0.28);
    }
    samples.fill(0, samples.length - 288);
}

export function renderDry(name, variant)
{
    let sound, rng, bank, samples, level;

    sound = CATALOG[name];
    rng = randomSource(1234);
    bank = createBufferBank(context, rng);
    samples = new Float32Array(RATE * 3);
    for (const layer of recipe(name, STATES[name], variant))
        mix(samples, layer, sound.loop, bank, rng);
    level = DEFAULT_VOLUMES.master * DEFAULT_VOLUMES.sfx * 10 ** (sound.variants[variant] / 20);
    compress(samples, level);
    return (samples);
}

export function estimate(name, variant)
{
    let samples;

    samples = renderDry(name, variant);
    return (measureLoudness([samples], RATE));
}
