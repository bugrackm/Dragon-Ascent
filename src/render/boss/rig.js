import { PROJECTILE_FRAMES } from '../../boss-frames.js';
import { holdingThrow } from '../../boss/patterns.js';
import { createRigPose, RIGS, sampleRig } from '../../boss/rig.js';
import { drawFrame } from '../sprites.js';

const DEG = Math.PI / 180;
// Bring the throwing arm across the chest, under its pauldron gear.
const THROW_ORDER = [0, 2, 1, 3, 4];
const CRACKS = {
    meander: [330, 345, 491, 330, 410, 255, 455, 168],
    sailwing: [83, 219, 186, 216, 135, 270, 137, 158],
    thunderanvil: [347, 174, 595, 174, 433, 330, 516, 335],
};

function embers(ctx, cracks, time)
{
    let i;
    let j;
    let t;
    let x;
    let y;
    let size;

    ctx.save();
    ctx.fillStyle = '#ffb137';
    for (i = 0; i < 16; i++)
    {
        j = i % 4 * 2;
        t = (time * (1.1 + i % 3 * 0.25) + i * 0.38197) % 1;
        x = cracks[j] + t * (Math.sin(i * 31) * 60 + Math.sin(t * 8) * 12);
        y = cracks[j + 1] - t * (118 + i % 5 * 18);
        size = (1 - t) * 9;
        ctx.globalAlpha = Math.sin(t * Math.PI);
        ctx.fillRect(x, y, size, size * 1.6);
    }
    ctx.restore();
}

function glow(ctx, color)
{
    let gradient;

    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(0.35, color);
    gradient.addColorStop(1, '#fff0');
    return (gradient);
}

function pulse(ctx, gradient, x, y, radius, strength)
{
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radius, radius);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = strength;
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
}

function effects(ctx, game, state, fire, spark, motion)
{
    let strength;

    if (state.ending)
        return;
    if (state.rage && motion)
        embers(ctx, CRACKS[game.id], state.time);
    if (state.clip === 'ember' && state.age < 0.15)
    {
        strength = 1 - Math.abs(state.age);
        if (state.age > 0)
            strength = 1 - state.age / 0.15;
        if (motion)
            strength *= 0.72 + 0.28 * Math.cos(state.age * Math.PI * 4);
        pulse(ctx, fire, 412, 164, 106, strength);
        pulse(ctx, fire, 412, 308, 172, strength);
    }
    if (state.clip === 'lightning' && state.age >= 0 && state.age < 0.21)
    {
        strength = 1 - Math.abs(state.age - 0.09) / 0.12;
        pulse(ctx, spark, 475, 299, 179, strength);
    }
}

function transform(ctx, joint, x, y)
{
    ctx.translate(x + joint.x, y + joint.y);
    ctx.rotate(joint.angle * DEG);
    ctx.scale(1, joint.scale_y);
}

function paintPart(ctx, atlas, flash, frame, alpha)
{
    let x;
    let y;

    x = -frame.px * frame.width / frame.w;
    y = -frame.py * frame.height / frame.h;
    drawFrame(ctx, atlas, frame, x, y, frame.width, frame.height);
    if (alpha > 0)
    {
        ctx.globalAlpha = alpha;
        drawFrame(ctx, flash, frame, x, y, frame.width, frame.height);
    }
}

function drawParts(ctx, rig, pose, atlas, flash, projectiles)
{
    let alpha;
    let front;
    let z;
    let i;
    let part;
    let frame;
    let size;

    alpha = 0.48 * (1 - pose.state.hit_ticks / 7);
    front = pose.state.clip === 'bolt' && pose.parts[1].x > 40;
    for (z = 0; z < rig.parts.length; z++)
    {
        i = front ? THROW_ORDER[z] : z;
        part = rig.parts[i];
        ctx.save();
        if (part.parent)
            transform(ctx, pose.parts[i], part.attach[0], part.attach[1]);
        else
            ctx.translate(part.attach[0], part.attach[1]);
        if (part.mirror)
            ctx.scale(-1, 1);
        if (part.frame)
        {
            size = part.size;
            drawFrame(ctx, projectiles, PROJECTILE_FRAMES[part.frame], -size / 2, -size / 2, size, size);
        }
        else
        {
            frame = pose.state.rage ? part.rage : part.file;
            paintPart(ctx, atlas, flash, frame, alpha);
        }
        ctx.restore();
    }
}

function placeRoot(ctx, game, rig, pose)
{
    let root;
    let pivot;
    let scale;
    let x;
    let y;
    let angle;

    root = pose.parts[rig.root];
    pivot = rig.parts[rig.root].attach;
    scale = game.boss.scale * rig.scale;
    ctx.translate(game.boss.x + pose.shake, game.boss.y);
    ctx.scale(scale, scale);
    x = pivot[0] - rig.center[0];
    y = pivot[1] - rig.center[1];
    // Keep the emission point fixed even when the torso rolls around its feet.
    if (holdingThrow(game))
    {
        angle = root.angle * DEG;
        x = x * Math.cos(angle) - y * root.scale_y * Math.sin(angle);
    }
    transform(ctx, root, x, y);
    ctx.translate(-pivot[0], -pivot[1]);
}

export function shakeArena(ctx, game)
{
    let age;
    let offset;

    if (game.attack?.kind !== 'rock' || game.state !== 'running')
        return;
    age = (game.tick - game.attack.launch) * game.params.rules.step - 0.12;
    if (age < 0 || age >= 0.15)
        return;
    offset = 4 * Math.cos(age * 98) * (1 - age / 0.15);
    ctx.translate(0, offset - 4);
    ctx.scale(1, 1 + 8 / game.viewHeight);
}

export function createRigPainter(ctx, atlas, flash, projectiles)
{
    let pose;
    let fire;
    let spark;
    let end_time;

    pose = createRigPose();
    fire = glow(ctx, '#ff721e');
    spark = glow(ctx, '#69cfff');
    end_time = 0;

    return (function paintRig(game, motion, dt = 0)
    {
        let rig;

        rig = RIGS[game.id];
        if (game.state === 'running')
            end_time = 0;
        else
            end_time = Math.min(0.72, end_time + dt);
        sampleRig(game, end_time, motion, pose);
        ctx.save();
        placeRoot(ctx, game, rig, pose);
        drawParts(ctx, rig, pose, atlas, flash, projectiles);
        effects(ctx, game, pose.state, fire, spark, motion);
        ctx.restore();
    });
}
