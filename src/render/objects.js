import { enemyOnScreen, enemyPosition } from '../world/enemies.js';

function polygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  ctx.fill();
}

export function drawCoin(ctx, x, y, size)
{
  ctx.fillStyle = '#ffd362';
  ctx.fillRect(x - size / 2, y - size / 2, size, size);
}

export function drawFlyingCoins(ctx, coins, camera_y, p)
{
  let coin;
  let half_size;
  let y;

  for (coin of coins)
  {
    half_size = coin.size / 2;
    y = coin.y - camera_y;
    drawCoin(ctx, coin.x, y, coin.size);
    if (!p.walls && coin.x < half_size)
      drawCoin(ctx, coin.x + p.rules.width, y, coin.size);
    else if (!p.walls && coin.x > p.rules.width - half_size)
      drawCoin(ctx, coin.x - p.rules.width, y, coin.size);
  }
}

function drawMagnet(ctx, x, y, r)
{
  let arm;
  let tip;
  let top;

  arm = r * 0.65;
  tip = r * 0.42;
  top = y - r * 0.8;
  ctx.strokeStyle = '#f35760';
  ctx.lineWidth = r * 0.45;
  ctx.beginPath();
  ctx.moveTo(x - arm, top);
  ctx.lineTo(x - arm, y);
  ctx.arc(x, y, arm, Math.PI, 0, true);
  ctx.lineTo(x + arm, top);
  ctx.stroke();
  ctx.strokeStyle = '#f5fbff';
  ctx.beginPath();
  ctx.moveTo(x - arm, top);
  ctx.lineTo(x - arm, top + tip);
  ctx.moveTo(x + arm, top);
  ctx.lineTo(x + arm, top + tip);
  ctx.stroke();
}

function drawChevron(ctx, x, y, r)
{
  polygon(ctx, [[x - r / 2, y - r], [x, y - r], [x + r / 2, y],
    [x, y + r], [x - r / 2, y + r], [x, y]]);
}

function drawDashPickup(ctx, x, y, r)
{
  ctx.fillStyle = '#c6f76b';
  drawChevron(ctx, x - r / 2, y, r);
  drawChevron(ctx, x + r / 2, y, r);
}

function drawMagnetRing(ctx, x, y, radius)
{
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#f35760';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.stroke();
}

export function drawPickup(ctx, item, x, cameraY) {
  x += item.offset;
  const y = item.y - cameraY;
  const r = item.size / 2;
  if (item.kind === 'wings') {
    ctx.fillStyle = '#f5fbff';
    polygon(ctx, [[x - r, y - r], [x, y + r * 0.32], [x + r, y - r],
      [x + r, y - r * 0.32], [x, y + r], [x - r, y - r * 0.32]]);
  } else if (item.kind === 'fire') {
    ctx.fillStyle = '#ffad54';
    polygon(ctx, [[x, y - r], [x + r, y + r], [x - r, y + r]]);
  }
  else if (item.kind === 'magnet')
    drawMagnet(ctx, x, y, r);
  else if (item.kind === 'dash')
    drawDashPickup(ctx, x, y, r);
  else {
    ctx.fillStyle = '#55e7ec';
    ctx.fillRect(x - r, y - r, item.size, item.size);
  }
}

export function drawEnemies(ctx, enemies, cameraY, viewHeight, time, p) {
  for (const enemy of enemies) {
    const pos = enemyPosition(enemy, time, p);
    const y = pos.y - cameraY;
    const x = pos.x;
    if (!enemyOnScreen(pos.y, cameraY, viewHeight, p)) continue;
    if (enemy.kind === 'flyer') {
      const halfWidth = p.rules.flyerWidth / 2;
      const halfHeight = p.rules.flyerHeight / 2;
      ctx.fillStyle = '#ee686f';
      polygon(ctx, [[x, y - halfHeight], [x + halfWidth, y + halfHeight], [x - halfWidth, y + halfHeight]]);
    } else {
      ctx.fillStyle = '#b38bed';
      ctx.beginPath();
      ctx.arc(x, y, p.rules.bobberRadius, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}

export function drawItemEffects(ctx, game, x, feet, cameraY, alpha) {
  if (game.state !== 'running') return;
  const { params: p, tick, burst, flap, fireUntil } = game;
  const { playerHeight, playerWidth, width, step, fireAura } = p.rules;
  const elapsed = (effect) => effect ? (tick - effect.tick + alpha) * step : Infinity;
  const burstProgress = elapsed(burst) / 0.35;
  const flapProgress = elapsed(flap) / 0.25;
  const y = feet - playerHeight / 2;
  const phase = (tick + alpha) * 0.35;
  const offsets = p.walls ? [0] : [-width, 0, width];
  ctx.lineWidth = 3;
  for (const offset of offsets) {
    const center = x + offset;
    if (game.effects.magnetUntil > tick)
      drawMagnetRing(ctx, center, y, p.rules.magnetRadius);
    if (burstProgress < 1) {
      ctx.globalAlpha = 1 - burstProgress;
      ctx.strokeStyle = '#ff9a50';
      ctx.beginPath();
      ctx.arc(burst.x + offset, burst.y - cameraY, 26 + width * 0.7 * burstProgress, 0, 2 * Math.PI);
      ctx.stroke();
    }
    if (fireUntil > tick) {
      ctx.globalAlpha = 0.85 + 0.15 * Math.sin(phase);
      ctx.strokeStyle = '#ff8b43';
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const angle = i * Math.PI / 12;
        const flicker = 3.5 * Math.sin(phase + i * 1.9);
        const edgeX = center + Math.cos(angle) * (playerWidth / 2 + fireAura + flicker);
        const edgeY = y + Math.sin(angle) * (playerHeight / 2 + fireAura + flicker);
        if (i === 0) ctx.moveTo(edgeX, edgeY);
        else ctx.lineTo(edgeX, edgeY);
      }
      ctx.closePath();
      ctx.stroke();
    }
    if (flapProgress < 1) {
      ctx.globalAlpha = 1 - flapProgress;
      ctx.strokeStyle = '#f5fbff';
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(center + side * 16, y + 4);
        ctx.quadraticCurveTo(center + side * 29, y - 27, center + side * (47 + 14 * flapProgress), y - 15);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawFireWarning(ctx, danger, width, height, time) {
  if (danger <= 0.6) return;
  const intensity = (danger - 0.6) / 0.4;
  const depth = 52 + 76 * intensity;
  const gradient = ctx.createLinearGradient(0, height - depth, 0, height);
  gradient.addColorStop(0, 'transparent');
  gradient.addColorStop(0.65, '#fc431976');
  gradient.addColorStop(1, '#ff763e');
  ctx.fillStyle = gradient;
  ctx.globalAlpha = intensity * (0.66 + 0.22 * Math.sin(time * 10));
  ctx.fillRect(0, height - depth, width, depth);
  ctx.globalAlpha = 1;
}
