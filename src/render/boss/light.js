export function halo(ctx, color)
{
    let gradient;

    if (!ctx.createRadialGradient)
        return (null);
    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(0.35, color);
    gradient.addColorStop(1, '#fff0');
    return (gradient);
}

export function glow(ctx, gradient, x, y, width, height, strength)
{
    if (!gradient)
        return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width, height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = strength;
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
}

export function glint(ctx, x, y, size)
{
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.32);
    ctx.scale(size, size);
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.quadraticCurveTo(0.08, -0.1, 0.72, 0);
    ctx.quadraticCurveTo(0.08, 0.1, 0, 1);
    ctx.quadraticCurveTo(-0.08, 0.1, -0.72, 0);
    ctx.quadraticCurveTo(-0.08, -0.1, 0, -1);
    ctx.fillStyle = '#ffffdc';
    ctx.fill();
    ctx.restore();
}
