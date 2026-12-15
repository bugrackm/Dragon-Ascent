import { DANGER, PLAYFIELD_EDGE } from '../theme.js';
import { relativeX } from '../physics.js';
import { WORLD_FRAMES } from '../world-frames.js';
import { COIN_HEIGHT, coinPose, enemyPose } from '../world-sprites.js';
import { drawAnchored, drawFrame } from './sprites.js';

const DANGER_FADE = DANGER + '76';
const GLOW_SIZE = 144;
const TRAIL_LENGTH = 23;

function magnetActive(game)
{
  return (game.state === 'running' && game.effects.magnetUntil > game.tick);
}

export function createMagnetGlow()
{
  let canvas;
  let ctx;
  let center;
  let gradient;

  canvas = document.createElement('canvas');
  canvas.width = GLOW_SIZE;
  canvas.height = GLOW_SIZE;
  ctx = canvas.getContext('2d');
  center = GLOW_SIZE / 2;
  gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
  gradient.addColorStop(0, '#fff1a8e8');
  gradient.addColorStop(0.32, '#ffd66cbf');
  gradient.addColorStop(0.60, '#e79a3466');
  gradient.addColorStop(0.83, '#b15e281c');
  gradient.addColorStop(1, '#b15e2800');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  return (canvas);
}

export function drawCoin(ctx, atlas, coin, x, camera_y, time, phase_x, p)
{
  let pose;
  let frame;
  let y;
  let height;
  let glint;

  pose = coinPose(time, phase_x, coin.y, p.rules.width);
  frame = pose.frame;
  y = coin.y - camera_y;
  height = COIN_HEIGHT * coin.size / p.rules.coinSize;
  drawAnchored(ctx, atlas, frame, x, y, frame.w / 2, frame.h / 2, height / frame.h, pose.flip);
  if (pose.glint > 0)
  {
    glint = height * 0.35 * pose.glint;
    drawFrame(ctx, atlas, WORLD_FRAMES.sparkle, x - glint / 2 - frame.w / frame.h * height * 0.28,
      y - height * 0.32 - glint / 2, glint * WORLD_FRAMES.sparkle.w / WORLD_FRAMES.sparkle.h, glint);
  }
  if (p.debug)
  {
    ctx.lineWidth = 1;
    ctx.strokeStyle = PLAYFIELD_EDGE.light;
    ctx.strokeRect(x - coin.size / 2, y - coin.size / 2, coin.size, coin.size);
  }
}

function drawCoinTrail(ctx, x, y, dx, dy, time)
{
  let shimmer;

  shimmer = 0.5 + 0.5 * Math.sin(time * 19 + y * 0.14);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dx * 0.57, y + dy * 0.57);
  ctx.moveTo(x + dx * 0.73, y + dy * 0.73);
  ctx.lineTo(x + dx, y + dy);
  ctx.strokeStyle = '#71361e';
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.43;
  ctx.stroke();
  ctx.strokeStyle = '#ffe5a0';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.50 + shimmer * 0.34;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function drawFlyingCoins(ctx, atlas, game, target_x, feet, camera_y, time)
{
  let p;
  let active;
  let target_y;
  let coin;
  let reach;
  let x;
  let y;
  let dx;
  let dy;
  let scale;
  let offset;
  let width;

  p = game.params;
  width = p.rules.width;
  active = magnetActive(game);
  target_y = feet - p.rules.playerHeight / 2;
  for (coin of game.flyingCoins)
  {
    reach = COIN_HEIGHT * coin.size / p.rules.coinSize / 2;
    y = coin.y - camera_y;
    dx = 0;
    dy = 0;
    if (active)
    {
      dx = relativeX(coin.x, target_x, p);
      dy = y - target_y;
      scale = TRAIL_LENGTH / Math.max(TRAIL_LENGTH, Math.hypot(dx, dy));
      dx *= scale;
      dy *= scale;
      reach = Math.max(reach, Math.abs(dx));
    }
    for (offset = -width; offset <= width; offset += width)
    {
      x = coin.x + offset;
      if (offset !== 0 && (p.walls || x < -reach || x > width + reach))
        continue;
      if (active && (dx || dy))
        drawCoinTrail(ctx, x, y, dx, dy, time);
      drawCoin(ctx, atlas, coin, x, camera_y, time, coin.x, p);
    }
  }
}

