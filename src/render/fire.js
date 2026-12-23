import { FIRE_FRAMES } from '../fire-frames.js';
import { createEmber, fireBedRise, fireFrameIndex, flameRise, stepEmber } from '../fire-motion.js';
import { drawFrame } from './sprites.js';

export { fireFrameIndex, fireLayout } from '../fire-motion.js';

function fireFrames(layer)
{
    let frames;
    let i;

    frames = [];
    for (i = 0; i < 6; i++)
        frames.push(FIRE_FRAMES[layer + '_' + i]);
    return (frames);
}

export const FRONT_FRAMES = fireFrames('front');
const BACK_FRAMES = fireFrames('back');
const BED_DEPTH = 48;

function drawRow(ctx, atlas, flames, frames, base_y, height, clock, intensity, age)
{
    let i;
    let flame;
    let frame;
    let left;
    let h;

    for (i = 0; i < flames.length; i++)
    {
        flame = flames[i];
        h = flame.height * (1 + 0.24 * intensity) * flameRise(age, flame.phase);
        if (h <= 0 || base_y - h >= height || base_y <= 0)
            continue;
        frame = frames[fireFrameIndex(clock, flame.phase)];
        left = flame.left;
        if (frames === BACK_FRAMES)
            left += Math.sin(clock * 1.7 + flame.phase) * 3.5;
        drawFrame(ctx, atlas, frame, left, base_y - h, flame.width, h);
    }
}

function drawTongues(ctx, atlas, tongues, base_y, height)
{
    let i;
    let tongue;
    let top;

    for (i = 0; i < tongues.length; i++)
    {
        tongue = tongues[i];
        top = base_y - tongue.height;
        if (tongue.alpha <= 0 || top >= height || base_y <= 0)
            continue;
        ctx.globalAlpha = tongue.alpha;
        drawFrame(ctx, atlas, FRONT_FRAMES[tongue.frame], tongue.x - 19, top, 38, tongue.height);
    }
    ctx.globalAlpha = 1;
}

function drawShimmer(ctx, ember, bed)
{
    let i;
    let x;
    let y;
    let wave;
    let phase;

    ctx.strokeStyle = '#ffdf98';
    ctx.lineWidth = 1.3;
    for (i = 0; i < 3; i++)
    {
        phase = ember.clock * 2.3 + i * 4.2;
        wave = 4 * Math.sin(phase);
        x = ember.width * (i + 0.5) / 3 + 26 * Math.cos(phase * 0.6);
        y = -83 - 16 * ember.intensity + wave;
        ctx.globalAlpha = (0.1 + 0.06 * Math.cos(phase)) * bed;
        ctx.beginPath();
        ctx.moveTo(x - 42, y);
        ctx.bezierCurveTo(x - 20, y - wave, x + 20, y + wave, x + 42, y);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

export function createSparkGlow(ctx)
{
    let gradient;

    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, '#fffac9');
    gradient.addColorStop(0.28, '#ffdf6d');
    gradient.addColorStop(0.45, '#ff661ddd');
    gradient.addColorStop(1, '#ff490000');
    return (gradient);
}

export function drawParticles(ctx, pool, gradient, x, y, stretch)
{
    let i;
    let particle;
    let size;

    ctx.fillStyle = gradient;
    for (i = 0; i < pool.length; i++)
    {
        particle = pool[i];
        if (particle.alpha <= 0)
            continue;
        size = particle.size;
        ctx.save();
        ctx.translate(x + particle.x, y + particle.y);
        ctx.scale(size, size * stretch);
        ctx.globalAlpha = particle.alpha;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
    }
}

export function createRisingFire(ctx, atlas, width, spark_glow = '#ffcf65')
{
    let ember;
    let glow;
    let body;
    let lip;

    ember = createEmber(width);
    glow = ctx.createLinearGradient(0, -140, 0, 24);
    glow.addColorStop(0, '#ff742400');
    glow.addColorStop(0.42, '#eb421340');
    glow.addColorStop(0.81, '#ff9214ef');
    glow.addColorStop(1, '#ff600000');
    body = ctx.createLinearGradient(0, -36, 0, 105);
    body.addColorStop(0, '#ff802500');
    body.addColorStop(0.15, '#ff8a20');
    body.addColorStop(0.32, '#cd341a');
    body.addColorStop(0.65, '#8a191c');
    body.addColorStop(1, '#420f1d');
    lip = ctx.createLinearGradient(0, -25, 0, 0);
    lip.addColorStop(0, '#ff9e2100');
    lip.addColorStop(0.6, '#ffac24');
    lip.addColorStop(1, '#e7551800');

    return (function drawRisingFire(height, line, time, danger = 0, hurry = false, seed = 0, age = Infinity)
    {
        let breath;
        let bed;

        if (line - 140 >= height)
            return;
        stepEmber(ember, time, danger, hurry, seed, age);
        breath = Math.sin(time * 2.1);
        // Only the picture starts below the edge; the death line itself never moves.
        bed = fireBedRise(age);
        line += (1 - bed) * BED_DEPTH;
        ctx.save();
        ctx.translate(0, line);
        if (line - 36 < height)
        {
            ctx.fillStyle = body;
            ctx.fillRect(0, -36, width, height - line + 36);
        }
        ctx.globalAlpha = (0.62 + 0.1 * breath + 0.28 * ember.intensity) * bed;
        ctx.fillStyle = glow;
        ctx.fillRect(0, -140, width, 164);
        ctx.translate(0, -line);
        ctx.globalAlpha = 1;
        // Grow from fixed bases so the danger boundary never moves with the animation.
        drawRow(ctx, atlas, ember.back, BACK_FRAMES, line - 12, height, ember.clock * 0.64, ember.intensity, age);
        drawRow(ctx, atlas, ember.front, FRONT_FRAMES, line - 10, height, ember.clock, ember.intensity, age);
        drawTongues(ctx, atlas, ember.tongues, line - 10, height);
        ctx.translate(0, line);
        ctx.fillStyle = lip;
        ctx.fillRect(0, -25, width, 25);
        drawParticles(ctx, ember.sparks, spark_glow, 0, 0, 1.5);
        drawShimmer(ctx, ember, bed);
        ctx.restore();
    });
}
