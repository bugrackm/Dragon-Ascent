import { clamp } from '../../params.js';
import { DANGER } from '../../theme.js';

const gradients = new WeakMap();

function paints(ctx)
{
    let colors;
    let edge;
    let sweep;
    let gold;

    colors = gradients.get(ctx);
    if (colors)
        return (colors);
    edge = ctx.createLinearGradient(0, 0, 0, 1);
    edge.addColorStop(0, '#ff4611eb');
    edge.addColorStop(1, '#ff521000');
    sweep = ctx.createLinearGradient(-45, 0, 0, 0);
    sweep.addColorStop(0, '#ff582200');
    sweep.addColorStop(0.83, '#ff8b28aa');
    sweep.addColorStop(1, '#ffed99');
    gold = ctx.createLinearGradient(0, -13, 0, 13);
    gold.addColorStop(0, '#ffd563');
    gold.addColorStop(0.49, '#fffde0');
    gold.addColorStop(0.5, '#ffaf28');
    gold.addColorStop(1, '#fa5921');
    colors = { edge, sweep, gold };
    gradients.set(ctx, colors);
    return (colors);
}

export function warningPhase(game, motion)
{
    let attack;
    let progress;
    let elapsed;
    let remaining;
    let offset;
    let glow;
    let flash;

    attack = game.attack;
    progress = clamp((game.tick - attack.start) / (attack.launch - attack.start), 0, 1);
    elapsed = (game.tick - attack.start) * game.params.rules.step;
    remaining = (attack.launch - game.tick) * game.params.rules.step;
    offset = 0;
    glow = 0.75;
    flash = 0;
    if (motion)
    {
        offset = elapsed * 21;
        glow += 0.25 * Math.cos(2 * Math.PI * (progress + 1.5 * progress * progress));
        if (remaining > 0 && remaining < 0.15)
            flash = 0.34 * Math.sin(Math.PI * remaining / 0.15);
    }
    return ({ progress, offset, glow, flash });
}

function stripes(ctx, length, half, offset)
{
    let x;
    let gap;

    gap = half < 8 ? 14 : 34;
    ctx.beginPath();
    for (x = offset % gap - gap; x < length + half * 2; x += gap)
    {
        ctx.moveTo(x, -half);
        ctx.lineTo(x - half * 2, half);
    }
    ctx.lineWidth = gap * 0.39;
    ctx.strokeStyle = '#ff4c1e';
    ctx.globalAlpha = 0.16;
    ctx.stroke();
}

function edges(ctx, length, half, glow)
{
    let depth;

    depth = Math.min(half, 28);
    ctx.globalAlpha = glow;
    ctx.fillStyle = paints(ctx).edge;
    ctx.save();
    ctx.translate(0, -half);
    ctx.scale(1, depth);
    ctx.fillRect(0, 0, length, 1);
    ctx.restore();
    ctx.save();
    ctx.translate(0, half);
    ctx.scale(1, -depth);
    ctx.fillRect(0, 0, length, 1);
    ctx.restore();
    ctx.strokeStyle = '#a52d1b';
    ctx.lineWidth = Math.min(7, half);
    ctx.strokeRect(0, -half, length, half * 2);
    ctx.strokeStyle = '#ffcf69';
    ctx.lineWidth = Math.min(3, half * 0.5);
    ctx.strokeRect(0, -half, length, half * 2);
}

// Local x runs from the attack origin to the far end of the warning.
function lane(ctx, length, half, phase)
{
    let x;

    x = length * phase.progress;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, -half, length, half * 2);
    ctx.clip();
    if (phase.progress < 1)
    {
        ctx.fillStyle = '#b92d152e';
        ctx.fillRect(0, -half, length, half * 2);
        stripes(ctx, length, half, phase.offset);
        edges(ctx, length, half, phase.glow);
        if (phase.flash > 0)
        {
            ctx.globalAlpha = phase.flash;
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, -half, length, half * 2);
        }
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(x, 0);
    ctx.fillStyle = paints(ctx).sweep;
    ctx.fillRect(-45, -half, 45, half * 2);
    ctx.restore();
    ctx.fillStyle = '#ffffdf';
    ctx.fillRect(x - 2, -half, 4, half * 2);
    ctx.restore();
}

function badge(ctx, image, x, y, size, phase)
{
    let start;

    if (phase.progress === 1)
        return;
    ctx.drawImage(image, x - size / 2, y - size / 2, size, size);
    // The ring remains visible even when an aimed ray ends off screen.
    start = -Math.PI / 2;
    ctx.beginPath();
    ctx.arc(x, y, size * 0.455, start, start + phase.progress * 2 * Math.PI);
    ctx.strokeStyle = '#fff6b3';
    ctx.lineWidth = 2;
    ctx.stroke();
}

function arrow(ctx, x, size)
{
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(size, size);
    ctx.beginPath();
    ctx.moveTo(-52, 0);
    ctx.lineTo(10, -4);
    ctx.quadraticCurveTo(8, -10, -2, -16);
    ctx.quadraticCurveTo(17, -13, 36, 0);
    ctx.quadraticCurveTo(17, 13, -2, 16);
    ctx.quadraticCurveTo(8, 10, 10, 4);
    ctx.closePath();
    ctx.strokeStyle = '#762014';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#ffda79';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = paints(ctx).gold;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(36, 0);
    ctx.strokeStyle = '#fff9ce';
    ctx.stroke();
    ctx.restore();
}

