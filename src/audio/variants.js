import { nextRandom } from '../rng.js';
import { CATALOG } from './catalog.js';

export const VARIANT_KEY = 'dragon-ascent.sfx-variants';

export function variantFor(name, choice)
{
    let sound;

    sound = CATALOG[name];
    if (typeof choice === 'string' && Object.hasOwn(sound.variants, choice))
        return (choice);
    return (sound.defaultVariant);
}

export function parseVariants(json)
{
    let values, picks, choice;

    picks = {};
    try
    {
        values = JSON.parse(json);
    }
    catch
    {
        return (picks);
    }
    for (const name of Object.keys(CATALOG))
    {
        choice = values?.[name];
        if (choice === variantFor(name, choice))
            picks[name] = choice;
    }
    return (picks);
}

export function variationFor(counter)
{
    return (nextRandom(counter).value);
}

export function randomSource(seed)
{
    return (function ()
    {
        let next;

        next = nextRandom(seed);
        seed = next.state;
        return (next.value);
    });
}

// Keep intervals, rhythmic spacing and the size of each chord intact.
export function varyLayers(layers, variation)
{
    let pitch, cutoff, jitter;

    if (!Number.isFinite(variation) || variation < 0 || variation >= 1)
        return;
    pitch = 1 + (variation - 0.5) * 0.06;
    cutoff = 1 + (variation - 0.5) * 0.1;
    jitter = variation * 0.008;
    for (const layer of layers)
    {
        layer.start += jitter;
        if (layer.kind === 'tone')
        {
            layer.f0 *= pitch;
            layer.f1 *= pitch;
            if (layer.pitchDip)
                layer.pitchDip.hz *= pitch;
        }
        if (layer.kind === 'pluck')
            layer.rate = pitch;
        if (layer.filter)
        {
            layer.filter.f0 *= cutoff;
            layer.filter.f1 *= cutoff;
            if (layer.filter.peak)
                layer.filter.peak.hz *= cutoff;
        }
    }
}
