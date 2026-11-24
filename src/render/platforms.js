import {
  CRUMBLE_DELAY, SPRING_ANIMATION, platformRange, platformState, platformX,
} from '../world/platforms.js';
import { drawPickup } from './objects.js';

const HEIGHT = 12;

function drawRail(ctx, platform, y) {
  const { left, right } = platformRange(platform);
  ctx.strokeStyle = '#8b9aa5';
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

function drawCracks(ctx, x, y, width) {
  ctx.strokeStyle = '#1b2025';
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

function drawCoil(ctx, platform, x, y, time) {
  const elapsed = time - (platform.landedAt ?? -1);
  const flex = elapsed >= 0 && elapsed < SPRING_ANIMATION
    ? Math.sin(2 * Math.PI * elapsed / SPRING_ANIMATION) * 5 : 0;
  const height = 15 - flex;
  const center = x + platform.width / 2;
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#e4e8eb';
  ctx.beginPath();
  ctx.moveTo(center, y);
  for (let i = 1; i <= 5; i++) {
    ctx.lineTo(center + (i % 2 ? -8 : 8), y - height * i / 5);
  }
  ctx.moveTo(center - 12, y - height);
  ctx.lineTo(center + 12, y - height);
  ctx.stroke();
}

function drawItem(ctx, item, x, cameraY, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x + item.offset - item.size / 2, item.y - item.size / 2 - cameraY, item.size, item.size);
}

export function drawPlatform(ctx, platform, cameraY, time) {
  const state = platformState(platform, time);
  if (state === 'gone') return;

  let x = platformX(platform, time);
  let y = platform.y - cameraY;
  const { width, type } = platform;
  if (type === 'moving') drawRail(ctx, platform, y);
  if (state === 'shaking') x += Math.sin((time - platform.landedAt) * 130) * 2.5;
  if (state === 'falling') {
    const elapsed = time - platform.landedAt - CRUMBLE_DELAY;
    y += 420 * elapsed ** 2;
    ctx.globalAlpha = Math.max(0, 1 - elapsed * 3.5);
  }

  if (type === 'vanishing') {
    if (state === 'solid') {
      ctx.fillStyle = '#414a54';
      ctx.fillRect(x, y, width, HEIGHT);
    } else {
      ctx.globalAlpha = Math.floor(time * 12) % 2 ? 0.3 : 1;
    }
    ctx.setLineDash([7, 4]);
    ctx.strokeStyle = '#c0cbd3';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, width - 2, HEIGHT - 2);
    ctx.setLineDash([]);
  } else {
    ctx.fillStyle = platform.milestone ? '#8396a8' : '#52616f';
    ctx.fillRect(x, y, width, platform.milestone ? 28 : HEIGHT);
  }
  if (platform.milestone) {
    ctx.fillStyle = '#10151a';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(String(platform.index), x + 10, y + 20);
  }
  if (type === 'moving') {
    ctx.fillStyle = '#b4c3ce';
    ctx.fillRect(x, y, 6, HEIGHT);
    ctx.fillRect(x + width - 6, y, 6, HEIGHT);
  }
  if (type === 'crumbling') drawCracks(ctx, x, y, width);
  if (type === 'spring') drawCoil(ctx, platform, x, y, time);

  ctx.globalAlpha = 1;
  if (state !== 'falling' && platform.coin) drawItem(ctx, platform.coin, x, cameraY, '#ffd362');
  if (platform.pickup) drawPickup(ctx, platform.pickup, x, cameraY);
}
