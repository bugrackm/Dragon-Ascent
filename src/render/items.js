import { ITEM_FRAMES } from '../item-frames.js';
import { drawAnchored } from './sprites.js';

export const PICKUP_DRAW_SIZE = 36;
const EFFECT_ICON_SIZE = 15;

export function pickupBob(time, x, y)
{
    let phase;

    phase = time / 1.6 + x / 240 + y / 740;
    return (2 * Math.sin(2 * Math.PI * phase));
}

export function drawItemIcon(ctx, atlas, kind, x, y, size)
{
    let frame;
    let scale;

    frame = ITEM_FRAMES[kind];
    scale = size / Math.max(frame.w, frame.h);
    drawAnchored(ctx, atlas, frame, x, y, frame.w / 2, frame.h / 2, scale, false);
}

export function drawPickup(ctx, atlas, item, x, camera_y, time, phase_x)
{
    let y;
    let radius;
    let glow;

    y = item.y - camera_y + pickupBob(time, phase_x, item.y);
    radius = PICKUP_DRAW_SIZE * 0.7;
    glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, '#fff8df99');
    glow.addColorStop(0.55, '#fff8df46');
    glow.addColorStop(1, '#fff8df00');
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    drawItemIcon(ctx, atlas, item.kind, x, y, PICKUP_DRAW_SIZE);
}

export function setEffectIcon(icon, atlas, kind)
{
    let frame;
    let scale;

    frame = ITEM_FRAMES[kind];
    scale = EFFECT_ICON_SIZE / Math.max(frame.w, frame.h);
    icon.style.width = `${frame.w * scale}px`;
    icon.style.height = `${frame.h * scale}px`;
    icon.style.backgroundSize = `${atlas.width * scale}px ${atlas.height * scale}px`;
    icon.style.backgroundPosition = `${-frame.x * scale}px ${-frame.y * scale}px`;
}
