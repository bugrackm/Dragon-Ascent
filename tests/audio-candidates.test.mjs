import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG } from '../src/audio/catalog.js';
import { impulseResponse, pluckSamples, saturationCurve } from '../src/audio/buffers.js';
import { createAudioEngine } from '../src/audio/engine.js';
import { recipe } from '../src/audio/recipes.js';
import { pentatonic } from '../src/audio/scale.js';
import { parseVariants, variantFor, variationFor } from '../src/audio/variants.js';
import { mockBrowser } from './audio-context.mjs';

function checkLayer(layer, loop)
{
    let attack, filter;

    attack = layer.attack ?? 0.005;
    filter = layer.filter;
    assert.ok(layer.start >= 0 && layer.start < 1);
    assert.ok(layer.dur > 0 && layer.dur <= 2 && attack > 0);
    assert.ok(attack + (layer.hold ?? 0) < layer.dur);
    assert.ok(layer.gain >= (loop ? 0 : 0.0001) && layer.gain <= 1);
    if (layer.kind === 'tone')
    {
        assert.ok(['sine', 'triangle', 'sawtooth', 'square'].includes(layer.wave));
        assert.ok(layer.f0 >= 20 && layer.f1 >= 20 && layer.f0 <= 8000 && layer.f1 <= 8000);
        if (layer.fm)
            assert.ok(layer.fm.index > 0 && layer.fm.ratio > 0);
    }
    else if (layer.kind === 'pluck')
    {
        assert.ok(layer.hz >= 220 && layer.hz <= 1500);
        assert.ok(layer.rate >= 0.97 && layer.rate <= 1.03);
    }
    else
    {
        assert.equal(layer.kind, 'noise');
        assert.ok(filter);
    }
    if (filter)
    {
        assert.ok(['lowpass', 'highpass', 'bandpass'].includes(filter.type));
        assert.ok(filter.f0 >= 20 && filter.f1 >= 20 && filter.f0 <= 10000 && filter.f1 <= 10000);
        assert.ok(filter.q > 0 && filter.q <= 2);
    }
}

test('every variant has deterministic valid layers at the limits of its state', () =>
{
    let states, layers, expected;

    states = [
        undefined,
        { speed: 0, floorsGained: 2, streak: 0, danger: 0, floor: 0, variation: 0 },
        { speed: 0.54, floorsGained: 3, streak: 5, danger: 0.45, floor: 50, variation: 0.5 },
        { speed: 1, floorsGained: 5, streak: 20, danger: 1, floor: 200, variation: 0.999 },
        { speed: NaN, floorsGained: -100, streak: 100, danger: 100, floor: Infinity, variation: NaN },
    ];
    for (const [name, sound] of Object.entries(CATALOG))
    {
        expected = 'B';
        if (name === 'jump' || name === 'wings' || name === 'wall_kick')
            expected = 'D';
        if (name === 'jump_big')
            expected = 'H';
        if (name === 'fire_breath')
            expected = 'C';
        if (name === 'boost' || name === 'talk_blip' || name === 'fire_start' || name === 'fire_end'
            || name === 'chain_link' || name === 'chain_end' || name === 'zone_enter' || name === 'escape')
            expected = 'A';
        assert.equal(sound.defaultVariant, expected);
        assert.equal(sound.gainDb, sound.variants[expected]);
        assert.ok(sound.send >= 0 && sound.send <= 0.4);
        assert.deepEqual(recipe(name), recipe(name, {}, expected));
        for (const variant of Object.keys(sound.variants))
        {
            assert.ok(Number.isFinite(sound.variants[variant]));
            for (const state of states)
            {
                layers = recipe(name, state, variant);
                assert.ok(layers.length > 0, name);
                assert.deepEqual(layers, recipe(name, state, variant));
                for (const layer of layers)
                    checkLayer(layer, sound.loop);
            }
        }
    }
    assert.deepEqual(recipe('toString'), []);
});

