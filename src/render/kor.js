import { KOR_FRAMES } from '../kor-frames.js';
import { createKor, fireBedRise, stepKor } from '../kor-motion.js';
import { drawParticles } from './fire.js';
import { drawFrame } from './sprites.js';

// Atlas pixels to playfield units; the lava strip is exactly one playfield wide.
const SCALE = 540 / KOR_FRAMES.bed.w;
const BED_HEIGHT = KOR_FRAMES.bed.h * SCALE;
const CREST = 37;
// Deep enough to hide the back wave, the taller of the two, at full pressure.
const BED_DEPTH = 58;
const FOOT = 17;

function tongueFrames(layer)
{
    let frames;
    let i;

    frames = [];
    for (i = 0; i < 6; i++)
        frames.push(KOR_FRAMES[layer + '_' + i]);
    return (frames);
}

const FRONT = tongueFrames('tongue');
const DEEP = tongueFrames('deep');

function drawTongues(ctx, atlas, tongues, frames, size, foot, height)
{
    let tongue;
    let frame;
    let scale;
    let width;
    let tall;
    let i;

    if (foot - 90 >= height)
        return;
    for (i = 0; i < tongues.length; i++)
    {
        tongue = tongues[i];
        if (tongue.rise < 0.05)
            continue;
        frame = frames[tongue.shape];
        scale = SCALE * size * tongue.size;
        // Thin while it leaps, plump at its height.
        width = frame.w * scale * (0.8 + 0.2 * tongue.rise);
        tall = frame.h * scale * tongue.rise;
        ctx.save();
        // Shear around the root: the foot stays in the lava while the tip sways.
        ctx.transform(tongue.flip, 0, -tongue.sway, 1, tongue.x, foot);
        drawFrame(ctx, atlas, frame, -width / 2, -tall, width, tall);
        ctx.restore();
    }
}

function drawWave(ctx, atlas, frame, width, top, shift)
{
    let left;

    left = -((shift % width + width) % width);
    // One unit of overlap hides the soft edge where the strip repeats.
    drawFrame(ctx, atlas, frame, left, top, width + 1, BED_HEIGHT);
    if (left < 0)
        drawFrame(ctx, atlas, frame, left + width, top, width + 1, BED_HEIGHT);
}

function heatGlow(ctx)
{
    let glow;

    glow = ctx.createLinearGradient(0, -150, 0, 0);
    glow.addColorStop(0, '#ff742400');
    glow.addColorStop(0.55, '#f0521a2b');
    glow.addColorStop(1, '#ff8a1e9c');
    return (glow);
}

export function createKorPainter(ctx, atlas, width, spark_glow = '#ffcf65')
{
    let kor;
    let glow;

    kor = createKor(width);
    glow = heatGlow(ctx);

    return (function drawKor(height, line, time, danger = 0, hurry = false, seed = 0, age = Infinity, surge = 0)
    {
        let bed;
        let front;
        let back;
        let bottom;

        if (line - 150 >= height)
            return;
        stepKor(kor, time, danger, hurry, seed, age);
        // Only the picture starts below the edge; the death line itself never moves.
        bed = fireBedRise(age);
        line += (1 - bed) * BED_DEPTH - surge;
        front = line - CREST - 6 * kor.intensity + 2.5 * Math.sin(time * 1.7);
        back = line - CREST - 9 - 8 * kor.intensity + 2.5 * Math.sin(time * 1.3 + 2);
        bottom = front + BED_HEIGHT - 1;
        ctx.save();
        ctx.translate(0, line);
        ctx.globalAlpha = (0.7 + 0.3 * kor.intensity) * bed;
        ctx.fillStyle = glow;
        ctx.fillRect(0, -150, width, 150);
        ctx.translate(0, -line);
        ctx.globalAlpha = 1;
        drawTongues(ctx, atlas, kor.deep, DEEP, 0.76, back + FOOT, height);
        drawWave(ctx, atlas, KOR_FRAMES.deep_bed, width, back, 220 - kor.clock * 14);
        drawTongues(ctx, atlas, kor.front, FRONT, 0.8, front + FOOT, height);
        drawWave(ctx, atlas, KOR_FRAMES.bed, width, front, kor.clock * 24);
        if (bottom < height)
        {
            ctx.fillStyle = '#45000f';
            ctx.fillRect(0, bottom, width, height - bottom);
        }
        ctx.translate(0, line);
        drawParticles(ctx, kor.sparks, spark_glow, 0, 0, 1.5);
        ctx.restore();
    });
}