export function drawEnemies(ctx, atlas, enemies, camera_y, view_height, time, p)
{
  let enemy;
  let pose;
  let frame;
  let y;

  for (enemy of enemies)
  {
    pose = enemyPose(enemy, time, p);
    frame = pose.frame;
    y = pose.y - camera_y;
    if (y + (frame.h - frame.anchor_y) * pose.scale < 0 || y - frame.anchor_y * pose.scale > view_height)
      continue;
    drawAnchored(ctx, atlas, frame, pose.x, y, frame.anchor_x, frame.anchor_y, pose.scale, pose.flip);
    if (p.debug)
    {
      ctx.strokeStyle = PLAYFIELD_EDGE.light;
      ctx.lineWidth = 1;
      if (enemy.kind === 'flyer')
        ctx.strokeRect(pose.x - p.rules.flyerWidth / 2, y - p.rules.flyerHeight / 2,
          p.rules.flyerWidth, p.rules.flyerHeight);
      else
      {
        ctx.beginPath();
        ctx.arc(pose.x, y, p.rules.bobberRadius, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
  }
}

export function drawItemEffects(ctx, game, x, feet, camera_y, alpha, glow)
{
  let p;
  let width;
  let burst;
  let burst_progress;
  let tick;
  let active;
  let y;
  let half;
  let center;
  let offset;
  let pulse;

  if (game.state !== 'running')
    return;
  p = game.params;
  width = p.rules.width;
  burst = game.burst;
  burst_progress = Infinity;
  tick = game.tick;
  if (burst)
    burst_progress = (tick - burst.tick + alpha) * p.rules.step / 0.35;
  active = magnetActive(game);
  y = feet - p.rules.playerHeight / 2;
  pulse = Math.sin((tick + alpha) * p.rules.step * 4);
  half = GLOW_SIZE / 2 + 3 * pulse;
  ctx.lineWidth = 3;
  for (offset = -width; offset <= width; offset += width)
  {
    if (p.walls && offset !== 0)
      continue;
    center = x + offset;
    if (active && center >= -half && center <= width + half)
    {
      ctx.globalAlpha = 0.84 + 0.09 * pulse;
      ctx.drawImage(glow, center - half, y - half, 2 * half, 2 * half);
    }
    if (burst_progress < 1)
    {
      // A soft heat wave reads as fire; a thin outline looked like a UI circle.
      const ring = 26 + width * 0.7 * burst_progress;
      const fade = 1 - burst_progress;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fade * 0.35;
      ctx.lineWidth = 22 * fade + 4;
      ctx.strokeStyle = '#ff7a2a';
      ctx.beginPath();
      ctx.arc(burst.x + offset, burst.y - camera_y, ring, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.globalAlpha = fade * 0.8;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffd27a';
      ctx.beginPath();
      ctx.arc(burst.x + offset, burst.y - camera_y, ring, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = 1;
    }
  }
  ctx.globalAlpha = 1;
}

export function createFireWarning(ctx, width)
{
  let gradient;

  gradient = ctx.createLinearGradient(0, -1, 0, 0);
  gradient.addColorStop(0, 'transparent');
  gradient.addColorStop(0.65, DANGER_FADE);
  gradient.addColorStop(1, DANGER);
  return (function drawFireWarning(warning, height, time)
  {
    if (warning <= 0)
      return;
    ctx.save();
    ctx.translate(0, height);
    ctx.scale(1, 52 + 76 * warning);
    ctx.fillStyle = gradient;
    ctx.globalAlpha = warning * (0.66 + 0.22 * Math.sin(time * 10));
    ctx.fillRect(0, -1, width, 1);
    ctx.restore();
  });
}
