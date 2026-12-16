import { PROJECTILE_FRAMES } from '../../boss-frames.js';
import { windSpeed } from '../../boss/sailwing.js';
import { drawFrame } from '../sprites.js';

function streaks(ctx, game)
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
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    for (i = 0; i < 23; i++)
    {
        x = (game.tick * 3 + i * 197) % (width + 128) - 128;
        y = (0.4 + i * 0.022) * game.viewHeight;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 95, y);
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#285581';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#e2fcff';
    ctx.stroke();
}

function chain(ctx, atlas, threat, direction)
{
    let width;
    let x;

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
    }
}

function column(ctx, atlas, threat)
{
    let width;
    let height;
    let y;

    width = threat.rx * 2;
    height = threat.ry * 2;
    ctx.translate(threat.x - threat.rx, 0);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#85ebff';
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#a7ffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, width, height);
    for (y = 0; y < height; y += 124)
        drawFrame(ctx, atlas, PROJECTILE_FRAMES.lightning, -3, y, width + 6, 154);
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

export function drawPatterns(ctx, atlas, game)
{
    let threat;

    if (windSpeed(game))
    {
        ctx.save();
        streaks(ctx, game);
        ctx.restore();
    }
    for (threat of game.threats)
    {
        ctx.save();
        if (threat.kind === 'chain')
            chain(ctx, atlas, threat, game.attack.direction);
        else if (threat.kind === 'lightning')
            column(ctx, atlas, threat);
        else
            projectile(ctx, atlas, threat, game.tick);
        ctx.restore();
    }
}
