import { randomSource } from './variants.js';

export function impulseResponse(rate, seconds, seed)
{
    let random, channels, samples, i, age, alpha, tail, energy, scale;

    random = randomSource(seed);
    channels = [];
    for (let side = 0; side < 2; side++)
    {
        samples = new Float32Array(Math.round(rate * seconds));
        tail = 0;
        energy = 0;
        for (i = Math.round(0.012 * rate); i < samples.length; i++)
        {
            age = i / samples.length;
            alpha = 1 - Math.exp(-2 * Math.PI * (700 + 6400 * Math.exp(-5 * age)) / rate);
            tail += alpha * (2 * random() - 1 - tail);
            samples[i] = tail * Math.exp(-7 * age);
            energy += samples[i] * samples[i];
        }
        // Explicit energy per channel keeps the send consistent across device rates.
        scale = 0.55 / Math.sqrt(energy || 1);
        for (i = 0; i < samples.length; i++)
            samples[i] *= scale;
        channels.push(samples);
    }
    return (channels);
}

export function saturationCurve(drive)
{
    let curve, i, x;

    curve = new Float32Array(1025);
    for (i = 0; i < curve.length; i++)
    {
        x = 2 * i / (curve.length - 1) - 1;
        curve[i] = Math.tanh(drive * x) / Math.tanh(drive);
    }
    return (curve);
}

// Karplus–Strong with a fractional delay and a two-tap damping filter.
export function pluckSamples(rate, hz)
{
    let samples, random, period, delay, fraction, loss, sum, peak, i, tap, previous, alpha;

    samples = new Float32Array(Math.ceil(rate * 0.4));
    random = randomSource(713);
    period = rate / hz;
    delay = Math.floor(period - 0.5);
    fraction = period - 0.5 - delay;
    loss = Math.exp(-19 / hz);
    sum = 0;
    for (i = 0; i < delay; i++)
    {
        samples[i] = 2 * random() - 1;
        sum += samples[i];
    }
    for (i = 0; i < delay; i++)
        samples[i] -= sum / delay;
    previous = samples[delay - 1];
    for (i = delay; i < samples.length; i++)
    {
        tap = samples[i - delay] * (1 - fraction) + (samples[i - delay - 1] ?? 0) * fraction;
        samples[i] = loss * (tap + previous) / 2;
        previous = tap;
    }
    // Round the initial pick and balance the different string lengths.
    alpha = 1 - Math.exp(-12500 / rate);
    peak = 0;
    previous = 0;
    for (i = 0; i < samples.length; i++)
    {
        previous += alpha * (samples[i] - previous);
        samples[i] = previous;
        if (i > rate * 0.002)
            peak = Math.max(peak, Math.abs(previous));
    }
    for (i = 0; i < samples.length; i++)
        samples[i] /= peak;
    return (samples);
}

export function createBufferBank(context, rng)
{
    let cache;

    cache = new Map();
    return (function getBuffer(name, hz)
    {
        let key, buffer, samples, i, rate;

        key = hz ?? name;
        if (cache.has(key))
            return (cache.get(key));
        rate = context.sampleRate;
        if (name === 'pluck')
        {
            samples = pluckSamples(rate, hz);
            buffer = context.createBuffer(1, samples.length, rate);
            buffer.getChannelData(0).set(samples);
        }
        else
        {
            buffer = context.createBuffer(1, 2 * rate, rate);
            samples = buffer.getChannelData(0);
            for (i = 0; i < samples.length; i++)
                samples[i] = 2 * rng() - 1;
        }
        cache.set(key, buffer);
        return (buffer);
    });
}