test('a wall hit is a short knock with the string of the coins, higher with speed', () =>
{
    let variant, soft, hard, layer, string;

    for (variant of ['C', 'D', 'E', 'F'])
    {
        soft = recipe('wall_kick', { speed: 0 }, variant);
        hard = recipe('wall_kick', { speed: 1 }, variant);
        assert.equal(soft[0].wave, 'triangle');
        assert.ok(soft[0].f1 < soft[0].f0 && soft[0].dur <= 0.07);
        assert.ok(hard[0].f0 > soft[0].f0);
        for (layer of hard)
            assert.ok(layer.start + layer.dur <= 0.24);
    }
    string = recipe('wall_kick', { speed: 0 }).find((part) => part.kind === 'pluck');
    assert.ok(recipe('wall_kick', { speed: 1 }).find((part) => part.kind === 'pluck').hz > string.hz);
});

test('new jump candidates have distinct attacks and finish between jumps at three per second', () =>
{
    let variant, layer, pop, airy, muted;

    for (variant of ['D', 'E', 'F'])
    {
        for (layer of recipe('jump', { speed: 1 }, variant))
            assert.ok(layer.start + layer.dur < 1 / 3);
    }
    pop = recipe('jump');
    assert.equal(pop[0].wave, 'sine');
    assert.ok(pop[0].f1 > pop[0].f0);
    assert.ok(recipe('jump', { speed: 1 })[0].f0 > pop[0].f0);
    airy = recipe('jump', {}, 'E');
    assert.equal(airy[0].filter.type, 'bandpass');
    assert.equal(airy[1].f0, pentatonic(1));
    assert.ok(airy[1].fm);
    muted = recipe('jump', {}, 'F');
    assert.equal(muted[0].filter.type, 'bandpass');
    assert.ok(muted[1].f1 < muted[1].f0 && muted[1].f0 < 200);
});

test('big jump adds a double beat, a lifting sweep and a triple flap', () =>
{
    let beats, sweep, flaps, layer;

    assert.equal(CATALOG.jump_big.class, 'medium');
    beats = [];
    for (layer of recipe('jump_big', {}, 'D'))
    {
        if (layer.kind === 'tone' && layer.f0 <= 120 && layer.f1 >= 80 && layer.f1 < layer.f0)
            beats.push(layer.start);
    }
    assert.deepEqual(beats, [0, 0.07]);
    sweep = recipe('jump_big', {}, 'E').at(-1);
    assert.equal(sweep.filter.type, 'bandpass');
    assert.ok(sweep.filter.f1 > sweep.filter.f0);
    flaps = [];
    for (layer of recipe('jump_big', {}, 'F'))
    {
        if (layer.filter?.type === 'bandpass')
            flaps.push(layer.start);
    }
    assert.equal(flaps.length, 3);
    assert.ok(flaps[0] < flaps[1] && flaps[1] < flaps[2]);
});

test('big launches rise from one snap and H adds a rising pair of plucks', () =>
{
    let variant, notes, snaps, rises, layer;

    assert.deepEqual(Object.keys(CATALOG.jump_big.variants), [...'ABCDEFGHI']);
    for (variant of 'GHI')
    {
        rises = false;
        notes = [];
        snaps = 0;
        for (layer of recipe('jump_big', {}, variant))
        {
            if (layer.wave === 'sine' && layer.f0 < 120 && layer.f1 >= 220)
                rises = true;
            if (layer.kind === 'noise' && layer.dur < 0.04)
                snaps++;
            if (layer.kind === 'pluck')
                notes.push(layer.hz);
        }
        assert.equal(snaps, 1);
        assert.ok(rises);
        assert.deepEqual(notes, variant === 'H' ? [pentatonic(1), pentatonic(4)] : []);
    }
});

test('wing summons play a rising major triad over two separate flaps', () =>
{
    let variant, layer, flaps, bells, i;

    assert.deepEqual(Object.keys(CATALOG.wings.variants), [...'ABCDE']);
    assert.equal(CATALOG.wings.class, 'medium');
    for (variant of 'CDE')
    {
        flaps = [];
        bells = [];
        for (layer of recipe('wings', {}, variant))
        {
            if (layer.wave === 'sine' && layer.f0 < 250 && layer.f0 > layer.f1)
                flaps.push(layer.start);
            if (layer.fm)
                bells.push(layer);
        }
        assert.equal(flaps.length, 2);
        assert.ok(flaps[0] < flaps[1]);
        assert.ok(bells.length >= 3);
        assert.equal(bells[1].f0, bells[0].f0 * 2 ** (4 / 12));
        assert.equal(bells[2].f0, bells[0].f0 * 2 ** (7 / 12));
        for (i = 1; i < bells.length; i++)
            assert.ok(bells[i].start > bells[i - 1].start && bells[i].f0 > bells[i - 1].f0);
    }
});

