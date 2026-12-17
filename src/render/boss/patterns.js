import { PROJECTILE_FRAMES } from '../../boss-frames.js';
import { windSpeed } from '../../boss/sailwing.js';
import { drawFrame } from '../sprites.js';
import { glint, glow } from './light.js';
import { drawColumn } from './lightning.js';

export function drawWind(ctx, game, motion)
{
    let width;
    let x;
    let y;
    let i;
    let length;
    let time;
    let bend;

    if (!windSpeed(game))
        return;
    width = game.params.rules.width;
    time = motion ? game.tick * game.params.rules.step : 0;
    ctx.save();
    if (game.attack.direction < 0)
    {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
    }
    ctx.lineCap = 'round';
    for (i = 0; i < 25; i++)
    {
        x = (time * (325 + i % 5 * 65) + i * 197) % (width + 193) - 193;
        y = (0.414 + i * 0.019) * game.viewHeight;
        length = 47 + i * 43 % 98;
        bend = 12 * Math.sin(time * 4 + i);
        ctx.globalAlpha = 0.58 + 0.21 * Math.sin(time * 3 + i);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + length / 2, y + bend, x + length, y);
        if (i % 4 === 1)
        {
            ctx.quadraticCurveTo(x + length + 28, y - 5, x + length + 14, y - 19);
            ctx.quadraticCurveTo(x + length + 1, y - 28, x + length - 2, y - 14);
        }
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#265b85';
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#dbffff';
        ctx.stroke();
        if (i % 4 === 1)
            continue;
        ctx.fillStyle = '#edffff';
        ctx.beginPath();
        ctx.ellipse(x + length + 11, y - bend * 0.12, 6, 2, -bend * 0.017, 0, Math.PI * 2);
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#4083ae';
        ctx.stroke();
        ctx.fill();
        ctx.fillRect(x + length + 24, y - bend * 0.22, 3, 3);
    }
    ctx.restore();
}

function chain(ctx, atlas, threat, direction, time, fx)
{
    let width;
    let x;
    let shine;

    width = threat.rx * 2;
    ctx.translate(threat.x - direction * threat.rx, threat.y);
    ctx.scale(direction, 1);
    for (x = width - 25; x > -25; x -= 38)
    {
        ctx.save();
        ctx.translate(x, 0);
        ctx.rotate(0.64);
        drawFrame(ctx, atlas, PROJECTILE_FRAMES.chain, -23, -19, 46, 38);
        ctx.restore();
        shine = Math.max(0, Math.cos((width - x) * 0.024 - time * 14)) ** 6;
        glow(ctx, fx.fire, x + 11, -6, 20, 15, shine * 0.63);
        glint(ctx, x + 11, -6, 2 + shine * 11);
    }
}

function sparks(ctx, time, size)
{
    let i;
    let x;
    let y;
    let t;

    ctx.beginPath();
    for (i = 0; i < 7; i++)
    {
        t = (time * 4 + i * 0.38197) % 1;
        x = Math.cos(i * 53) * size * (0.75 + 0.56 * t);
        y = -t * (21 + i * 11 % 22);
        ctx.moveTo(x, y);
        ctx.lineTo(x * 0.87, y + 6);
    }
    ctx.strokeStyle = '#ff6200';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#fff5af';
    ctx.lineWidth = 1.5;
    ctx.stroke();
}

function metal(ctx, atlas, threat, time, fx, motion)
{
    let gear;
    let angle;
    let size;
    let shine;
    let radius;

    gear = threat.kind === 'gear';
    radius = threat.rx;
    size = radius * 2;
    if (gear)
        angle = Math.sign(threat.speed) * time * 6.24;
    else
    {
        ctx.rotate(-threat.angle);
        angle = Math.PI - 0.65 + time * 9;
        size += 10;
    }
    glow(ctx, fx.fire, 0, 0, size, size, 0.44);
    if (motion)
        sparks(ctx, time, radius);
    ctx.rotate(angle);
    drawFrame(ctx, atlas, PROJECTILE_FRAMES[threat.kind], -size / 2, -size / 2, size, size);
    shine = 0.65 + 0.35 * Math.cos(time * 13);
    if (gear)
    {
        ctx.rotate(-angle);
        ctx.beginPath();
        ctx.arc(0, 0, 10, -2.9, -1);
        ctx.strokeStyle = '#fff5ba';
        ctx.lineWidth = 1.8;
        ctx.stroke();
    }
    else
        ctx.rotate(-Math.PI / 4);
    glow(ctx, fx.fire, 0, -radius * 0.72, 14, 9, shine);
    glint(ctx, 0, -radius * 0.72, 10 * shine);
}

function shard(ctx, atlas, threat, time, fx)
{
    let size;
    let pulse;

    size = threat.rx * 2 + 10;
    pulse = 0.7 + 0.2 * Math.cos(time * 8 + threat.angle);
    ctx.rotate(-threat.angle - 0.65);
    glow(ctx, fx.cyan, 0, 0, 28, 32, pulse * 0.6);
    ctx.fillStyle = '#322762';
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 16, 0.57, 0, 2 * Math.PI);
    ctx.fill();
    drawFrame(ctx, atlas, PROJECTILE_FRAMES.shard, -size / 2, -size / 2, size, size);
    glow(ctx, fx.cyan, 4, -6, 14, 12, pulse * 0.55);
    glint(ctx, 6, -7, 9 * pulse);
}

export function drawPattern(ctx, atlas, game, fx, index, motion)
{
    let threat;
    let time;

    threat = game.threats[index];
    time = motion ? (game.tick - game.attack.launch) * game.params.rules.step : 0;
    if (threat.kind === 'chain')
        chain(ctx, atlas, threat, game.attack.direction, time, fx);
    else if (threat.kind === 'lightning')
        drawColumn(ctx, atlas, game, threat, fx, index, motion);
    else
    {
        ctx.translate(threat.x, threat.y);
        if (threat.kind === 'shard')
            shard(ctx, atlas, threat, time, fx);
        else
            metal(ctx, atlas, threat, time, fx, motion);
    }
}
