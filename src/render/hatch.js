import { drawFrame } from './sprites.js';

// Follow the painted seams in the egg's 720px source coordinates.
const SEAMS = [
    [333, 268, 360, 245, 395, 224, 456, 209, 472, 177, 509, 118],
    [333, 268, 313, 308, 288, 334, 259, 357, 238, 397, 259, 420, 246, 506, 216, 541, 207, 616],
    [333, 268, 259, 275, 212, 286, 159, 319, 120, 301, 79, 315],
    [259, 275, 282, 238, 292, 201, 327, 167, 352, 155, 360, 124, 388, 96, 412, 34],
    [408, 545, 427, 504, 462, 472, 502, 451, 520, 415, 562, 385, 570, 343, 649, 297],
    [408, 545, 351, 576, 321, 599, 273, 645, 260, 690],
];

export function sizeHatch(canvas, dpr)
{
    let rect;
    let width;
    let height;

    rect = canvas.getBoundingClientRect();
    dpr = Math.min(dpr || 1, 3);
    width = Math.max(1, Math.round(rect.width * dpr));
    height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width)
        canvas.width = width;
    if (canvas.height !== height)
        canvas.height = height;
}

function litShell(egg, layer, progress, light)
{
    let ctx;
    let seam;
    let i;

    if (!progress)
        return (egg);
    ctx = layer.getContext('2d');
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.drawImage(egg, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.scale(layer.width / 721, layer.height / 720);
    ctx.globalAlpha = 0.35 + 0.65 * progress;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (seam of SEAMS)
    {
        ctx.moveTo(seam[0], seam[1]);
        for (i = 2; i < seam.length; i += 2)
            ctx.lineTo(seam[i], seam[i + 1]);
    }
    ctx.setLineDash([400 * progress, 500]);
    ctx.shadowBlur = 18;
    ctx.shadowColor = light.shadow;
    ctx.lineWidth = 5 + 7 * progress;
    ctx.strokeStyle = light.seam;
    ctx.stroke();
    ctx.lineWidth = 2 + 3 * progress;
    ctx.strokeStyle = light.core;
    ctx.stroke();
    ctx.restore();
    return (layer);
}

function glow(ctx, alpha, bright, light)
{
    let gradient;

    ctx.save();
    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 120);
    if (bright)
    {
        gradient.addColorStop(0, light.flash[0]);
        gradient.addColorStop(0.56, light.flash[1]);
    }
    else
    {
        gradient.addColorStop(0, light.halo[0]);
        gradient.addColorStop(0.62, light.halo[1]);
    }
    gradient.addColorStop(1, light.halo[2]);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = gradient;
    ctx.fillRect(-120, -120, 240, 240);
    ctx.restore();
}

function rays(ctx, flash, light)
{
    let i;

    ctx.save();
    ctx.fillStyle = light.ray;
    ctx.globalAlpha = flash;
    for (i = 0; i < 14; i++)
    {
        ctx.rotate(Math.PI / 7);
        ctx.beginPath();
        ctx.moveTo(-6, 45);
        ctx.lineTo(0, 118 - i % 3 * 7);
        ctx.lineTo(6, 45);
        ctx.fill();
    }
    ctx.restore();
}

function drawStones(ctx, stones, time)
{
    let stone;
    let age;
    let size;

    for (stone of stones)
    {
        age = time - stone.start;
        if (age < 0 || age >= stone.life)
            continue;
        size = stone.size;
        ctx.save();
        ctx.translate(stone.x + age * stone.vx, stone.y + age * (stone.vy + age * 560));
        ctx.rotate(stone.spin * age);
        ctx.globalAlpha = Math.min(1, 4 * (1 - age / stone.life));
        ctx.beginPath();
        ctx.moveTo(-size, -size * 0.4);
        ctx.lineTo(size * 0.45, -size);
        ctx.lineTo(size, size * 0.3);
        ctx.lineTo(-size * 0.3, size * 0.8);
        ctx.closePath();
        ctx.fillStyle = '#697789';
        ctx.fill();
        ctx.strokeStyle = '#222833';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
    }
}

function drawSparkles(ctx, sparkles, time, light)
{
    let star;
    let age;
    let size;
    let i;

    for (star of sparkles)
    {
        age = time - star.start;
        if (age < 0 || age >= 0.33)
            continue;
        size = star.size * Math.sin(age * Math.PI / 0.33);
        ctx.save();
        ctx.translate(star.x, star.y - 45 * age);
        ctx.fillStyle = light.spark;
        ctx.beginPath();
        for (i = 0; i < 4; i++)
        {
            ctx.lineTo(0, -size);
            ctx.lineTo(size * 0.22, -size * 0.22);
            ctx.rotate(Math.PI / 2);
        }
        ctx.fill();
        ctx.restore();
    }
}

function drawArt(ctx, art, state, unit)
{
    let image;
    let frame;
    let scale;
    let base;
    let w;
    let h;

    image = art.hatched;
    if (state.egg)
        image = litShell(art.egg, art.layer, state.cracks, art.light);
    frame = art.frame ?? { x: 0, y: 0, w: image.width, h: image.height };
    // Cap the final size in backing pixels, including the overshoot and breathing.
    base = Math.min(240 * unit / frame.w, 208 * unit / frame.h, 1);
    scale = Math.min(base * state.scale, 1);
    w = frame.w * scale;
    h = frame.h * scale;
    ctx.save();
    ctx.resetTransform();
    ctx.translate(Math.round((ctx.canvas.width - w) / 2) + w / 2,
        Math.round((ctx.canvas.height + frame.h * base) / 2));
    if (state.egg)
    {
        ctx.globalAlpha = state.fade;
        ctx.translate(0, -Math.abs(state.knock) * 10 * unit);
        ctx.rotate(state.knock * 0.17);
    }
    drawFrame(ctx, image, frame, -w / 2, -h, w, h);
    ctx.restore();
}

export function drawHatch(ctx, art, state, time)
{
    let width;
    let height;
    let unit;

    ({ width, height } = ctx.canvas);
    unit = Math.min(width / 288, height / 240);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(unit, unit);
    glow(ctx, state.halo, false, art.light);
    if (state.flash)
        rays(ctx, state.flash, art.light);
    drawArt(ctx, art, state, unit);
    if (state.flash)
        glow(ctx, state.flash, true, art.light);
    if (art.particles && !state.caption)
    {
        drawStones(ctx, art.particles.stones, time);
        drawSparkles(ctx, art.particles.sparkles, time, art.light);
    }
    ctx.restore();
}
