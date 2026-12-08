import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAYFIELD_EDGE, blendForeground, mixColor, rulerColors, zonePalette } from '../src/theme.js';

function luminance(color)
{
    let weights;
    let result;
    let value;
    let i;

    weights = [0.2126, 0.7152, 0.0722];
    result = 0;
    for (i = 0; i < 3; i++)
    {
        value = parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
        if (value <= 0.04045)
            value /= 12.92;
        else
            value = ((value + 0.055) / 1.055) ** 2.4;
        result += weights[i] * value;
    }
    return (result);
}

function contrast(a, b)
{
    return ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
}

test('platforms reach 3:1 against every sky stop throughout every transition', () =>
{
    let zone;
    let from;
    let to;
    let step;
    let blend;
    let fill;
    let light;
    let dark;
    let stop;
    let sky;
    let best;

    light = luminance(PLAYFIELD_EDGE.light);
    dark = luminance(PLAYFIELD_EDGE.dark);
    for (zone = 0; zone <= 56; zone++)
    {
        from = zonePalette(zone);
        to = zonePalette(zone + 1);
        for (step = 0; step <= 20; step++)
        {
            blend = step / 20;
            fill = luminance(blendForeground(from, to, blend).platform);
            for (stop = 0; stop < from.sky.length; stop++)
            {
                sky = luminance(mixColor(from.sky[stop], to.sky[stop], blend));
                best = Math.max(contrast(sky, fill), contrast(sky, light), contrast(sky, dark));
                assert.ok(best >= 3,
                    `${from.name} → ${to.name} (zone ${zone}), blend ${blend}, sky stop ${stop + 1}: ${best.toFixed(2)}:1`);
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
