import { KICK_TIME } from '../game.js';
import { clamp, tuningEntries } from '../params.js';
import { jumpHeight, relativeX, wrapX } from '../physics.js';
import { statusText } from '../status.js';
import { PLAYFIELD_EDGE } from '../theme.js';
import { nextIntroduction } from '../world/generator.js';
import { drawBlock, drawEnemies, drawFireWarning, drawFlyingCoins, drawItemEffects } from './objects.js';
import { drawPlatform } from './platforms.js';
import { createSky } from './sky.js';

function drawPlayer(ctx, x, feet, color, alpha, p, ink)
{
  let left;
  let top;
  let w;
  let h;

  w = p.rules.playerWidth;
  h = p.rules.playerHeight;
  left = x - w / 2;
  top = feet - h;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  drawBlock(ctx, left, top, w, h, ink);
  if (!p.walls && (left < 0 || left + w > p.rules.width))
  {
    if (left < 0)
      left += p.rules.width;
    else
      left -= p.rules.width;
    drawBlock(ctx, left, top, w, h, ink);
  }
  ctx.globalAlpha = 1;
}

function drawDashImages(ctx, x, feet, game, ink)
{
  const p = game.params;
  let point;
  let i;

  for (i = 4; i > 0; i--)
  {
    point = x - i * 18 * game.dash.direction;
    if (!p.walls)
      point = wrapX(point, p.rules.width);
    drawPlayer(ctx, point, feet, '#c6f76b', 0.38 - i * 0.075, p, ink);
  }
}

