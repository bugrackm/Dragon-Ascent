import { makeRay, texture } from './sky-textures.js';

const RAYS = [-1.22, -0.88, -0.72, -0.26, 0.22, 0.78, 1.05];
const TURN = 2 * Math.PI;

function starY(point, height)
{
    return ((0.01 + point.y * 0.98) * height);
}

function addDust(path, point, w, h)
{
    let x;
    let y;

    x = point.phase * w;
    y = (point.size * 0.88 + 0.06) * h;
    path.rect(x, y, 1.6, 1.6);
    path.rect(point.y * w, point.x * h, 1.2, 1.2);
    path.rect(x, (0.8 - point.phase * 0.5 + point.x * 0.17) * h, 1.9, 1.9);
}

export function makeStars(w, h, art, points)
{
    let stars;
    let count;
    let point;
    let x;
    let y;
    let radius;
    let i;

    count = 23;
    if (art.id === 'space' || art.id === 'night')
        count = points.length;
    else if (art.id !== 'aurora' && art.id !== 'nebula')
        return (null);
    // Cache sparse geometry instead of compositing a transparent screen twice in fades.
    stars = new Path2D();
    for (i = 0; i < count; i++)
    {
        point = points[i];
        x = point.x * w;
        y = starY(point, h);
        radius = 0.85 + point.size * 1.22;
        stars.moveTo(x + radius, y);
        stars.arc(x, y, radius, 0, TURN);
        if (art.id === 'space')
            addDust(stars, point, w, h);
    }
    return (stars);
}

export function makeSun(w, art)
{
    let tile;
    let ctx;
    let glow;
    let radius;

    if (art.id !== 'sunset')
        return (null);
    tile = document.createElement('canvas');
    radius = Math.ceil(w * 0.18);
    tile.width = radius * 2;
    tile.height = radius * 2;
    ctx = tile.getContext('2d');
    glow = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
    glow.addColorStop(0, art.glow + '7a');
    glow.addColorStop(1, art.glow + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, tile.width, tile.height);
    ctx.beginPath();
    ctx.arc(radius, radius, w * 0.068, 0, TURN);
    ctx.fillStyle = art.glow;
    ctx.fill();
    return (tile);
}

function rain(ctx, w, h, points, time, climb)
{
    let i;
    let x;
    let y;

    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (i = 0; i < points.length; i++)
    {
        x = w - (points[i].x * w + time * 46) % (w + 8);
        y = (points[i].y * h + time * (210 + points[i].size * 90) + climb * 0.22) % (h + 24) - 12;
        ctx.moveTo(x, y);
        if (x > w * 0.32 && x < w * 0.68)
            ctx.lineTo(x - 2, y + 6);
        else
            ctx.lineTo(x - 5, y + 12 + points[i].size * 10);
    }
    ctx.stroke();
}

function twinkles(ctx, w, h, points, time, far_offset, opacity)
{
    let i;
    let x;
    let y;
    let pulse;

    for (i = 0; i < 9; i++)
    {
        x = points[i].x * w;
        y = (starY(points[i], h) + far_offset) % h;
        pulse = 0.5 + 0.5 * Math.sin(time * 1.3 + TURN * points[i].phase);
        ctx.globalAlpha = opacity * pulse * 0.72;
        ctx.fillRect(x - 4, y - 0.65, 8, 1.3);
        ctx.fillRect(x - 0.65, y - 4, 1.3, 8);
    }
}

export function makeRays(w, h, art, point)
{
    let ctx;
    let ray;
    let x;
    let width;
    let i;

    if (art.id !== 'sunset')
        return (null);
    x = w * (0.18 + 0.64 * point.x);
    ray = makeRay(art.glow, art.sky[2]);
    ctx = texture(Math.ceil(w * 0.6), Math.ceil(h * 0.43));
    ctx.scale(0.5, 0.5);
    ctx.translate(x + w * 0.1, h * 0.8);
    for (i = 0; i < RAYS.length; i++)
    {
        width = w * (0.23 + 0.21 * (i % 2));
        ctx.save();
        ctx.rotate(Math.PI + RAYS[i]);
        ctx.drawImage(ray, -width / 2, 0, width, h * 0.9);
        ctx.restore();
    }
    return ({ image: ctx.canvas, x });
}

function drawSun(ctx, scene, w, h, climb, time, opacity)
{
    let x;
    let y;

    x = scene.rays.x;
    y = h * (0.55 + 0.08 * scene.points[0].y) + Math.min(climb * 0.06, h * 0.12);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.05 * Math.sin(time * 0.44));
    ctx.globalAlpha = opacity * (0.37 + 0.06 * Math.sin(time * 0.71));
    ctx.drawImage(scene.rays.image, -x - w * 0.1, -h * 0.8, w * 1.2, h * 0.86);
    ctx.restore();
    ctx.drawImage(scene.sun, x - scene.sun.width / 2, y - scene.sun.height / 2);
}

export function drawDistantSky(ctx, scene, w, h, climb, time, opacity)
{
    let offset;
    let drift;

    ctx.globalAlpha = opacity;
    if (scene.sun)
        drawSun(ctx, scene, w, h, climb, time, opacity);
    if (scene.stars)
    {
        ctx.save();
        drift = 0;
        if (scene.art.id === 'space')
            drift = 32 * Math.sin(time * 0.07);
        ctx.translate(drift, 0);
        offset = climb * 0.14 % h;
        ctx.save();
        ctx.translate(0, offset);
        ctx.fillStyle = scene.art.ink;
        ctx.globalAlpha = opacity * 0.62;
        ctx.fill(scene.stars);
        if (offset > 0)
        {
            ctx.translate(0, -h);
            ctx.fill(scene.stars);
        }
        ctx.restore();
        ctx.fillStyle = scene.art.glow;
        twinkles(ctx, w, h, scene.points, time, offset, opacity);
        ctx.restore();
    }
}

export function drawRain(ctx, scene, w, h, time, climb, opacity)
{
    if (scene.art.id === 'storm')
    {
        ctx.globalAlpha = opacity;
        ctx.strokeStyle = scene.rain;
        rain(ctx, w, h, scene.points, time, climb);
    }
}