test('Fire Orb C has two ongoing crackles and a separate ignition and ending', () =>
{
    let loop;

    loop = recipe('fire_breath');
    assert.equal(loop.length, 4);
    assert.equal(loop[0].filter.type, 'lowpass');
    assert.ok(loop[1].rhythm && loop[2].rhythm);
    assert.notEqual(loop[1].filter.f0, loop[2].filter.f0);
    assert.equal(loop[3].lfo.target, 'cutoff');
    for (const layer of loop)
        assert.equal(layer.once, undefined);
    assert.equal(recipe('fire_start')[0].role, 'ignition');
    assert.equal(recipe('fire_end')[0].role, 'extinguish');
    assert.equal(CATALOG.fire_start.loop, false);
    assert.equal(CATALOG.fire_end.loop, false);
});

test('invalid, missing and inherited choices fall back independently', () =>
{
    let picks;

    for (const json of ['{', 'null', '[]', 'true', '{"coin":["B"],"unknown":"A","jump":"toString"}'])
        assert.deepEqual(parseVariants(json), {});
    picks = parseVariants('{"jump":"A","coin":"C","boost":"B","__proto__":"A"}');
    assert.deepEqual(picks, { jump: 'A', coin: 'C' });
    assert.equal(variantFor('jump_big', picks.jump_big), 'H');
    assert.deepEqual(recipe('coin', { variant: 'bad' }), recipe('coin'));
});

test('counter hashes spread plays while keeping pitch, sweep and jitter in bounds', () =>
{
    let values, variation, base, varied, i, j;

    values = new Set();
    base = recipe('jump_big');
    for (i = 0; i < 1000; i++)
    {
        variation = variationFor(i);
        assert.equal(variationFor(i), variation);
        assert.ok(variation >= 0 && variation < 1);
        values.add(Math.floor(variation * 100));
        varied = recipe('jump_big', { variation });
        for (j = 0; j < base.length; j++)
        {
            assert.ok(varied[j].start >= base[j].start && varied[j].start <= base[j].start + 0.008);
            if (base[j].filter)
                assert.ok(Math.abs(varied[j].filter.f0 / base[j].filter.f0 - 1) <= 0.05);
            if (base[j].wave)
                assert.ok(Math.abs(varied[j].f0 / base[j].f0 - 1) <= 0.03);
        }
    }
    assert.equal(values.size, 100);
    assert.notEqual(varied[0].filter.f1, base[0].filter.f1);
    assert.notEqual(varied[2].start, base[2].start);
    assert.notEqual(varied[1].f1, base[1].f1);
});

function energy(samples)
{
    let sum;

    sum = 0;
    for (const x of samples)
        sum += x * x;
    return (sum);
}

test('the stereo impulse is seeded, finite, device-rate and decays', () =>
{
    let channels, n;

    channels = impulseResponse(44100, 0.9, 570);
    assert.deepEqual(channels, impulseResponse(44100, 0.9, 570));
    assert.notDeepEqual(channels, impulseResponse(44100, 0.9, 571));
    assert.notDeepEqual(channels[0], channels[1]);
    for (const samples of channels)
    {
        assert.equal(samples.length, 39690);
        assert.ok(samples.every(Number.isFinite));
        n = samples.length / 10;
        assert.ok(energy(samples.subarray(-n)) < 0.001 * energy(samples.subarray(0, n)));
    }
});

test('the pluck decays at the tuned period, and saturation is smooth and symmetric', () =>
{
    let samples, period, delta, i, curve;

    samples = pluckSamples(48000, 440);
    period = Math.round(48000 / 440);
    delta = 0;
    for (i = 300; i < 2000; i++)
        delta += (samples[i] - samples[i + period]) ** 2;
    assert.ok(delta < 0.1 * energy(samples.subarray(300, 2000)));
    assert.ok(energy(samples.subarray(-1500)) < 0.001 * energy(samples.subarray(0, 1500)));
    curve = saturationCurve(1.65);
    assert.equal(curve[512], 0);
    assert.ok(curve[768] > 0.5 && curve[768] < 1);
    for (i = 1; i < curve.length; i++)
    {
        assert.ok(curve[i] > curve[i - 1]);
        assert.equal(curve[i] + curve.at(-i - 1), 0);
    }
});

