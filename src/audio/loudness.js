// BS.1770 K-weighting. Recalculate both biquads for the input sample rate.
function kFilters(rate)
{
    let k;
    let q;
    let high;
    let middle;
    let divisor;
    let shelf;

    k = Math.tan(Math.PI * 1681.974450955533 / rate);
    q = 0.7071752369554196;
    high = 10 ** (3.999843853973347 / 20);
    middle = high ** 0.4996667741545416;
    divisor = 1 + k / q + k * k;
    shelf = [(high + middle * k / q + k * k) / divisor, 2 * (k * k - high) / divisor,
        (high - middle * k / q + k * k) / divisor, 2 * (k * k - 1) / divisor,
        (1 - k / q + k * k) / divisor];

    k = Math.tan(Math.PI * 38.13547087602444 / rate);
    q = 0.5003270373238773;
    divisor = 1 + k / q + k * k;
    return ([shelf, [1, -2, 1, 2 * (k * k - 1) / divisor, (1 - k / q + k * k) / divisor]]);
}

function biquad(coefficients)
{
    let b0, b1, b2, a1, a2;
    let z1, z2;

    [b0, b1, b2, a1, a2] = coefficients;
    z1 = 0;
    z2 = 0;
    return (function (sample)
    {
        let value;

        value = b0 * sample + z1;
        z1 = b1 * sample - a1 * value + z2;
        z2 = b2 * sample - a2 * value;
        return (value);
    });
}

// Three fractional phases of a Blackman-windowed sinc. Phase zero is the sample peak.
function peakPhases()
{
    let phases;
    let taps;
    let phase, tap, x, weight, sum;

    phases = [];
    for (phase = 1; phase < 4; phase++)
    {
        taps = new Float64Array(32);
        sum = 0;
        for (tap = 0; tap < taps.length; tap++)
        {
            x = tap - 15 - phase / 4;
            weight = 0.42 + 0.5 * Math.cos(Math.PI * x / 16) + 0.08 * Math.cos(Math.PI * x / 8);
            taps[tap] = weight * Math.sin(Math.PI * x) / (Math.PI * x);
            sum += taps[tap];
        }
        for (tap = 0; tap < taps.length; tap++)
            taps[tap] /= sum;
        phases.push(taps);
    }
    return (phases);
}

const PHASES = peakPhases();

function channelPeaks(samples)
{
    let padded;
    let first, last, i, tap;
    let sample_peak, peak, sum;

    first = samples.length;
    last = -1;
    sample_peak = 0;
    for (i = 0; i < samples.length; i++)
    {
        if (samples[i] === 0)
            continue;
        first = Math.min(first, i);
        last = i;
        sample_peak = Math.max(sample_peak, Math.abs(samples[i]));
    }
    if (last < 0)
        return ([0, 0]);
    padded = new Float64Array(samples.length + 62);
    padded.set(samples, 31);
    peak = sample_peak;
    for (const taps of PHASES)
    {
        for (i = first; i <= last + 31; i++)
        {
            sum = 0;
            for (tap = 0; tap < taps.length; tap++)
                sum += padded[i + tap] * taps[tap];
            peak = Math.max(peak, Math.abs(sum));
        }
    }
    return ([sample_peak, peak]);
}

function addEnergy(samples, filters, rate, blocks)
{
    let shelf, highpass;
    let block, i, end, sample, energy;

    shelf = biquad(filters[0]);
    highpass = biquad(filters[1]);
    i = 0;
    for (block = 0; block < blocks.length; block++)
    {
        end = Math.round((block + 1) * rate / 10);
        energy = 0;
        for (; i < end; i++)
        {
            sample = highpass(shelf(samples[i]));
            energy += sample * sample;
        }
        blocks[block] += energy;
    }
}

function lufs(energy)
{
    return (-0.691 + 10 * Math.log10(energy));
}

function gatedMean(energies, threshold)
{
    let sum, count;

    sum = 0;
    count = 0;
    for (const energy of energies)
    {
        if (energy > threshold)
        {
            sum += energy;
            count++;
        }
    }
    if (count === 0)
        return (0);
    return (sum / count);
}

function measureWindows(blocks, rate)
{
    let moments;
    let momentary, short_term, absolute_gate, relative_gate;
    let end, start, energy, length, mean;

    moments = [];
    momentary = 0;
    short_term = 0;
    for (end = 4; end <= blocks.length; end++)
    {
        energy = 0;
        for (start = end - 1; start >= Math.max(0, end - 30); start--)
        {
            energy += blocks[start];
            length = Math.round(end * rate / 10) - Math.round(start * rate / 10);
            mean = energy / length;
            if (end - start === 4)
            {
                moments.push(mean);
                momentary = Math.max(momentary, mean);
            }
            if (end - start === 30)
                short_term = Math.max(short_term, mean);
        }
    }
    absolute_gate = 10 ** ((-70 + 0.691) / 10);
    relative_gate = gatedMean(moments, absolute_gate) / 10;
    return ({
        momentaryMaxLufs: lufs(momentary),
        shortTermMaxLufs: lufs(short_term),
        integratedLufs: lufs(gatedMean(moments, Math.max(absolute_gate, relative_gate))),
    });
}

// Mono or stereo PCM, in channel order. Only complete loudness windows contribute.
export function measureLoudness(channels, sample_rate)
{
    let blocks, filters, result;
    let length, peak, sample_peak, peaks;

    if (!Number.isFinite(sample_rate) || sample_rate < 8000 || ![1, 2].includes(channels.length))
        throw new RangeError('Expected mono or stereo PCM at 8 kHz or higher');
    length = channels[0].length;
    blocks = new Float64Array(Math.floor(length * 10 / sample_rate));
    filters = kFilters(sample_rate);
    sample_peak = 0;
    peak = 0;
    for (const samples of channels)
    {
        if (samples.length !== length)
            throw new RangeError('Channels must have equal lengths');
        addEnergy(samples, filters, sample_rate, blocks);
        peaks = channelPeaks(samples);
        sample_peak = Math.max(sample_peak, peaks[0]);
        peak = Math.max(peak, peaks[1]);
    }
    result = measureWindows(blocks, sample_rate);
    result.samplePeakDbfs = 20 * Math.log10(sample_peak);
    result.truePeakDbtp = 20 * Math.log10(peak);
    return (result);
}
