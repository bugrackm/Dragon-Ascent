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
        ['lowCloud', 0.12, 0.72, FAR, 'drift'], ['island', 0.80, 0.20, FAR, 'bob'],
        ['cloud', 0.87, 0.87, MID, 'drift'], ['falls', 0.31, 0.56, MID, 'bob'],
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
        ['vortex', 0.22, 0.22, FAR, 'spin'], ['galaxy', 0.23, 0.75, FAR], ['swirl', 0.77, 0.53, FAR, 'spin'],
        ['planet', 0.78, 0.18, MID], ['ice', 0.24, 0.45, MID], ['crystals', 0.68, 0.84, MID],
    ],
};

export function backdropKey(art)
{
    return (art.id);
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

function drawRibbon(ctx, image, curtain, item, x, y, time, alpha)
{
    let wave;
    let width;
    let height;

    wave = time * 0.48 + item.phase * 2 * Math.PI;
    width = item.width * (1.47 + 0.16 * Math.sin(wave));
    height = item.height * (3 + 0.55 * Math.cos(wave));
    ctx.save();
    ctx.translate(x + item.width / 2, y + item.height / 2);
    ctx.rotate(0.09 * Math.sin(wave));
    ctx.globalAlpha = alpha * 0.49;
    ctx.drawImage(curtain, -width / 2 + 56 * Math.sin(wave), -height * 0.72, width, height);
    ctx.globalAlpha = alpha;
    ctx.scale(1.08 - 0.12 * Math.sin(wave), 1 + 0.22 * Math.sin(wave * 1.25));
    ctx.drawImage(image, -item.width / 2, -item.height / 2, item.width, item.height);
    ctx.restore();
}

function drawAurora(ctx, scene, item, x, y, h, time, opacity)
{
    let image;
    let curtain;
    let phase;
    let alpha;

    image = scene.backdrop.images[item.name];
    curtain = scene.textures.curtain;
    phase = item.phase * 2 * Math.PI;
    x += 13 * Math.sin(time * 0.18 + phase);
    y = wrap(y + 9 * Math.sin(time * 0.13 + phase), h) - item.height / 2;
    alpha = opacity * (0.78 + 0.13 * Math.sin(time * 0.33 + phase));
    drawRibbon(ctx, image, curtain, item, x, y, time, alpha);
    if (y < item.height * 3)
        drawRibbon(ctx, image, curtain, item, x, y + h, time, alpha);
    if (y + item.height * 2 > h)
        drawRibbon(ctx, image, curtain, item, x, y - h, time, alpha);
}

function drawLit(ctx, image, halo, item, x, y, time, alpha)
{
    let size;

    size = item.width * 3;
    ctx.save();
    ctx.translate(x + item.width / 2, y + item.height / 2);
    ctx.globalAlpha = alpha * 0.48;
    ctx.drawImage(halo, -size / 2, -size / 2, size, size);
    if (item.motion === 'spin')
        ctx.rotate(time * (0.043 + item.phase * 0.036));
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, -item.width / 2, -item.height / 2, item.width, item.height);
    ctx.restore();
}

function drawFlash(ctx, scene, image, item, x, h, climb, time, opacity)
{
    let age;
    let y;
    let phase;

    age = time + scene.points[0].phase * 18;
    if (item.name === 'bolt')
        age += 9;
    age %= 18;
    if (age >= 0.66)
        return;
    phase = item.phase * 2 * Math.PI;
    y = h * (item.y + 0.1 * Math.sin(phase + climb * 0.001)) - item.height / 2;
    opacity *= 0.55 * Math.sin(Math.PI * age / 0.66);
    drawLit(ctx, image, scene.textures.halo, item, x, y, time, opacity);
}

export function drawBackdrop(ctx, scene, w, h, climb, time, opacity, still = false)
{
    let item;
    let image;
    let x;
    let y;
    let phase;
    let alpha;
    let age;
    let margin;
    let lit;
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
        if (item.motion === 'flash')
        {
            if (!still)
                drawFlash(ctx, scene, image, item, x, h, climb, time, opacity);
            continue;
        }
        if (item.motion === 'sway')
        {
            drawAurora(ctx, scene, item, x, y, h, time, opacity);
            continue;
        }
        alpha = opacity;
        phase = item.phase * 2 * Math.PI;
        margin = item.height / 2;
        lit = item.name === 'moon' || item.motion === 'spin';
        if (lit)
            margin = item.width * 1.5;
        if (item.motion === 'bob')
            margin += 10;
        y = wrap(y + margin, h + margin * 2) - margin - item.height / 2;
        if (item.motion === 'drift')
            x = wrap(x + item.width + time * (2 + 3 * item.phase), w + item.width) - item.width;
        else if (item.motion === 'bob')
            y += 8 * Math.sin(time * 0.81 + phase);
        else if (item.motion === 'meteor')
        {
            age = (time + item.phase * 12) % 12;
            if (still || age >= 1.1)
                continue;
            x -= 63 * age;
            y += 35 * age;
            alpha *= Math.sin(Math.PI * age / 1.1);
        }
        if (lit)
        {
            drawLit(ctx, image, scene.textures.halo, item, x, y, time, alpha);
            continue;
        }
        if (x >= w || y >= h || x + item.width <= 0 || y + item.height <= 0)
            continue;
        ctx.globalAlpha = alpha;
        ctx.drawImage(image, x, y, item.width, item.height);
    }
}
