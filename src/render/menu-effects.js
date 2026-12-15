import { createMenuParticles, stepMenuParticles, SUN } from './menu-particles.js';

const RAYS = [-1.16, -0.78, -0.53, 0.61];

function texture(width, height)
{
    let canvas;

    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return (canvas.getContext('2d'));
}

function glow(ctx, core, edge)
{
    let gradient;

    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, core);
    gradient.addColorStop(0.26, core);
    gradient.addColorStop(0.48, edge + '98');
    gradient.addColorStop(1, edge + '00');
    return (gradient);
}

function makeMist(dark)
{
    let ctx;
    let tint;
    let gradient;
    let i;

    ctx = texture(512, 96);
    tint = dark ? '#b2abff' : '#ffefe6';
    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, tint);
    gradient.addColorStop(1, tint + '00');
    ctx.fillStyle = gradient;
    for (i = 0; i < 14; i++)
    {
        ctx.save();
        ctx.translate(80 + i * 27, 48 + 12 * Math.sin(i * 1.6));
        ctx.scale(72 + 6 * Math.cos(i), 18 + 15 * Math.cos(i * 2.1));
        ctx.globalAlpha = 0.45 + 0.25 * Math.sin(i);
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
    }
    return (ctx.canvas);
}

function drawMist(ctx, mist, view, time, y, speed)
{
    let width;
    let offset;
    let top;
    let height;

    width = view.w;
    height = view.h * 0.15;
    top = view.top + y * view.h;
    offset = (time * speed + y * 3) % 1;
    ctx.globalAlpha = 0.19;
    ctx.drawImage(mist, (offset - 1) * width, top, width, height);
    ctx.drawImage(mist, offset * width, top, width, height);
    ctx.globalAlpha = 1;
}

function makeRay()
{
    let ctx;
    let gradient;
    let i;

    ctx = texture(96, 256);
    gradient = ctx.createLinearGradient(-1, 0, 1, 0);
    gradient.addColorStop(0, '#ffda8d00');
    gradient.addColorStop(0.5, '#ffefb9');
    gradient.addColorStop(1, '#ffda8d00');
    ctx.fillStyle = gradient;
    for (i = 0; i < 256; i++)
    {
        ctx.setTransform(1 + i * 0.18, 0, 0, 1, 48, i);
        ctx.globalAlpha = (1 - i / 256) ** 2;
        ctx.fillRect(-1, 0, 2, 1);
    }
    return (ctx.canvas);
}

function drawRays(ctx, ray, view, time)
{
    let i;
    let width;

    for (i = 0; i < RAYS.length; i++)
    {
        width = view.w * (0.12 + 0.06 * (i % 2));
        ctx.save();
        ctx.translate(view.left + SUN.x * view.w, view.top + SUN.y * view.h);
        ctx.rotate(RAYS[i] + 0.035 * Math.sin(time * 0.48 + i));
        ctx.globalAlpha = 0.26;
        ctx.drawImage(ray, -width / 2, 0, width, view.h * 0.49);
        ctx.restore();
    }
}

export function createMenuEffects(ctx, theme, seed)
{
    let dark;
    let mist;
    let ray;
    let pool;
    let spark;
    let ember;
    let star;

    dark = theme === 'dark';
    mist = makeMist(dark);
    if (!dark)
        ray = makeRay();
    pool = createMenuParticles(theme, seed);
    spark = glow(ctx, '#fffbd7', dark ? '#ff7e20' : '#ffb320');
    ember = glow(ctx, '#ff6229', '#e42e14');
    star = glow(ctx, '#ffffff', '#c2ccff');

    return (function drawEffects(view, time)
    {
        let i;
        let point;

        drawMist(ctx, mist, view, time, 0.35, 0.011);
        drawMist(ctx, mist, view, time, 0.51, 0.024);
        stepMenuParticles(pool, view, time);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (ray)
            drawRays(ctx, ray, view, time);
        for (i = 0; i < pool.length; i++)
        {
            point = pool[i];
            ctx.save();
            ctx.translate(point.x, point.y);
            ctx.scale(point.size, point.size);
            ctx.globalAlpha = point.alpha;
            ctx.fillStyle = spark;
            if (point.kind === 'star')
            {
                ctx.fillStyle = star;
                ctx.fillRect(-1.55, -0.085, 3.1, 0.17);
                ctx.fillRect(-0.085, -1.55, 0.17, 3.1);
            }
            else if (point.kind === 'ember')
            {
                ctx.scale(0.8, 1.35);
                if (point.age > 0.53)
                    ctx.fillStyle = ember;
            }
            ctx.fillRect(-1, -1, 2, 2);
            ctx.restore();
        }
        ctx.restore();
    });
}
