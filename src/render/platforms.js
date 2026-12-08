import {
  CRUMBLE_DELAY, SPRING_ANIMATION, platformRange, platformState, platformX,
} from '../world/platforms.js';
import { ATLAS, PLAYFIELD_EDGE } from '../theme.js';
import { drawCoin, drawPickup } from './objects.js';

const HEIGHT = 12;
const MILESTONE_FONT = '700 17px ' + ATLAS.mono;

function drawRail(ctx, platform, y, ink)
{
  const { left, right } = platformRange(platform);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left, y + 1);
  ctx.lineTo(left, y + 11);
  ctx.moveTo(left, y + 6);
  ctx.lineTo(right, y + 6);
  ctx.moveTo(right, y + 1);
  ctx.lineTo(right, y + 11);
  ctx.stroke();
}

function drawCracks(ctx, x, y, width, detail)
{
  ctx.strokeStyle = detail;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const seam of [x + width * 0.3, x + width * 0.7]) {
    ctx.moveTo(seam - 3, y);
    ctx.lineTo(seam + 4, y + 4);
    ctx.lineTo(seam - 3, y + 8);
    ctx.lineTo(seam + 2, y + HEIGHT);
  }
  ctx.stroke();
}

function drawCoil(ctx, platform, x, y, time, ink)
{
  const elapsed = time - (platform.landedAt ?? -1);
  const flex = elapsed >= 0 && elapsed < SPRING_ANIMATION
    ? Math.sin(2 * Math.PI * elapsed / SPRING_ANIMATION) * 5 : 0;
  const height = 15 - flex;
  const center = x + platform.width / 2;
  ctx.lineWidth = 2;
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(center, y);
  for (let i = 1; i <= 5; i++) {
    ctx.lineTo(center + (i % 2 ? -8 : 8), y - height * i / 5);
  }
  ctx.moveTo(center - 12, y - height);
  ctx.lineTo(center + 12, y - height);
  ctx.stroke();
}

export function drawPlatform(ctx, platform, cameraY, time, art)
{
  let slab_height;
  let dash_top;
  const state = platformState(platform, time);
  if (state === 'gone') return;

  let x = platformX(platform, time);
  let y = platform.y - cameraY;
  const { width, type } = platform;
  if (type === 'moving') drawRail(ctx, platform, y, art.ink);
  if (state === 'shaking') x += Math.sin((time - platform.landedAt) * 130) * 2.5;
  if (state === 'falling') {
    const elapsed = time - platform.landedAt - CRUMBLE_DELAY;
    y += 420 * elapsed ** 2;
    ctx.globalAlpha = Math.max(0, 1 - elapsed * 3.5);
  }

  if (type !== 'vanishing' || state === 'solid')
  {
    slab_height = HEIGHT;
    if (platform.milestone)
      slab_height = 28;
    ctx.fillStyle = art.platform;
    ctx.fillRect(x, y, width, slab_height);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = PLAYFIELD_EDGE.dark;
    ctx.strokeRect(x, y, width, slab_height);
    ctx.fillStyle = PLAYFIELD_EDGE.light;
    ctx.fillRect(x, y, width, 2);
  }
  if (type === 'vanishing')
  {
    dash_top = 1;
    if (state !== 'solid')
      ctx.globalAlpha = Math.floor(time * 12) % 2 ? 0.3 : 1;
    ctx.setLineDash([7, 4]);
    ctx.strokeStyle = art.platform;
    if (state === 'solid')
    {
      ctx.strokeStyle = art.detail;
      dash_top = 3;
    }
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + dash_top, width - 2, HEIGHT - dash_top - 1);
    ctx.setLineDash([]);
  }
  if (platform.milestone) {
    ctx.fillStyle = art.detail;
    ctx.font = MILESTONE_FONT;
    ctx.fillText(String(platform.index), x + 10, y + 20);
  }
  if (type === 'moving') {
    ctx.fillStyle = art.detail;
    ctx.fillRect(x, y, 6, HEIGHT);
    ctx.fillRect(x + width - 6, y, 6, HEIGHT);
  }
  if (type === 'crumbling') drawCracks(ctx, x, y, width, art.detail);
  if (type === 'spring') drawCoil(ctx, platform, x, y, time, art.ink);

  ctx.globalAlpha = 1;
  if (state !== 'falling' && platform.coin)
    drawCoin(ctx, x + platform.coin.offset, platform.coin.y - cameraY, platform.coin.size, art.ink);
  if (platform.pickup) drawPickup(ctx, platform.pickup, x, cameraY, art.ink);
}