test('the small flap is unpitched, the optional chirp follows speed and coins climb', () =>
{
    let streak, layers;

    for (const layer of recipe('jump', {}, 'B'))
        assert.equal(layer.kind, 'noise');
    assert.ok(recipe('jump', { speed: 1 }, 'C').at(-1).f0 > recipe('jump', { speed: 0 }, 'C').at(-1).f0);
    for (streak = 1; streak <= 8; streak++)
    {
        layers = recipe('coin', { streak });
        assert.equal(layers[0].hz, pentatonic(streak - 1));
        assert.equal(recipe('coin', { streak }, 'C')[0].f0, layers[0].hz);
    }
});

test('one reverb serves all wet voices and heartbeat gain changes preserve phase', async (t) =>
{
    let mock, engine, reverb, count, first, gain, pulses;

    mock = mockBrowser(t);
    engine = createAudioEngine();
    mock.gesture();
    await engine.unlock();
    assert.ok(engine.play('pickup'));
    assert.ok(engine.play('death'));
    assert.ok(engine.play('dash', { direction: -1 }));
    reverb = mock.nodes.find((node) => node.kind === 'convolver');
    assert.equal(reverb.buffer.channels, 2);
    assert.equal(reverb.normalize, false);
    assert.equal(reverb.outputs[0], mock.nodes[0]);
    assert.ok(engine.musicGraph.sends.sfx.outputs.includes(reverb));
    count = 0;
    for (const node of mock.nodes)
    {
        if (node.outputs.includes(engine.musicGraph.sends.sfx))
            count++;
    }
    assert.equal(count, 2);
    assert.equal(mock.nodes.find((node) => node.kind === 'pan').pan.value, -0.6);
    first = mock.nodes.length;
    assert.ok(engine.startLoop('danger', { danger: 0.2 }));
    gain = mock.nodes[first];
    pulses = 0;
    for (const node of mock.nodes.slice(first))
    {
        if (node.buffer?.duration === 0.6)
        {
            assert.equal(node.loop, true);
            assert.equal(node.started[1], 0);
            pulses++;
        }
    }
    assert.equal(pulses, 3);
    count = mock.nodes.length;
    engine.setLoopGain('danger', 0.9);
    assert.equal(mock.nodes.length, count);
    assert.equal(gain.gain.events.at(-1)[1], 0.9 * 10 ** (CATALOG.danger.gainDb / 20));
});

test('every candidate starts and releases all of its sources on the shared graph', async (t) =>
{
    let mock, engine, first, nodes, count, bank;

    mock = mockBrowser(t);
    engine = createAudioEngine();
    mock.gesture();
    await engine.unlock();
    for (const [name, sound] of Object.entries(CATALOG))
    {
        for (const variant of Object.keys(sound.variants))
        {
            first = mock.nodes.length;
            engine.context.currentTime += 3;
            if (sound.loop)
            {
                assert.ok(engine.startLoop(name, { variant }));
                engine.stopLoop(name);
            }
            else
                assert.ok(engine.play(name, { variant, streak: 1, variation: 0.7 }));
            nodes = mock.nodes.slice(first);
            count = 0;
            for (const node of nodes)
            {
                if (!node.started)
                    continue;
                if (node.buffer?.duration === 0.4 && name === 'coin')
                {
                    bank ??= node.buffer;
                    assert.equal(node.buffer, bank);
                    assert.equal(node.playbackRate.value, 1.012);
                }
                count++;
                assert.ok(Number.isFinite(node.stopped));
                node.end();
            }
            assert.ok(count > 0);
            for (const node of nodes)
            {
                if (node.started)
                    assert.equal(node.outputs.length, 0);
            }
        }
    }
    assert.ok(bank);
    assert.equal(mock.nodes.filter((node) => node.kind === 'convolver').length, 1);
});
