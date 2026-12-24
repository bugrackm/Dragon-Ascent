import { dashCooldown } from '../../boss/fight.js';
import { DASH_FRAMES } from '../../boss-hud-frames.js';
import { clamp } from '../../params.js';
import { HUD } from '../../theme.js';
import { drawItemIcon } from '../items.js';
import { drawFrame } from '../sprites.js';

const TOP = -Math.PI / 2;
const TURN = 2 * Math.PI;
// A small gauge while dragging, a thumb-sized button beside the stick.
const GAUGE = { x: 49, y: 53, scale: 1 };
const BUTTON = { x: 88, y: 108, scale: 1.6 };

export function dashState(game, motion)
{
    let left;
    let cooldown;
    let progress;
    let age;
    let scale;
    let glow;
    let step;

    left = game.player.dashReady - game.tick;
    cooldown = dashCooldown(game.params);
    progress = clamp(1 - left / cooldown, 0, 1);
    step = game.params.rules.step;
    scale = 1;
    glow = 0;
    if (left <= 0)
    {
        glow = 0.72;
        if (motion)
        {
            glow += 0.22 * Math.sin(game.tick * step * 4);
            age = -left * step;
            if (game.player.dashReady > 0 && age < 0.18)
                scale += 0.15 * Math.sin(Math.PI * age / 0.18);
        }
    }
    else if (motion)
    {
        age = (cooldown - left) * step;
        scale -= 0.17 * Math.max(0, 1 - age / 0.12) ** 2;
    }
    return ({ ready: left <= 0, progress, scale, glow });
}

function fallback(ctx, items, state)
{
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, TURN);
    ctx.fillStyle = HUD.slate;
    ctx.fill();
    ctx.strokeStyle = HUD.ink;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 28, TOP, TOP + TURN * state.progress);
    ctx.strokeStyle = state.ready ? HUD.fast : HUD.brass;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.globalAlpha = state.ready ? 1 : 0.46;
    drawItemIcon(ctx, items, 'dash', 0, 0, 39);
}

function drawEmblem(ctx, atlas, state)
{
    if (!state.ready)
    {
        drawFrame(ctx, atlas, DASH_FRAMES.cooldown, -32, -32, 64, 64);
        if (!state.progress)
            return;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 34, TOP, TOP + TURN * state.progress);
        ctx.closePath();
        ctx.clip();
    }
    drawFrame(ctx, atlas, DASH_FRAMES.ready, -32, -32, 64, 64);
}

export function createDashPainter(ctx, atlas, items)
{
    let halo;

    halo = ctx.createRadialGradient(0, 0, 22, 0, 0, 44);
    halo.addColorStop(0, '#c9ffff');
    halo.addColorStop(0.42, '#49dfffbb');
    halo.addColorStop(1, '#208fff00');

    return (function paint(game, motion)
    {
        let state;
        let place;

        state = dashState(game, motion);
        place = GAUGE;
        if (ctx.canvas?.dataset?.pad === 'stick')
            place = BUTTON;
        ctx.save();
        ctx.translate(game.params.rules.width - place.x, game.viewHeight - place.y);
        ctx.scale(state.scale * place.scale, state.scale * place.scale);
        if (state.glow)
        {
            ctx.globalAlpha = state.glow;
            ctx.fillStyle = halo;
            ctx.fillRect(-44, -44, 88, 88);
            ctx.globalAlpha = 1;
        }
        if (atlas)
            drawEmblem(ctx, atlas, state);
        else
            fallback(ctx, items, state);
        ctx.restore();
    });
}
