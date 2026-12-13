import { CATALOG } from '../src/audio/catalog.js';
import { startSound } from '../src/audio/engine.js';
import { createGraph } from '../src/audio/graph.js';
import { recipe } from '../src/audio/recipes.js';
import { measureLoudness } from '../src/audio/loudness.js';
import { createSynthVoice, whiteNoise } from '../src/audio/synth.js';
import { nextRandom } from '../src/rng.js';

const RATE = 48000;
const START = 1;
const STATES = {
    jump: { speed: 1 },
    jump_big: { floorsGained: 4 },
    wall_kick: { speed: 0.7 },
    coin: { streak: 1 },
    milestone: { floor: 50 },
    danger: { danger: 1 },
};

export function readOptions(search)
{
    let params, sound, layer, index;

    params = new URLSearchParams(search);
    sound = params.get('sound');
    layer = params.get('layer');
    index = null;
    if (sound !== null && !Object.hasOwn(CATALOG, sound))
        throw new RangeError('Unknown catalogue sound');
    if (layer !== null)
    {
        if (sound === null || !/^(0|[1-9][0-9]*)$/.test(layer))
            throw new RangeError('Layer requires a sound and a zero-based integer index');
        index = Number(layer);
        if (!Number.isSafeInteger(index) || index >= recipe(sound, STATES[sound]).length)
            throw new RangeError('Layer index is outside the sound recipe');
    }
    if (params.has('chain') && !['0', '1'].includes(params.get('chain')))
        throw new RangeError('Chain must be 0 or 1');
    return ({ sound, layer: index, chain: params.get('chain') !== '0' });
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
    let context, graph, voice, noise, result, levels, samples;
    let pre_roll, seed;

    function random()
    {
        let next;

        next = nextRandom(seed);
        seed = next.state;
        return (next.value);
    }

    function getNoise()
    {
        if (!noise)
            noise = whiteNoise(context, random);
        return (noise);
    }

    seed = 1234;
    context = new offline_context(1, RATE * (START + 3), RATE);
    graph = createGraph(context, undefined, false, options.chain !== false);
    // An empty graph may skip silent processing. Exercise the limiter before the cue.
    pre_roll = context.createConstantSource();
    pre_roll.offset.value = 1e-6;
    pre_roll.connect(graph.sfx);
    pre_roll.start(0);
    pre_roll.stop(START);
    voice = createSynthVoice(context, graph.sfx, () => {});
    startSound(voice, name, STATES[name], START, getNoise, random, options.layer ?? null);
    result = await context.startRendering();
    samples = result.getChannelData(0).subarray(START * RATE);
    levels = measureLoudness([samples], RATE);
    return ({
        sound: name,
        class: CATALOG[name].class,
        layer: options.layer ?? null,
        chain: options.chain !== false,
        samplePeakTimeSeconds: samplePeakTime(samples),
        ...levels,
    });
}
