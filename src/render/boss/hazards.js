import { drawWarning } from './warnings.js';
import { drawPattern, drawWind } from './patterns.js';
import { createBolt } from './lightning.js';
import { glow, halo } from './light.js';
import { createStoneEffects, drawFist, drawImpacts, drawStone } from './stone.js';
import { PROJECTILE_FRAMES } from '../../boss-frames.js';
import { drawFrame } from '../sprites.js';

const fallback = new WeakMap();

export function createHazardEffects(ctx, arm, rocks)
{
    let fx;

    fx = createStoneEffects(arm, rocks);
    fx.fire = halo(ctx, '#ff660e');
    fx.cyan = halo(ctx, '#1ddfff');
    fx.trail = ctx.createLinearGradient(0, -72, 0, 0);
    fx.trail.addColorStop(0, '#fc9a2200');
    fx.trail.addColorStop(1, '#ff5900aa');
    fx.column = ctx.createLinearGradient(-1, 0, 1, 0);
    fx.column.addColorStop(0, '#83ffff');
    fx.column.addColorStop(0.05, '#1946b999');
    fx.column.addColorStop(0.5, '#00d5ffbf');
    fx.column.addColorStop(0.95, '#1946b999');
    fx.column.addColorStop(1, '#83ffff');
    fx.bolts = [createBolt(), createBolt(), createBolt()];
    return (fx);
}

function ember(ctx, atlas, threat, fx, tick, motion)
{
    let flicker;
    let i;
    let t;

    ctx.translate(threat.x, threat.y);
    ctx.rotate(-threat.angle);
    flicker = 0.75;
    if (motion)
    {
        flicker += Math.sin(tick * 0.44 + threat.angle * 18) * 0.24;
        ctx.save();
        ctx.scale(1, flicker);
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.quadraticCurveTo(-7, -16, 3, -56);
        ctx.quadraticCurveTo(2, -29, 10, 0);
        ctx.fillStyle = fx.trail;
        ctx.fill();
        ctx.restore();
        glow(ctx, fx.fire, 0, -14, 11, 24 * flicker, 0.32);
        for (i = 0; i < 5; i++)
        {
            t = (i * 0.2 + tick / 22) % 1;
            glow(ctx, fx.fire, 6 * Math.sin(i * 31 + tick * 0.15), -t * 42, 4, 7, 0.6 * (1 - t));
        }
    }
    glow(ctx, fx.fire, 0, 0, 24, 24, flicker * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, threat.rx + 2, 0, Math.PI * 2);
    ctx.fillStyle = '#47160d';
    ctx.fill();
    drawFrame(ctx, atlas, PROJECTILE_FRAMES.ember, -threat.rx, -threat.ry, 2 * threat.rx, 2 * threat.ry);
    glow(ctx, fx.fire, 0, 0, 10, 10, flicker);
}

export function drawProjectiles(ctx, atlas, game, badges, motion, fx, dt = 0)
{
    let i;
    let kind;

    fx ??= fallback.get(ctx);
    if (!fx)
    {
        fx = createHazardEffects(ctx);
        fallback.set(ctx, fx);
    }
    if (game.id === 'meander')
        drawImpacts(ctx, game, fx, motion, dt);
    if (!game.attack || game.tick < game.attack.start)
        return;
    kind = game.attack.kind;
    if (kind === 'fist')
    {
        ctx.save();
        drawFist(ctx, atlas, game, fx, motion);
        ctx.restore();
    }
    if (game.tick <= game.attack.launch)
        drawWarning(ctx, game, badges, motion);
    if (game.tick < game.attack.launch || kind === 'fist')
        return;
    drawWind(ctx, game, motion);
    for (i = 0; i < game.threats.length; i++)
    {
        ctx.save();
        if (kind === 'rock')
            drawStone(ctx, atlas, game, fx, i, motion);
        else if (kind === 'ember')
            ember(ctx, atlas, game.threats[i], fx, game.tick, motion);
        else
            drawPattern(ctx, atlas, game, fx, i, motion);
        ctx.restore();
    }
}
