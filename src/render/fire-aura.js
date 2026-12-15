import { createAura, EXTINGUISH, stepAura } from '../fire-motion.js';
import { FRONT_FRAMES, drawParticles } from './fire.js';
import { drawFrame } from './sprites.js';

function drawRing(ctx, atlas, aura, glow, spark_glow, x, y, radius)
{
    let i;
    let flame;
    let frame;
    let width;

    radius *= 1.65 + aura.flash;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radius, radius);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.58 * aura.alpha + 0.42 * aura.flash;
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    ctx.globalAlpha = aura.alpha;
    for (i = 0; i < aura.flames.length; i++)
    {
        flame = aura.flames[i];
        frame = FRONT_FRAMES[flame.frame];
        width = frame.w * flame.scale;
        ctx.save();
        ctx.translate(x + flame.x, y + flame.y);
        ctx.rotate(flame.rotation);
        drawFrame(ctx, atlas, frame, -width / 2, 0, width, frame.h * flame.scale);
        ctx.restore();
    }
    drawParticles(ctx, aura.sparks, spark_glow, x, y, 1.4);
}

export function createFireAura(ctx, atlas, spark_glow)
{
    let aura;
    let glow;
    let smoke;
    let start;
    let until;
    let smoke_x;
    let smoke_y;

    aura = createAura();
    glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, '#ffc860b3');
    glow.addColorStop(0.4, '#ff8a1e99');
    glow.addColorStop(0.7, '#f2401238');
    glow.addColorStop(1, '#e0301000');
    smoke = ctx.createRadialGradient(-0.18, -0.22, 0, 0, 0, 1);
    smoke.addColorStop(0, '#cdc7c2');
    smoke.addColorStop(0.55, '#827a7ccd');
    smoke.addColorStop(1, '#524c5600');
    until = 0;

    return (function drawFireAura(game, x, feet, camera_y, alpha, seed)
    {
        let rules;
        let tick;
        let remaining;
        let activated;
        let radius;
        let y;
        let offset;
        let reach;

        if (game.state !== 'running' || !game.fireUntil)
        {
            until = 0;
            return;
        }
        rules = game.params.rules;
        tick = game.tick + alpha;
        remaining = (game.fireUntil - tick) * rules.step;
        if (remaining <= -EXTINGUISH)
            return;
        // Several simulation ticks can pass per paint. A refresh extends the same ignition.
        if (until !== game.fireUntil)
        {
            activated = game.fireUntil - Math.ceil(game.params.fireTime / rules.step);
            if (!until || activated > until)
                start = activated;
            until = game.fireUntil;
            smoke_x = null;
        }
        radius = rules.playerHeight / 2 + rules.fireAura;
        y = feet - rules.playerHeight / 2;
        if (remaining <= 0 && smoke_x === null)
        {
            smoke_x = x;
            smoke_y = y + camera_y;
        }
        stepAura(aura, rules, (tick - start) * rules.step, remaining, seed ^ start);
        reach = radius * 2.65;
        ctx.save();
        for (offset = -rules.width; offset <= rules.width; offset += rules.width)
        {
            if (game.params.walls && offset !== 0)
                continue;
            if (x + offset >= -reach && x + offset <= rules.width + reach)
                drawRing(ctx, atlas, aura, glow, spark_glow, x + offset, y, radius);
            if (remaining < 0 && smoke_x + offset >= -reach && smoke_x + offset <= rules.width + reach)
                drawParticles(ctx, aura.smoke, smoke, smoke_x + offset, smoke_y - camera_y, 0.82);
        }
        ctx.restore();
    });
}
