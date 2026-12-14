import { DEFAULT_DRAGON_STAGE, DRAGON_SKINS, DRAGON_STAGES } from '../dragon-skins.js';
import { drawFrame, loadAtlas } from './sprites.js';
import { WORLD_FRAMES } from '../world-frames.js';
import { drawHudText, hudFont } from './lettering.js';
import { deathLineAt } from '../fire-warning.js';
import { KICK_TIME } from '../game.js';
import { translate } from '../i18n.js';
import { clamp, tuningEntries, wingThreshold } from '../params.js';
import { jumpHeight, relativeX, wrapX } from '../physics.js';
import { statusText } from '../status.js';
import { zoneAtCamera } from '../theme.js';
import { nextIntroduction } from '../world/generator.js';
import { createDragonPainter } from './dragon.js';
import { createRisingFire } from './fire.js';
import { createInventoryHud } from './inventory.js';
import { PICKUP_DRAW_SIZE, setEffectIcon } from './items.js';
import { drawEnemies, drawFireWarning, drawFlyingCoins, drawItemEffects } from './objects.js';
import { drawPlatform } from './platforms.js';
import { createSky } from './sky.js';
import { createBackdropCache } from './backdrop-cache.js';

function drawWorld(ctx, game, alpha, time, draw_sky, draw_dragon, atlas, region_atlas, item_atlas)
{
  const p = game.params;
  const { width, playerHeight } = p.rules;
  const { player, previous, viewHeight } = game;
  const cameraY = previous.cameraY + (game.cameraY - previous.cameraY) * alpha;
  const dx = relativeX(player.x, previous.x, p);
  const position = previous.x + dx * alpha;
  const x = p.walls ? position : wrapX(position, width);
  const feet = previous.y + (player.y - previous.y) * alpha - cameraY;

  draw_sky(game, cameraY, time);
  for (const platform of game.tower.platforms) {
    const y = platform.y - cameraY;
    if (y < -48 || y > viewHeight + p.rules.pickupHeight + PICKUP_DRAW_SIZE) continue;
    drawPlatform(ctx, atlas, region_atlas, item_atlas, platform, cameraY, time, p);
  }

  drawFlyingCoins(ctx, atlas, game.flyingCoins, cameraY, time, p);
  drawEnemies(ctx, atlas, game.tower.enemies, cameraY, viewHeight, time, p);
  drawItemEffects(ctx, game, x, feet, cameraY, alpha);
  draw_dragon(ctx, game, x, feet, cameraY, time);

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
    ctx.save();
    ctx.globalAlpha = clamp(1 - t, 0, 1);
    ctx.textAlign = 'center';
    drawHudText(ctx, `+${game.pop.gained}`, clamp(x, 24, width - 24), feet - playerHeight - 10 - 25 * t, 23);
    ctx.restore();
  }
}

function createEffectsHud(atlas)
{
  let hud;
  let kind;
  let effect;

  hud = {};
  for (kind of ['boost', 'magnet', 'fire'])
  {
    effect = document.querySelector(`#effect-${kind}`);
    setEffectIcon(effect.firstElementChild, atlas, kind);
    hud[kind] = effect;
  }
  return (hud);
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

export async function createRenderer(canvas, p, opening_y, fire_preview, lang)
{
  let stage;
  let skin;

  stage = p.dragonStage ?? DEFAULT_DRAGON_STAGE;
  skin = DRAGON_STAGES[stage];
  if (stage === DEFAULT_DRAGON_STAGE)
    skin = DRAGON_SKINS[p.skin] ?? skin;
  const cache = createBackdropCache();
  const opening_zone = zoneAtCamera(opening_y, opening_y, p).zone;
  const [atlas, dragon_atlas, item_atlas, fire_atlas, region_atlas] = await Promise.all([
    loadAtlas('assets/world/world.png'), loadAtlas(skin.atlas), loadAtlas('assets/items/items.png'),
    loadAtlas('assets/fire/fire.png'), loadAtlas('assets/world/regions.png'),
    cache.get(opening_zone, false).ready, document.fonts.load(hudFont(20)),
  ]);
  const ctx = canvas.getContext('2d', { alpha: false });
  const draw_sky = createSky(ctx, p, cache, lang);
  const draw_dragon = createDragonPainter(p, skin, dragon_atlas);
  const draw_fire = createRisingFire(ctx, fire_atlas, p.rules.width);
  const floor = document.querySelector('#floor');
  const hurry = document.querySelector('#hurry');
  const coins = document.querySelector('#coins');
  const coin_count = document.querySelector('#coin-count');
  const coin_icon = document.querySelector('#coin-icon');
  const fill = document.querySelector('#speed-fill');
  const mark = document.querySelector('#speed-mark');
  const status = document.querySelector('#status');
  const title = document.querySelector('#status-title');
  const cause_line = document.querySelector('#status-cause');
  const detail = document.querySelector('#status-detail');
  const stats = document.querySelector('#stats');
  const render_inventory = createInventoryHud(document.querySelector('#item-slots'), item_atlas, p.rules.itemSlots, lang);
  const effectsHud = createEffectsHud(item_atlas);
  const threshold = wingThreshold(p);
  drawFrame(coin_icon.getContext('2d'), atlas, WORLD_FRAMES.coin_front, 0, 0, coin_icon.width, coin_icon.height);
  mark.style.left = `${clamp(threshold / p.maxSpeed, 0, 1) * 100}%`;

  const frames = new Array(p.rules.debugFrames);
  let frameIndex = 0;
  let debugElapsed = 0;
  let fire_time = 0;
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
    let time;
    let death_line_y;

    ctx.setTransform(canvas.width / p.rules.width, 0, 0, canvas.height / game.viewHeight, 0, 0);
    const speed = Math.abs(game.player.vx);
    const fast = speed >= threshold;
    time = Math.max(0, game.tick - 1 + alpha) * p.rules.step;
    drawWorld(ctx, game, alpha, time, draw_sky, draw_dragon, atlas, region_atlas, item_atlas);
    if (!paused)
      fire_time += clamp(frameDt, 0, p.rules.maxFrameDt);
    death_line_y = deathLineAt(game.cameraY, game.viewHeight) - game.cameraY;
    if (fire_preview)
      death_line_y -= 140;
    if (!game.tutorial || game.tutorial.awake || fire_preview)
    {
      draw_fire(game.viewHeight, death_line_y, fire_time);
      drawFireWarning(ctx, game.warning, p.rules.width, game.viewHeight, time);
    }
    const activeEffects = renderEffects(effectsHud, game);
    render_inventory(game.inventory, !paused && game.state === 'running');
    if (floor.textContent !== String(game.floor))
      floor.textContent = String(game.floor);
    if (coin_count.textContent !== String(game.coins))
    {
      coin_count.textContent = String(game.coins);
      coins.setAttribute('aria-label', translate(lang, 'aria.coins', { n: game.coins }));
    }
    hurry.hidden = paused || game.state !== 'running' || game.tick >= game.scroll.hurryUntil;
    fill.style.transform = `scaleX(${clamp(speed / p.maxSpeed, 0, 1)})`;
    fill.classList.toggle('fast', fast);

    status.hidden = !paused && game.state === 'running';
    if (!status.hidden)
    {
      const { heading, subheading, cause = '' } = statusText(game, paused, lang);
      if (title.textContent !== heading)
        title.textContent = heading;
      if (cause_line.textContent !== cause)
        cause_line.textContent = cause;
      cause_line.hidden = cause === '';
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
