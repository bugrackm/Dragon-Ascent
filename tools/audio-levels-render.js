import { CATALOG } from '../src/audio/catalog.js';
import { startSound } from '../src/audio/engine.js';
import { createGraph } from '../src/audio/graph.js';
import { recipe } from '../src/audio/recipes.js';
import { measureLoudness } from '../src/audio/loudness.js';
import { createBufferBank } from '../src/audio/buffers.js';
import { randomSource, variantFor } from '../src/audio/variants.js';
import { createSynthVoice } from '../src/audio/synth.js';
import { createMusicPlayer } from '../src/audio/music/player.js';
import { arrangement } from '../src/audio/music/arrangement.js';
import { BOSS_SCORE } from '../src/audio/music/boss.js';
import { BAR_BEATS, SCORE } from '../src/audio/music/score.js';

const RATE = 48000;
const START = 1;
export const STATES = {
    jump: { speed: 1 },
    jump_big: { floorsGained: 4 },
    chain_link: { links: 1 },
    chain_end: { links: 3 },
    zone_enter: { zone: 1 },
    wall_kick: { speed: 0.7 },
    coin: { streak: 1 },
    milestone: { floor: 50 },
    danger: { danger: 1 },
};

export function readOptions(search)
{
    let params, sound, layer, index, variant, options;

    params = new URLSearchParams(search);
    sound = params.get('sound');
    layer = params.get('layer');
    variant = params.get('variant');
    index = null;
    if (sound !== null && !Object.hasOwn(CATALOG, sound))
        throw new RangeError('Unknown catalogue sound');
    if (variant !== null && (sound === null || variantFor(sound, variant) !== variant))
        throw new RangeError('Unknown variant for this sound');
    if (layer !== null)
    {
        if (sound === null || !/^(0|[1-9][0-9]*)$/.test(layer))
            throw new RangeError('Layer requires a sound and a zero-based integer index');
        index = Number(layer);
        if (!Number.isSafeInteger(index) || index >= recipe(sound, STATES[sound], variant).length)
            throw new RangeError('Layer index is outside the sound recipe');
    }
    if (params.has('chain') && !['0', '1'].includes(params.get('chain')))
        throw new RangeError('Chain must be 0 or 1');
    options = { sound, layer: index, chain: params.get('chain') !== '0' };
    if (variant !== null)
        options.variant = variant;
    return (options);
}

function samplePeakTime(samples)
{
    let peak, index, i;

    peak = 0;
    index = 0;
    for (i = 0; i < samples.length; i++)
    {
        if (Math.abs(samples[i]) > peak)
        {
            peak = Math.abs(samples[i]);
            index = i;
        }
    }
    return (index / RATE);
}

export async function renderSound(name, options = {}, offline_context = globalThis.OfflineAudioContext)
{
    let context, graph, voice, result;
    let random, variant, get_buffer;

    random = randomSource(1234);
    variant = variantFor(name, options.variant);
    context = new offline_context(2, RATE * (START + 3), RATE);
    get_buffer = createBufferBank(context, random);
    graph = createGraph(context, undefined, false, options.chain !== false);
    settle(context, graph);
    voice = createSynthVoice(context, graph.sfx, () => {}, graph.send(CATALOG[name].send));
    startSound(voice, name, { ...STATES[name], variant }, START, get_buffer, random, options.layer ?? null);
    result = await context.startRendering();
    return ({
        sound: name,
        variant,
        class: CATALOG[name].class,
        layer: options.layer ?? null,
        chain: options.chain !== false,
        ...measure(result),
    });
}

function settle(context, graph)
{
    let pre_roll;

    // An empty graph may skip silent processing. Exercise the limiter before the cue.
    pre_roll = context.createConstantSource();
    pre_roll.offset.value = 1e-6;
    pre_roll.connect(graph.sfx);
    pre_roll.start(0);
    pre_roll.stop(START);
}

function measure(result)
{
    let left, right, samples, stereo, levels, i;

    // Keep the original mono LUFS reference, but check peaks in both channels.
    left = result.getChannelData(0).subarray(START * RATE);
    right = result.getChannelData(1).subarray(START * RATE);
    samples = new Float32Array(left.length);
    for (i = 0; i < samples.length; i++)
        samples[i] = (left[i] + right[i]) / 2;
    stereo = measureLoudness([left, right], RATE);
    levels = measureLoudness([samples], RATE);
    return ({
        samplePeakTimeSeconds: samplePeakTime(samples),
        ...levels,
        samplePeakDbfs: stereo.samplePeakDbfs,
        truePeakDbtp: stereo.truePeakDbtp,
    });
}

async function renderScore(state, bars, chain, offline_context)
{
    let beats, context, graph, player, result, seconds;

    beats = bars * BAR_BEATS;
    seconds = beats * 60 / arrangement(state).bpm;
    context = new offline_context(2, Math.round(RATE * (START + seconds)), RATE);
    graph = createGraph(context, undefined, false, chain);
    settle(context, graph);
    player = createMusicPlayer(context, graph);
    player.resume(START);
    player.update(state, beats);
    result = await context.startRendering();
    player.stop();
    return ({ peakVoices: player.peakVoices, ...measure(result) });
}

export async function renderMusic(zone, danger, chain = true, offline_context = globalThis.OfflineAudioContext)
{
    let state;

    state = { zone, lap: 1, state: 'running', danger };
    return ({ zone, danger, ...await renderScore(state, SCORE.length, chain, offline_context) });
}

export async function renderBoss(warden, phase, chain = true, offline_context = globalThis.OfflineAudioContext)
{
    let state;

    state = { mode: 'boss', warden, audition: phase, state: 'running' };
    return ({ warden, phase, ...await renderScore(state, BOSS_SCORE.length, chain, offline_context) });
}

export function variantsFor(name, options)
{
    if (options.variant || options.layer != null)
        return ([variantFor(name, options.variant)]);
    return (Object.keys(CATALOG[name].variants));
}
