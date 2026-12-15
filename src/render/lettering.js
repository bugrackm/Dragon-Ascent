import { HUD } from '../theme.js';

export function hudFont(size)
{
    return ('400 ' + size + 'px "Young Serif"');
}

export function drawHudText(ctx, text, x, y, size, color = HUD.parchment)
{
    ctx.font = hudFont(size);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = HUD.ink;
    ctx.fillStyle = color;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
}
