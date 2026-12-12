import { HUD } from '../theme.js';

export function hudFont(size)
{
    return ('400 ' + size + 'px "Young Serif"');
}

export function drawHudText(ctx, text, x, y, size)
{
    ctx.font = hudFont(size);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = HUD.ink;
    ctx.fillStyle = HUD.parchment;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
}
