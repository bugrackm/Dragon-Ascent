import { KOR_FRAMES } from '../kor-frames.js';
import { createKor, fireBedRise, stepKor } from '../kor-motion.js';
import { drawParticles } from './fire.js';
import { drawFrame } from './sprites.js';

// Deep enough to hide the back bed, the taller of the two, at full pressure.
const BED_DEPTH = 84;
const BED_HEIGHT = 137;
// The bed's solid crest sits this far below the top of its frame.
const CREST = 24;

function layerFrames(layer)
{
    let frames;
    let i;

    frames = [];
    for (i = 0; i < 6; i++)
        frames.push(KOR_FRAMES[layer + '_' + i]);
    return (frames);
}

const FRONT = layerFrames('tongue');
const DEEP = layerFrames('deep');

function drawTongues(ctx, atlas, tongues, frames, tallest, base_y, height)
{
    let tongue;
    let frame;
    let scale;
    let i;

    for (i = 0; i < tongues.length; i++)
    {
        tongue = tongues[i];
        if (tongue.alpha <= 0.01 || tongue.height < 2 || base_y - tongue.lift - tongue.height >= height)
            continue;
        frame = frames[tongue.shape];
        scale = tongue.height / tallest;
        ctx.save();
        // Shear around the root: the foot stays in the bed while the tip sways.
        ctx.transform(tongue.flip * tongue.squeeze, 0, -tongue.sway, 1, tongue.x, base_y - tongue.lift);
        ctx.globalAlpha = tongue.alpha;
        drawFrame(ctx, atlas, frame, -frame.w * scale / 2, -frame.h * scale, frame.w * scale, frame.h * scale);
        ctx.restore();
    }
}

function drawBed(ctx, atlas, width, top, shift, stretch)
{
    let left;

    left = -((shift % width + width) % width);
    drawFrame(ctx, atlas, KOR_FRAMES.bed, left, top, width, BED_HEIGHT * stretch);
    if (left < 0)
        drawFrame(ctx, atlas, KOR_FRAMES.bed, left + width, top, width, BED_HEIGHT * stretch);
}

function heatGlow(ctx)
{
    let glow;

    glow = ctx.createLinearGradient(0, -190, 0, 0);
    glow.addColorStop(0, '#ff742400');
    glow.addColorStop(0.5, '#f0521a30');
    glow.addColorStop(1, '#ff8a1eb8');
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
        let breath;
        let crest;

        if (line - 190 >= height)
            return;
        stepKor(kor, time, danger, hurry, seed, age);
        // Only the picture starts below the edge; the death line itself never moves.
        bed = fireBedRise(age);
        line += (1 - bed) * BED_DEPTH - surge;
        breath = Math.sin(time * 1.7);
        crest = line - 34 - 7 * kor.intensity;
        ctx.save();
        ctx.translate(0, line);
        ctx.globalAlpha = (0.62 + 0.1 * breath + 0.28 * kor.intensity) * bed;
        ctx.fillStyle = glow;
        ctx.fillRect(0, -190, width, 190);
        ctx.translate(0, -line);
        ctx.globalAlpha = 1;
        drawTongues(ctx, atlas, kor.deep, DEEP, DEEP[0].h, crest + 14, height);
        drawBed(ctx, atlas, width, crest - CREST - 13 - 2 * breath, 170 - kor.clock * 11, 1);
        drawTongues(ctx, atlas, kor.front, FRONT, FRONT[0].h, crest + 24, height);
        drawBed(ctx, atlas, width, crest - CREST + 10, kor.clock * 19, 1 + 0.05 * breath);
        if (crest + BED_HEIGHT - CREST < height)
        {
            ctx.fillStyle = '#2b0509';
            ctx.fillRect(0, crest + BED_HEIGHT - CREST - 4, width, height - crest - BED_HEIGHT + CREST + 4);
        }
        ctx.translate(0, line);
        drawParticles(ctx, kor.sparks, spark_glow, 0, 0, 1.5);
        ctx.restore();
    });
}
