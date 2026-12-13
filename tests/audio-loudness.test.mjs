import assert from 'node:assert/strict';
import { test } from 'node:test';
import { measureLoudness } from '../src/audio/loudness.js';

function sine(rate, hz, level_db, seconds, phase = 0)
{
    let data, gain, i;

    data = new Float32Array(rate * seconds);
    gain = 10 ** (level_db / 20);
    for (i = 0; i < data.length; i++)
        data[i] = gain * Math.sin(2 * Math.PI * hz * i / rate + phase);
    return (data);
}

function close(actual, expected, tolerance = 0.05)
{
    assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected);
}

test('997 Hz reference tones calibrate both loudness windows and integrated loudness', () =>
{
    let samples, mono, stereo;

    for (const rate of [44100, 48000, 96000])
    {
        for (const level of [0, -20])
        {
            samples = sine(rate, 997, level, 3);
            mono = measureLoudness([samples], rate);
            close(mono.momentaryMaxLufs, level - 3.01);
            close(mono.shortTermMaxLufs, level - 3.01);
            close(mono.integratedLufs, level - 3.01);
            close(mono.samplePeakDbfs, level);
            assert.ok(mono.truePeakDbtp >= mono.samplePeakDbfs);
        }
    }
    stereo = measureLoudness([samples, samples], 96000);
    close(stereo.integratedLufs - mono.integratedLufs, 3.01);
    close(stereo.truePeakDbtp, mono.truePeakDbtp);
});

test('silence and tones below the absolute gate contribute no integrated loudness', () =>
{
    let silence, quiet;

    silence = measureLoudness([new Float32Array(144000)], 48000);
    for (const value of Object.values(silence))
        assert.equal(value, -Infinity);
    quiet = measureLoudness([sine(48000, 997, -70, 3)], 48000);
    close(quiet.momentaryMaxLufs, -73.01);
    assert.equal(quiet.integratedLufs, -Infinity);
});

test('the relative gate rejects a long quiet passage above the absolute gate', () =>
{
    let samples, result;

    samples = new Float32Array(48000 * 15);
    samples.set(sine(48000, 997, -20, 3));
    samples.set(sine(48000, 997, -45, 12), 48000 * 3);
    result = measureLoudness([samples], 48000);
    close(result.integratedLufs, -23.24, 0.1);
});

test('a 400 ms cue is diluted over three seconds, and the last full block counts', () =>
{
    let samples, result;

    samples = new Float32Array(144000);
    samples.set(sine(48000, 997, -20, 0.4), 124800);
    result = measureLoudness([samples], 48000);
    close(result.momentaryMaxLufs, -23.01);
    close(result.shortTermMaxLufs, -23.01 + 10 * Math.log10(0.4 / 3));
    result = measureLoudness([samples.subarray(0, 4800)], 48000);
    assert.equal(result.momentaryMaxLufs, -Infinity);
    assert.equal(result.shortTermMaxLufs, -Infinity);
});

test('4x reconstruction detects a peak halfway between samples', () =>
{
    let samples, i, result;

    samples = sine(48000, 12000, 0, 0.5, Math.PI / 4);
    for (i = 0; i < 256; i++)
    {
        samples[i] *= i / 256;
        samples[samples.length - 1 - i] *= i / 256;
    }
    result = measureLoudness([samples], 48000);
    close(result.samplePeakDbfs, -3.01);
    close(result.truePeakDbtp, 0);
});

test('K-weighting attenuates bass and lifts treble at equal sample peaks', () =>
{
    let bass, treble;

    bass = measureLoudness([sine(48000, 50, -20, 3)], 48000);
    treble = measureLoudness([sine(48000, 4000, -20, 3)], 48000);
    close(bass.integratedLufs, -27.6, 0.1);
    close(treble.integratedLufs, -19.7, 0.1);
});

test('sample and true peaks scale linearly for a fractional-start transient', () =>
{
    let samples, quieter, reference, result;
    let index, i;

    samples = new Float32Array(144000);
    quieter = new Float32Array(samples.length);
    index = Math.round(0.11 * 48000);
    samples[index] = 0.5;
    samples[index + 1] = -0.4;
    samples[index + 2] = 0.2;
    for (i = 0; i < samples.length; i++)
        quieter[i] = samples[i] * 10 ** (-2 / 20);
    reference = measureLoudness([samples], 48000);
    result = measureLoudness([quieter], 48000);
    close(reference.samplePeakDbfs, 20 * Math.log10(0.5));
    close(result.samplePeakDbfs - reference.samplePeakDbfs, -2, 0.0001);
    close(result.truePeakDbtp - reference.truePeakDbtp, -2, 0.0001);
});
