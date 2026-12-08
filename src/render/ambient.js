import { starY } from './scenery.js';

const TURN = 2 * Math.PI;

function birds(ctx, w, h, points, time, climb)
{
    let i;
    let x;
    let y;
    let wing;
    let size;

    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (i = 0; i < 4; i++)
    {
        x = (points[i].x * w + time * (5 + points[i].size * 5)) % (w + 20) - 10;
        y = (h * (0.18 + points[i].y * 0.32) + climb * 0.19) % (h + 16) - 8;
        size = 3 + points[i].size * 3;
        wing = size * (0.35 + 0.3 * Math.sin(time * 3 + points[i].phase * TURN));
        ctx.moveTo(x - size, y - wing);
        ctx.quadraticCurveTo(x - size * 0.4, y - wing, x, y + 1);
        ctx.quadraticCurveTo(x + size * 0.4, y - wing, x + size, y - wing);
    }
    ctx.stroke();
}

function rain(ctx, w, h, points, time, climb)
{
    let i;
    let x;
    let y;

    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (i = 0; i < 26; i++)
    {
        x = w - (points[i].x * w + time * 46) % (w + 8);
        y = (points[i].y * h + time * (210 + points[i].size * 90) + climb * 0.22) % (h + 24) - 12;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 3, y + 8 + points[i].size * 7);
    }
    ctx.stroke();
}

function ribbon(ctx, w, h, phase, time, color, edge)
{
    let x;
    let y;
    let wave;
    let i;

    ctx.beginPath();
    for (i = -1; i <= 25; i++)
    {
        x = i * w / 24;
        wave = Math.sin(i * 0.21 + phase + time * 0.18);
        y = h * (0.34 + wave * 0.052 + 0.018 * Math.sin(i * 0.43 - time * 0.22));
        if (i === -1)
            ctx.moveTo(x, y);
        else
            ctx.lineTo(x, y);
    }
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    for (i = 25; i >= -1; i--)
    {
        x = i * w / 24;
        wave = Math.sin(i * 0.21 + phase + time * 0.18);
        y = h * (0.29 + wave * 0.033 + 0.018 * Math.sin(i * 0.39 - time * 0.22));
        ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

function twinkles(ctx, w, h, points, time, far_offset, opacity)
{
    let i;
    let x;
    let y;
    let pulse;

    for (i = 0; i < 5; i++)
    {
        x = points[i].x * w;
        y = (starY(points[i], h) + far_offset) % h;
        pulse = 0.5 + 0.5 * Math.sin(time * 1.3 + TURN * points[i].phase);
        ctx.globalAlpha = opacity * pulse * 0.72;
        ctx.fillRect(x - 2.5, y - 0.5, 5, 1);
        ctx.fillRect(x - 0.5, y - 2.5, 1, 5);
    }
}

export function drawAmbient(ctx, scene, w, h, time, climb, far_offset, opacity)
{
    let art;
    let points;
    let phase;

    art = scene.art;
    points = scene.points;
    ctx.globalAlpha = opacity;
    if (art.name === 'Valley' || art.name === 'Sunset')
    {
        ctx.strokeStyle = art.ink + '99';
        birds(ctx, w, h, points, time, climb);
    }
    else if (art.name === 'Storm')
    {
        phase = (time + points[0].phase * 6) % 6;
        if (phase < 0.65)
        {
            ctx.globalAlpha = opacity * 0.45 * Math.sin(Math.PI * phase / 0.65) ** 2;
            ctx.fillStyle = scene.lightning;
            ctx.fillRect(0, 0, w, h);
        }
        ctx.globalAlpha = opacity;
        ctx.strokeStyle = art.ink + '59';
        rain(ctx, w, h, points, time, climb);
    }
    else if (art.name !== 'Clouds')
    {
        if (art.name === 'Aurora')
        {
            phase = points[0].phase * TURN + climb * 0.0004;
            ribbon(ctx, w, h, phase, time, scene.green, art.far + 'a6');
            ribbon(ctx, w, h, phase + 1.2, time, scene.violet, art.near + '8c');
        }
        ctx.fillStyle = art.glow;
        twinkles(ctx, w, h, points, time, far_offset, opacity);
    }
}
