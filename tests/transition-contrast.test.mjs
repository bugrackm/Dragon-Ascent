import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SLABS } from '../src/world-frames.js';
import { PLAYFIELD_EDGE, mixColor, rulerColors, zonePalette } from '../src/theme.js';
import { contrast, luminance, slabContrast } from './contrast.mjs';

// A rounded RGB stop changes only at half-channel crossings. Include the
// crossing itself for simultaneous channels moving in opposite directions.
function transitionColors(from, to)
{
    let crossings;
    let colors;
    let delta;
    let i;
    let j;
    let previous;
    let blend;

    crossings = [0, 1];
    for (i = 1; i < 7; i += 2)
    {
        delta = Math.abs(parseInt(from.slice(i, i + 2), 16) - parseInt(to.slice(i, i + 2), 16));
        for (j = 0; j < delta; j++)
            crossings.push((j + 0.5) / delta);
    }
    crossings.sort((a, b) => a - b);
    colors = new Set();
    previous = 0;
    for (blend of crossings)
    {
        colors.add(mixColor(from, to, blend));
        colors.add(mixColor(from, to, (previous + blend) / 2));
        previous = blend;
    }
    return (colors);
}

test('each slab reaches 3:1 against every sky stop throughout every transition', () =>
{
    let zone;
    let from;
    let to;
    let stop;
    let sky;
    let name;
    let ratio;

    for (zone = 0; zone <= 56; zone++)
    {
        from = zonePalette(zone);
        to = zonePalette(zone + 1);
        for (stop = 0; stop < from.sky.length; stop++)
        {
            for (sky of transitionColors(from.sky[stop], to.sky[stop]))
            {
                for (name of Object.keys(SLABS))
                {
                    ratio = slabContrast(SLABS[name], sky);
                    assert.ok(ratio >= 3, `${name}, ${from.name} → ${to.name}, zone ${zone}, stop ${stop}, ${sky}: ${ratio}:1`);
                }
            }
        }
    }
});

test('ruler text uses the stronger contrast throughout fades and reaches 4.5:1 in each zone', () =>
{
    let zone;
    let step;
    let from;
    let to;
    let sky;
    let colors;
    let text_ratio;
    let halo_ratio;

    for (zone = 0; zone <= 56; zone++)
    {
        from = zonePalette(zone).sky[1];
        to = zonePalette(zone + 1).sky[1];
        for (step = 0; step <= 20; step++)
        {
            sky = mixColor(from, to, step / 20);
            colors = rulerColors(sky);
            assert.deepEqual([colors.text, colors.halo].sort(), [PLAYFIELD_EDGE.dark, PLAYFIELD_EDGE.light]);
            text_ratio = contrast(luminance(colors.text), luminance(sky));
            halo_ratio = contrast(luminance(colors.halo), luminance(sky));
            assert.ok(text_ratio >= halo_ratio);
            if (step === 0)
                assert.ok(text_ratio >= 4.5, zonePalette(zone).name + ' ' + text_ratio);
        }
    }
});
