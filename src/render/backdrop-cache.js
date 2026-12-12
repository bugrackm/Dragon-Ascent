import { BACKDROP_FRAMES } from '../backdrop-frames.js';
import { zonePalette } from '../theme.js';
import { BACKDROP_LAYERS, backdropKey } from './backdrop-layout.js';
import { loadAtlas } from './sprites.js';

function hueChannel(low, range, angle)
{
    let wave;

    wave = (angle + 6) % 6;
    return (low + range * Math.max(0, Math.min(wave, 4 - wave, 1)));
}

// Rotating the RGB hue circle preserves HSL saturation and lightness.
export function backdropPixel(r, g, b, rotation, sky, tint)
{
    let high;
    let low;
    let range;
    let hue;

    if (rotation && (r !== g || g !== b))
    {
        high = Math.max(r, g, b);
        low = Math.min(r, g, b);
        range = high - low;
        if (high === r)
            hue = (g - b) / range;
        else if (high === g)
            hue = (b - r) / range + 2;
        else
            hue = (r - g) / range + 4;
        hue += rotation / 60;
        r = hueChannel(low, range, hue + 2);
        g = hueChannel(low, range, hue);
        b = hueChannel(low, range, hue - 2);
    }
    r = Math.round(r + ((sky >> 16) - r) * tint);
    g = Math.round(g + ((sky >> 8 & 255) - g) * tint);
    b = Math.round(b + ((sky & 255) - b) * tint);
    return (r << 16 | g << 8 | b);
}

function tintFrame(atlas, frame, rotation, sky, tint)
{
    let canvas;
    let ctx;
    let pixels;
    let data;
    let color;
    let i;

    canvas = document.createElement('canvas');
    canvas.width = frame.w;
    canvas.height = frame.h;
    ctx = canvas.getContext('2d');
    ctx.drawImage(atlas, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
    pixels = ctx.getImageData(0, 0, frame.w, frame.h);
    data = pixels.data;
    for (i = 0; i < data.length; i += 4)
    {
        if (data[i + 3] === 0)
            continue;
        color = backdropPixel(data[i], data[i + 1], data[i + 2], rotation, sky, tint);
        data[i] = color >> 16;
        data[i + 1] = color >> 8 & 255;
        data[i + 2] = color & 255;
    }
    ctx.putImageData(pixels, 0, 0);
    return (canvas);
}

async function prepare(entry, zone)
{
    let art;
    let key;
    let atlas;
    let sky;
    let name;
    let depth;

    art = zonePalette(zone);
    key = backdropKey(art);
    try
    {
        atlas = await loadAtlas('assets/backdrop/' + key + '.webp');
    }
    catch
    {
        return;
    }
    sky = parseInt(art.sky[1].slice(1), 16);
    for ([name, , , depth] of BACKDROP_LAYERS[key])
    {
        if (entry.discarded)
            return;
        entry.images[name] = tintFrame(atlas, BACKDROP_FRAMES[key][name], art.rotation, sky, depth.tint);
        // Give rendering a turn between elements of the upcoming zone.
        if (entry.background)
            await new Promise(resolve => setTimeout(resolve, 0));
    }
}

export function createBackdropCache()
{
    let entries;
    let current;

    entries = new Map();

    function get(zone, background)
    {
        let entry;

        entry = entries.get(zone);
        if (!entry)
        {
            entry = { images: {}, discarded: false, background };
            entries.set(zone, entry);
            entry.ready = prepare(entry, zone);
        }
        return (entry);
    }

    function select(zone)
    {
        let key;

        if (current === zone)
            return;
        current = zone;
        for (key of entries.keys())
        {
            if (key !== zone && key !== zone + 1)
            {
                entries.get(key).discarded = true;
                entries.delete(key);
            }
        }
        get(zone, false);
        get(zone + 1, true);
    }

    return ({ get, select });
}
