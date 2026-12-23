import { FIRE_FRAMES } from '../fire-frames.js';

function frontFrames()
{
    let frames;
    let i;

    frames = [];
    for (i = 0; i < 6; i++)
        frames.push(FIRE_FRAMES['front_' + i]);
    return (frames);
}

export const FRONT_FRAMES = frontFrames();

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
