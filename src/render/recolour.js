import { SPECIES } from '../species.js';
import { loadAtlas } from './sprites.js';

const atlases = new WeakMap();
const portraits = new WeakMap();
const requested = new WeakMap();

function hue(r, g, b, high, range)
{
    if (high === r)
        return ((360 + 60 * (g - b) / range) % 360);
    if (high === g)
        return (120 + 60 * (b - r) / range);
    return (240 + 60 * (r - g) / range);
}

// Shade the target towards black or white to match the source HSL lightness.
function shade(data, i, light, rgb)
{
    let middle;
    let scale;
    let offset;
    let channel;

    middle = (Math.min(...rgb) + Math.max(...rgb)) / 2;
    offset = 0;
    if (light <= middle)
        scale = light / middle;
    else
    {
        scale = (255 - light) / (255 - middle);
        offset = 255 * (1 - scale);
    }
    for (channel = 0; channel < 3; channel++)
        data[i + channel] = offset + rgb[channel] * scale;
}

export function recolourPixels(data, palette)
{
    let i;
    let high;
    let low;
    let angle;
    let band;

    for (i = 0; i < data.length; i += 4)
    {
        if (!data[i + 3])
            continue;
        high = Math.max(data[i], data[i + 1], data[i + 2]);
        low = Math.min(data[i], data[i + 1], data[i + 2]);
        if (high < 32 || high - low < 12)
            continue;
        angle = hue(data[i], data[i + 1], data[i + 2], high, high - low);
        for (band of palette)
        {
            if (angle >= band.from && angle < band.to)
            {
                shade(data, i, (high + low) / 2, band.rgb);
                break;
            }
        }
    }
}

async function loadArt(path, palette)
{
    let image;
    let canvas;
    let ctx;
    let pixels;

    image = await loadAtlas(path);
    if (!palette)
        return (image);
    canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    pixels = ctx.getImageData(0, 0, image.width, image.height);
    recolourPixels(pixels.data, palette);
    ctx.putImageData(pixels, 0, 0);
    return (canvas);
}

export function loadDragon(stage)
{
    if (!atlases.has(stage))
        atlases.set(stage, loadArt(stage.atlas, stage.palette));
    return (atlases.get(stage));
}

async function portraitUrl(path, palette)
{
    let canvas;

    canvas = await loadArt(path, palette);
    return (canvas.toDataURL());
}

export async function setPortrait(image, id, index)
{
    let species;
    let path;
    let stage;
    let url;

    species = SPECIES[id];
    path = species.portrait + index + '.webp';
    stage = species.stages[index];
    requested.set(image, stage);
    url = path;
    if (stage.palette)
    {
        if (!portraits.has(stage))
            portraits.set(stage, portraitUrl(path, stage.palette));
        url = await portraits.get(stage);
    }
    if (requested.get(image) === stage)
        image.src = url;
}