function drawWorld(ctx, game, alpha, fast, draw_sky)
{
  let art;
  const p = game.params;
  const { width, fireHeight, playerHeight } = p.rules;
  const { player, previous, viewHeight } = game;
  const cameraY = previous.cameraY + (game.cameraY - previous.cameraY) * alpha;
  const dx = relativeX(player.x, previous.x, p);
  const position = previous.x + dx * alpha;
  const x = p.walls ? position : wrapX(position, width);
  const feet = previous.y + (player.y - previous.y) * alpha - cameraY;

  const time = Math.max(0, game.tick - 1 + alpha) * p.rules.step;
  art = draw_sky(game, cameraY, time);
  for (const platform of game.tower.platforms) {
    const y = platform.y - cameraY;
    if (y < -48 || y > viewHeight + p.rules.pickupHeight + p.rules.boostSize) continue;
    drawPlatform(ctx, platform, cameraY, time, art);
  }

  drawFlyingCoins(ctx, game.flyingCoins, cameraY, p, art.ink);
  drawEnemies(ctx, game.tower.enemies, cameraY, viewHeight, time, p, art.ink);
  for (let i = 0; i < game.trail.length; i++) {
    const point = game.trail[i];
    drawPlayer(ctx, point.x, point.y - cameraY, '#6de2ed', 0.2 * (i + 1) / p.rules.trailSamples, p, art.ink);
  }
  if (game.dash && game.state === 'running')
    drawDashImages(ctx, x, feet, game, art.ink);
  drawItemEffects(ctx, game, x, feet, cameraY, alpha);
  const blink = game.tick < game.immuneUntil && Math.floor(time * 16) % 2 === 0;
  drawPlayer(ctx, x, feet, fast ? '#d9faff' : '#a9bccc', blink ? 0.3 : 1, p, art.ink);

  if (game.kick) {
    const t = (game.tick - game.kick.tick + alpha) * p.rules.step / KICK_TIME;
    const edge = game.kick.side > 0 ? width - 6 : 0;
    ctx.globalAlpha = clamp(1 - t, 0, 1);
    ctx.fillStyle = '#d9faff';
    ctx.fillRect(edge, game.kick.y - cameraY - playerHeight - 20, 6, playerHeight + 40);
    ctx.globalAlpha = 1;
  }

  if (game.pop) {
    const t = (game.tick - game.pop.tick + alpha) * p.rules.step / p.rules.popTime;
    ctx.fillStyle = art.ink;
    ctx.font = '700 23px system-ui, sans-serif';
    ctx.globalAlpha = clamp(1 - t, 0, 1);
    ctx.textAlign = 'center';
    ctx.fillText(`+${game.pop.gained}`, clamp(x, 24, width - 24), feet - playerHeight - 10 - 25 * t);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = '#b43a27';
  ctx.fillRect(0, viewHeight - fireHeight, width, fireHeight);
  ctx.fillStyle = '#ff7f46';
  ctx.globalAlpha = 0.36 + 0.18 * Math.sin((game.tick + alpha) * 0.23);
  ctx.fillRect(0, viewHeight - fireHeight, width, fireHeight);
  ctx.globalAlpha = 1;
  drawFireWarning(ctx, game.warning, width, viewHeight, time);
  ctx.fillStyle = PLAYFIELD_EDGE.dark;
  ctx.fillRect(0, viewHeight - fireHeight - 2, width, 2);
}

function renderEffects(hud, game) {
  const { fireUntil, tick, params: p } = game;
  const active = game.state === 'running';
  const timers = [
    ['boost', game.player.boostLeft, p.boost[1]],
    ['magnet', (game.effects.magnetUntil - tick) * p.rules.step, p.magnetTime],
    ['fire', (fireUntil - tick) * p.rules.step, p.fireTime],
  ];
  const labels = [];
  for (const [kind, seconds, total] of timers) {
    const icon = hud[kind];
    icon.hidden = !active || seconds <= 1e-9;
    if (icon.hidden) continue;
    icon.lastElementChild.firstElementChild.style.transform = `scaleX(${clamp(seconds / total, 0, 1)})`;
    labels.push(`${kind} ${seconds.toFixed(1)}s`);
  }
  return labels.join(', ') || 'none';
}

function setStatusHeading(title, heading)
{
  let digits;
  let number;

  if (title.textContent === heading)
    return;
  digits = /\d+/.exec(heading);
  if (!digits)
  {
    title.textContent = heading;
    return;
  }
  number = document.createElement('span');
  number.className = 'floor-number';
  number.textContent = digits[0];
  title.replaceChildren(heading.slice(0, digits.index), number, heading.slice(digits.index + digits[0].length));
}

export function createRenderer(canvas, p) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const draw_sky = createSky(ctx, p);
  const floor = document.querySelector('#floor');
  const hurry = document.querySelector('#hurry');
  const coins = document.querySelector('#coins');
  const fill = document.querySelector('#speed-fill');
  const mark = document.querySelector('#speed-mark');
  const status = document.querySelector('#status');
  const title = document.querySelector('#status-title');
  const detail = document.querySelector('#status-detail');
  const stats = document.querySelector('#stats');
  const itemButton = document.querySelector('#item-button');
  const effectsHud = Object.fromEntries(['boost', 'magnet', 'fire']
    .map((kind) => [kind, document.querySelector(`#effect-${kind}`)]));
  const threshold = p.jumpMax > p.jumpBase ? p.jumpBase / p.k : Infinity;
  mark.style.left = `${clamp(threshold / p.maxSpeed, 0, 1) * 100}%`;

  const frames = new Array(p.rules.debugFrames);
  let frameIndex = 0;
  let debugElapsed = 0;
  if (p.debug) {
    document.querySelector('#debug').hidden = false;
    const tuning = document.querySelector('#tuning');
    for (const { key, value, changed } of tuningEntries(p)) {
      const entry = document.createElement('span');
      entry.textContent = `${key}=${value}`;
      entry.classList.toggle('changed', changed);
      tuning.append(entry);
    }
  }

  return function render(game, alpha, frameDt, paused) {
    ctx.setTransform(canvas.width / p.rules.width, 0, 0, canvas.height / game.viewHeight, 0, 0);
    const speed = Math.abs(game.player.vx);
    const fast = speed > threshold;
    drawWorld(ctx, game, alpha, fast, draw_sky);
    const activeEffects = renderEffects(effectsHud, game);
    itemButton.hidden = paused || game.state !== 'running' || !game.item;
    if (!itemButton.hidden && itemButton.className !== game.item) {
      itemButton.className = game.item;
      itemButton.setAttribute('aria-label', `Use ${game.item}`);
    }
    if (floor.textContent !== String(game.floor))
      floor.textContent = String(game.floor);
    if (coins.textContent !== String(game.coins))
    {
      coins.textContent = String(game.coins);
      coins.setAttribute('aria-label', 'Coins ' + game.coins);
    }
    hurry.hidden = paused || game.state !== 'running' || game.tick >= game.scroll.hurryUntil;
    fill.style.transform = `scaleX(${clamp(speed / p.maxSpeed, 0, 1)})`;
    fill.classList.toggle('fast', fast);

    status.hidden = !paused && game.state === 'running';
    if (!status.hidden)
    {
      const { heading, subheading } = statusText(game, paused);
      setStatusHeading(title, heading);
      if (detail.textContent !== subheading) detail.textContent = subheading;
      detail.hidden = subheading === '';
    }

    if (p.debug) {
      if (frameDt > 0 && !paused) {
        frames[frameIndex] = frameDt * 1000;
        frameIndex = (frameIndex + 1) % frames.length;
        debugElapsed += frameDt;
      }
      if (!stats.textContent || debugElapsed >= 0.15) {
        debugElapsed = 0;
        const times = frames.filter(Number.isFinite).sort((a, b) => a - b);
        const p95 = times[Math.ceil(times.length * 0.95) - 1]?.toFixed(1) ?? '–';
        const lastJump = game.takeoff
          ? `${game.takeoff.speed.toFixed(0)} u/s · ${(jumpHeight(game.takeoff.speed, p) / p.floorGap).toFixed(2)} floors`
          : '–';
        const next = nextIntroduction(game.floor, p.rules);
        const introduction = next ? `${next.type} (floor ${next.floor})` : 'all introduced';
        stats.textContent = `vx ${game.player.vx.toFixed(0)}  vy ${game.player.vy.toFixed(0)}\nJump ${lastJump}\nScroll ${game.scroll.speed.toFixed(1)} u/s · Frame p95 ${p95} ms\nSeed ${game.seed || '(empty)'}\nNext platform: ${introduction}\nEffects: ${activeEffects}\nEnemies: ${game.tower.enemies.length}`;
      }
    }
  };
}
