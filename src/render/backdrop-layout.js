import { BACKDROP_FRAMES } from '../backdrop-frames.js';

const FAR = Object.freeze({ speed: 0.15, tint: 0.50 });
const MID = Object.freeze({ speed: 0.29, tint: 0.30 });

// Centres in viewport fractions, ordered from the far sky toward the tower.
// Panoramas specify the horizontal crop focus and the height of the skyline at entry.
export const BACKDROP_LAYERS = {
    valley: [
        ['wisps', 0.74, 0.23, FAR, 'drift'], ['lowCloud', 0.19, 0.46, FAR, 'drift'],
        ['valley', 0.59, 0.48, FAR, 'panorama'],
    ],
    clouds: [
        ['wisps', 0.23, 0.12, FAR, 'drift'], ['cumulus', 0.66, 0.39, FAR, 'drift'],
        ['lowCloud', 0.12, 0.72, FAR, 'drift'], ['island', 0.80, 0.20, FAR],
        ['cloud', 0.87, 0.87, MID, 'drift'], ['falls', 0.31, 0.56, MID],
    ],
    sunset: [
        ['wisps', 0.22, 0.22, FAR, 'drift'], ['lowCloud', 0.84, 0.40, FAR, 'drift'],
        ['ridges', 0.38, 0.48, FAR, 'panorama'],
    ],
    storm: [
        ['fork', 0.09, 0.29, FAR, 'flash'], ['bolt', 0.91, 0.35, FAR, 'flash'],
        ['anvil', 0.12, 0.20, FAR, 'drift'], ['squall', 0.82, 0.22, FAR, 'drift'],
        ['bank', 0.32, 0.55, MID, 'drift'], ['shelf', 0.85, 0.83, MID, 'drift'],
    ],
    night: [
        ['moon', 0.73, 0.23, FAR], ['cluster', 0.44, 0.54, FAR], ['meteor', 0.34, 0.17, FAR, 'meteor'],
        ['veil', 0.67, 0.33, FAR, 'drift'], ['castle', 0.19, 0.64, MID], ['cirrus', 0.79, 0.84, MID, 'drift'],
    ],
    aurora: [
        ['curtain', 0.54, 0.27, FAR, 'sway'], ['arc', 0.35, 0.43, FAR, 'sway'],
        ['ribbon', 0.62, 0.68, MID, 'sway'],
    ],
    space: [
        ['limb', 0.50, 0.50, FAR, 'panorama'],
    ],
    nebula: [
        ['vortex', 0.22, 0.22, FAR], ['galaxy', 0.23, 0.75, FAR], ['swirl', 0.77, 0.53, FAR],
        ['planet', 0.78, 0.18, MID], ['ice', 0.24, 0.45, MID], ['crystals', 0.68, 0.84, MID],
    ],
};

export function backdropKey(art)
{
    if (art.name === 'Edge of Space')
        return ('space');
    return (art.name.toLowerCase());
}

export function backdropLayout(key, points)
{
    let items;
    let spec;
    let point;
    let name;
    let x;
    let y;
    let depth;
    let motion;
    let frame;

    items = [];
    for (spec of BACKDROP_LAYERS[key])
    {
        [name, x, y, depth, motion] = spec;
        point = points[items.length];
        if (motion !== 'panorama' && motion !== 'flash')
        {
            x += (point.x - 0.5) * 0.13;
            y += (point.y - 0.5) * 0.08;
        }
        frame = BACKDROP_FRAMES[key][name];
        items.push({ name, frame, x, y, depth, motion, phase: point.phase,
            width: frame.w / 1.5, height: frame.h / 1.5 });
    }
    return (items);
}

function wrap(value, span)
{
    return ((value % span + span) % span);
}

function drawPanorama(ctx, image, item, w, h, climb, opacity)
{
    let scale;
    let width;
    let top;

    top = h * item.y + climb * item.depth.speed;
    if (top >= h)
        return;
    // Cover the lower view at entry, including a little artwork below the cut.
    scale = Math.max(w / item.width, (1.04 - item.y) * h / item.height);
    width = item.width * scale;
    ctx.globalAlpha = opacity;
    ctx.drawImage(image, (w - width) * item.x, top, width, item.height * scale);
}

export function drawBackdrop(ctx, scene, w, h, climb, time, opacity)
{
    let item;
    let image;
    let x;
    let y;
    let phase;
    let alpha;
    let age;
    let i;

    for (i = 0; i < scene.items.length; i++)
    {
        item = scene.items[i];
        image = scene.backdrop.images[item.name];
        if (!image)
            continue;
        if (item.motion === 'panorama')
        {
            drawPanorama(ctx, image, item, w, h, climb, opacity);
            continue;
        }
        x = item.x * w - item.width / 2;
        y = item.y * h + climb * item.depth.speed;
        alpha = opacity;
        phase = item.phase * 2 * Math.PI;
        y = wrap(y + item.height / 2, h + item.height) - item.height;
        if (item.motion === 'drift')
            x = wrap(x + item.width + time * (2 + 3 * item.phase), w + item.width) - item.width;
        else if (item.motion === 'sway')
        {
            x += 13 * Math.sin(time * 0.18 + phase);
            y += 9 * Math.sin(time * 0.13 + phase);
            alpha *= 0.72 + 0.13 * Math.sin(time * 0.33 + phase);
        }
        else if (item.motion === 'flash')
        {
            age = time + scene.points[0].phase * 18;
            if (item.name === 'bolt')
                age += 9;
            age %= 18;
            if (age >= 0.18)
                continue;
            alpha *= 0.60 * Math.sin(Math.PI * age / 0.18);
        }
        else if (item.motion === 'meteor')
        {
            age = (time + item.phase * 12) % 12;
            if (age >= 1.1)
                continue;
            x -= 63 * age;
            y += 35 * age;
            alpha *= Math.sin(Math.PI * age / 1.1);
        }
        if (x >= w || y >= h || x + item.width <= 0 || y + item.height <= 0)
            continue;
        ctx.globalAlpha = alpha;
        ctx.drawImage(image, x, y, item.width, item.height);
    }
}