function sweep(ctx, game, phase, image)
{
    let attack;
    let threat;
    let width;
    let length;
    let half;
    let y;
    let sign;
    let size;

    attack = game.attack;
    width = game.params.rules.width;
    threat = game.threats[0];
    sign = attack.direction;
    if (attack.kind === 'fist')
    {
        length = threat.right - threat.left;
        sign = attack.fromLeft ? 1 : -1;
        half = threat.ry;
        y = threat.y;
    }
    else if (attack.kind === 'chain')
    {
        // At release the live chain retracts to zero at the wall.
        length = phase.progress === 1 ? width - 96 : threat.rx * 2;
        half = threat.ry;
        y = threat.y;
    }
    else
    {
        length = width;
        half = 0.242 * game.viewHeight;
        y = 0.4 * game.viewHeight + half;
    }
    ctx.save();
    ctx.translate(sign < 0 ? width : 0, y);
    ctx.scale(sign, 1);
    lane(ctx, length, half, phase);
    size = Math.min(56, half * 2);
    if (phase.progress < 1)
        arrow(ctx, 148 + phase.offset * 3, size / 44);
    ctx.restore();
    badge(ctx, image, sign < 0 ? width - 48 : 48, y, size, phase);
}

function columns(ctx, game, phase, image)
{
    let threat;
    let top;
    let height;

    for (threat of game.threats)
    {
        top = 0;
        if (threat.kind === 'rock')
            top = threat.y;
        height = game.viewHeight - top;
        ctx.save();
        ctx.translate(threat.x, top);
        ctx.rotate(Math.PI / 2);
        lane(ctx, height, threat.rx, phase);
        ctx.restore();
        badge(ctx, image, threat.x, game.viewHeight * 0.37, threat.rx * 2, phase);
    }
}

function rays(ctx, game, phase, image)
{
    let threat;
    let angle;
    let length;
    let half;
    let distance;

    for (threat of game.threats)
    {
        angle = threat.angle;
        length = game.viewHeight * 1.2;
        half = 3;
        if (threat.kind === 'gear')
        {
            angle = Math.atan2(threat.speed, game.viewHeight * 0.82 / (game.params.rules.step * game.attack.duration));
            length = 165;
        }
        else if (threat.kind === 'ember')
        {
            length = 125;
            half = 2.5;
        }
        ctx.save();
        ctx.translate(threat.x, threat.y);
        ctx.rotate(Math.PI / 2 - angle);
        lane(ctx, length, half, phase);
        ctx.restore();
        if (threat.kind === 'gear')
        {
            distance = Math.abs(threat.speed) > 325 ? 76 : 128;
            badge(ctx, image, threat.x + distance * Math.sin(angle), threat.y + distance * Math.cos(angle), 44, phase);
        }
    }
    threat = game.threats[Math.floor(game.threats.length / 2)];
    if (threat.kind === 'gear')
        return;
    distance = threat.kind === 'bolt' ? 145 : 88;
    badge(ctx, image, threat.x + distance * Math.sin(threat.angle),
        threat.y + distance * Math.cos(threat.angle), 42, phase);
}

function spiral(ctx, game, phase, image, motion)
{
    let attack;
    let arm;
    let i;
    let angle;
    let radius;
    let turn;
    let light;

    attack = game.attack;
    turn = motion ? phase.progress * 1.6 : 0;
    ctx.save();
    ctx.translate(attack.x, game.boss.y);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#862211';
    for (arm of [-1, 1])
    {
        for (i = 0; i < 8; i++)
        {
            if (phase.progress === 1 && i < 7)
                continue;
            radius = arm * (45 + i * 17);
            angle = attack.direction * (turn - i * 0.32 - 0.9);
            light = Math.max(0, 1 - Math.abs(phase.progress * 7 - i));
            ctx.beginPath();
            ctx.arc(radius * Math.sin(angle), radius * Math.cos(angle), 10 - i * 0.55, 0, 2 * Math.PI);
            ctx.globalAlpha = phase.glow;
            ctx.stroke();
            ctx.fillStyle = DANGER;
            ctx.fill();
            ctx.globalAlpha = Math.min(1, phase.flash + light);
            ctx.fillStyle = '#fff';
            ctx.fill();
        }
    }
    ctx.restore();
    badge(ctx, image, attack.x, game.boss.y, 48, phase);
}

export function drawWarning(ctx, game, badges, motion)
{
    let kind;
    let phase;

    kind = game.attack.kind;
    phase = warningPhase(game, motion);
    if (kind === 'wind' || kind === 'spiral')
    {
        sweep(ctx, game, phase, badges.wind);
        if (kind === 'spiral')
            spiral(ctx, game, phase, badges.spiral, motion);
    }
    else if (kind === 'chain' || kind === 'fist')
        sweep(ctx, game, phase, badges[kind]);
    else if (kind === 'lightning' || kind === 'rock')
        columns(ctx, game, phase, badges[kind]);
    else
        rays(ctx, game, phase, badges[kind]);
}
