import { PROJECTILE_FRAMES } from '../../boss-frames.js';
import { windSpeed } from '../../boss/sailwing.js';
import { drawFrame } from '../sprites.js';

function streaks(ctx, game, progress)
{
    let width;
    let x;
    let y;
    let i;

    width = game.params.rules.width;
    if (game.attack.direction < 0)
    {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
    }
    ctx.globalAlpha = 0.65 * progress;
    ctx.beginPath();
    for (i = 0; i < 23; i++)
    {
        x = (game.tick * 3 + i * 197) % (width + 128) - 128;
        y = (0.4 + i * 0.022) * game.viewHeight;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 95, y);
        if (i % 3 === 0)
        {
            ctx.lineTo(x + 84, y - 6);
            ctx.moveTo(x + 95, y);
            ctx.lineTo(x + 84, y + 6);
        }
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#285581';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#e2fcff';
    ctx.stroke();
}

function chain(ctx, atlas, threat, direction, warning)
{
    let width;
    let x;

    width = threat.rx * 2;
    ctx.translate(threat.x - direction * threat.rx, threat.y);
    ctx.scale(direction, 1);
    if (warning)
    {
        ctx.fillStyle = '#84254330';
        ctx.fillRect(0, -threat.ry, width, 2 * threat.ry);
        ctx.fillStyle = '#8a2039';
        ctx.fillRect(0, -2, width, 4);
        ctx.fillStyle = '#ffcd62';
        ctx.fillRect(0, -1, width, 2);
        width = 50;
    }
    for (x = width - 25; x > -25; x -= 38)
    {
        ctx.save();
        ctx.translate(x, 0);
        ctx.rotate(0.64);
        drawFrame(ctx, atlas, PROJECTILE_FRAMES.chain, -23, -19, 46, 38);
        ctx.restore();
    }
}

function column(ctx, atlas, threat, warning, progress)
{
    let width;
    let height;
    let y;

    width = threat.rx * 2;
    height = threat.ry * 2;
    ctx.translate(threat.x - threat.rx, 0);
    ctx.globalAlpha = 0.14 + progress * 0.36;
    ctx.fillStyle = '#85ebff';
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#a7ffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, width, height);
    if (warning)
    {
        drawFrame(ctx, atlas, PROJECTILE_FRAMES.lightning, 15, height * 0.32, 24, 75);
        return;
    }
    for (y = 0; y < height; y += 124)
        drawFrame(ctx, atlas, PROJECTILE_FRAMES.lightning, -3, y, width + 6, 154);
}

function aim(ctx, angle, length, progress)
{
    ctx.rotate(-angle);
    ctx.globalAlpha = 0.58 + 0.42 * progress;
    ctx.fillStyle = '#572539';
    ctx.fillRect(-3, 0, 6, length);
    ctx.fillStyle = '#ffcc62';
    ctx.fillRect(-1, 0, 2, length);
}

function projectile(ctx, atlas, threat, tick)
{
    let frame;
    let size;

    frame = PROJECTILE_FRAMES[threat.kind];
    size = threat.rx * 2;
    ctx.translate(threat.x, threat.y);
    if (threat.kind === 'gear')
        ctx.rotate(Math.sign(threat.speed) * tick * 0.052);
    else
    {
        ctx.rotate(-threat.angle - 0.65);
        size += 10;
        if (threat.kind === 'bolt')
            ctx.rotate(Math.PI);
    }
    if (threat.kind === 'bolt')
    {
        ctx.fillStyle = '#ffaf483d';
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, 2 * Math.PI);
        ctx.fill();
    }
    if (threat.kind === 'shard')
    {
        ctx.fillStyle = '#322762';
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 16, 0.57, 0, 2 * Math.PI);
        ctx.fill();
    }
    drawFrame(ctx, atlas, frame, -size / 2, -size / 2, size, size);
}

function spiral(ctx, attack, y, progress)
{
    let arm;
    let i;
    let angle;
    let radius;

    ctx.translate(attack.x, y);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#663376';
    ctx.fillStyle = '#faffff';
    for (arm of [-1, 1])
    {
        for (i = 0; i < 8; i++)
        {
            radius = arm * (45 + i * 17);
            angle = attack.direction * (progress * 1.6 - i * 0.32 - 0.9);
            ctx.beginPath();
            ctx.arc(radius * Math.sin(angle), radius * Math.cos(angle), 10 - i * 0.55, 0, 2 * Math.PI);
            ctx.stroke();
            ctx.fill();
        }
    }
}

export function drawPatterns(ctx, atlas, game)
{
    let attack;
    let warning;
    let progress;
    let threat;
    let angle;

    attack = game.attack;
    warning = game.tick < attack.launch;
    progress = Math.min(1, (game.tick - attack.start) / (attack.launch - attack.start));
    if (windSpeed(game) || (warning && (attack.kind === 'wind' || attack.kind === 'spiral')))
    {
        ctx.save();
        streaks(ctx, game, progress);
        ctx.restore();
    }
    if (warning && attack.kind === 'spiral')
    {
        ctx.save();
        spiral(ctx, attack, game.boss.y, progress);
        ctx.restore();
    }
    for (threat of game.threats)
    {
        ctx.save();
        if (threat.kind === 'chain')
            chain(ctx, atlas, threat, attack.direction, warning);
        else if (threat.kind === 'lightning')
            column(ctx, atlas, threat, warning, progress);
        else if (warning)
        {
            ctx.translate(threat.x, threat.y);
            if (threat.kind === 'bolt')
                aim(ctx, threat.angle, game.viewHeight * 1.2, progress);
            else
            {
                angle = Math.atan2(threat.speed, game.viewHeight * 0.82 * 120 / attack.duration);
                aim(ctx, angle, 165, progress);
                drawFrame(ctx, atlas, PROJECTILE_FRAMES.gear, -22, 85 + 42 * progress, 44, 44);
            }
        }
        else
            projectile(ctx, atlas, threat, game.tick);
        ctx.restore();
    }
}
