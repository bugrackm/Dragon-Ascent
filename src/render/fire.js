import { FIRE_FRAMES } from '../fire-frames.js';
import { drawFrame } from './sprites.js';

const FRAME_TIME = 0.08;
const FRAME_COUNT = 6;
const FLAME_SCALE = 0.38;
const SPACING = 20;
const SURFACE_LIP = 20;
const LIP_DEPTH = 7;
const BODY_TOP = '#ab2926';
const GLOW_HEIGHT = 120;
const EMBER_COUNT = 12;

export function fireLayout(width, back)
{
    let flames;
    let i;
    let x;
    let offset;
    let scale;
    let frame;
    let half_width;

    flames = [];
    offset = 0;
    if (back)
        offset = SPACING / 2;
    frame = FIRE_FRAMES.front_0;
    for (i = 0; i <= Math.ceil((width + offset) / SPACING); i++)
    {
        x = i * SPACING - offset;
        scale = FLAME_SCALE * (0.85 + 0.3 * ((i * 17 + offset) % 23) / 22);
        if (back)
            scale *= 0.82;
        half_width = frame.w * scale / 2;
        if (x + half_width <= 0 || x - half_width >= width)
            continue;
        flames.push({
            left: x - half_width, width: 2 * half_width, scale,
            phase: FRAME_COUNT * ((i * 37 + offset * 4) % 101) / 101,
        });
    }
    return (flames);
}

export function fireFrameIndex(time, phase)
{
    return (Math.floor(time / FRAME_TIME + phase) % FRAME_COUNT);
}

function fireFrames(layer)
{
    let frames;
    let i;

    frames = [];
    for (i = 0; i < FRAME_COUNT; i++)
        frames.push(FIRE_FRAMES[layer + '_' + i]);
    return (frames);
}

function drawRow(ctx, atlas, flames, frames, base_y, height, time)
{
    let flame;
    let frame;
    let top;

    for (flame of flames)
    {
        frame = frames[fireFrameIndex(time, flame.phase)];
        top = base_y - frame.base_y * flame.scale;
        if (top >= height || top + frame.h * flame.scale <= 0)
            continue;
        drawFrame(ctx, atlas, frame, flame.left, top, flame.width, frame.h * flame.scale);
    }
}

function drawRipples(ctx, width, y, depth, time)
{
    let i;
    let wave;
    let centre;

    ctx.strokeStyle = '#ff7246';
    ctx.lineWidth = 1.2;
    for (i = 0; i < 3; i++)
    {
        wave = Math.sin(time * 1.1 + i * 2.4);
        centre = y + depth * (i + 1) / 4 + wave * 1.4;
        ctx.globalAlpha = 0.10 + 0.045 * wave;
        ctx.beginPath();
        ctx.moveTo(0, centre);
        ctx.bezierCurveTo(width / 3, centre - 3 * wave, width * 2 / 3, centre + 3 * wave, width, centre);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

function drawEmbers(ctx, width, height, surface_y, time)
{
    let i;
    let age;
    let x;
    let y;
    let size;

    for (i = 0; i < EMBER_COUNT; i++)
    {
        age = (time * (0.66 + i % 4 * 0.09) + i * 0.618) % 1;
        x = width * (i + 0.5) / EMBER_COUNT + Math.sin(time * 1.7 + i * 2.3) * 11;
        y = surface_y - 8 - age * (63 + i % 5 * 9);
        size = 1.3 + i % 3 * 0.5;
        if (y < -size * 2 || y > height + size * 2)
            continue;
        ctx.globalAlpha = Math.sin(Math.PI * age) * 0.8;
        ctx.fillStyle = '#ff773b65';
        ctx.fillRect(x - size, y - size, 2 * size, 2 * size);
        ctx.fillStyle = '#ffe2a6';
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
}

export function createRisingFire(ctx, atlas, width)
{
    let front;
    let back;
    let front_frames;
    let back_frames;
    let glow;
    let lip;
    let body;

    front = fireLayout(width, false);
    back = fireLayout(width, true);
    front_frames = fireFrames('front');
    back_frames = fireFrames('back');
    glow = ctx.createLinearGradient(0, -GLOW_HEIGHT, 0, 0);
    glow.addColorStop(0, '#ff7a3000');
    glow.addColorStop(0.54, '#ff7a301c');
    glow.addColorStop(1, '#ff7a3066');
    lip = ctx.createLinearGradient(0, 0, 0, LIP_DEPTH);
    lip.addColorStop(0, '#ab292600');
    lip.addColorStop(1, BODY_TOP);
    body = ctx.createLinearGradient(0, 0, 0, 1);
    body.addColorStop(0, BODY_TOP);
    body.addColorStop(0.42, '#811c22');
    body.addColorStop(1, '#420f1d');

    return (function drawRisingFire(height, death_line_y, time)
    {
        let surface_y;
        let body_y;
        let depth;

        // The collision line sits at the viewport edge. Leave a visible lip above it.
        surface_y = death_line_y - SURFACE_LIP;
        if (surface_y - GLOW_HEIGHT >= height)
            return;
        ctx.save();
        if (surface_y > 0)
        {
            ctx.translate(0, surface_y);
            ctx.fillStyle = glow;
            ctx.fillRect(0, -GLOW_HEIGHT, width, GLOW_HEIGHT);
            ctx.translate(0, -surface_y);
        }
        drawRow(ctx, atlas, back, back_frames, surface_y + 8, height, time);
        drawRow(ctx, atlas, front, front_frames, surface_y + 10, height, time);
        body_y = surface_y + LIP_DEPTH;
        depth = height - body_y;
        if (surface_y < height && body_y > 0)
        {
            ctx.translate(0, surface_y);
            ctx.fillStyle = lip;
            ctx.fillRect(0, 0, width, LIP_DEPTH);
            ctx.translate(0, -surface_y);
        }
        if (depth > 0)
        {
            ctx.save();
            ctx.translate(0, body_y);
            ctx.scale(1, depth);
            ctx.fillStyle = body;
            ctx.fillRect(0, 0, width, 1);
            ctx.restore();
            if (depth > 6)
                drawRipples(ctx, width, body_y, depth, time);
        }
        drawEmbers(ctx, width, height, surface_y, time);
        ctx.restore();
    });
}
