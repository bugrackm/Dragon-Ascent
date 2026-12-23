import { createBossPainter, loadBossArt } from './boss/index.js';
import { loadDragon } from './recolour.js';
import { dragonSkin } from '../dragon-skins.js';
import { createMenuPainter } from './menu.js';
import { drawFrame, loadAtlas } from './sprites.js';
import { WORLD_FRAMES } from '../world-frames.js';
import { drawHudText, hudFont } from './lettering.js';
import { hashString } from '../rng.js';
import { deathLineAt } from '../fire-warning.js';
import { tutorialPaused } from '../tutorial.js';
import { KICK_TIME } from '../game.js';
import { translate } from '../i18n.js';
import { clamp, tuningEntries, wingThreshold } from '../params.js';
import { jumpHeight, relativeX, wrapX } from '../physics.js';
import { zoneAtCamera } from '../theme.js';
import { nextIntroduction } from '../world/generator.js';
import { createDragonPainter } from './dragon.js';
import { createDragonAtlasCache } from './dragon-atlas.js';
import { createFireAura } from './fire-aura.js';
import { createRisingFire, createSparkGlow } from './fire.js';
import { createInventoryHud } from './inventory.js';
import { PICKUP_DRAW_SIZE, setEffectIcon } from './items.js';
import { createFireWarning, createMagnetGlow, drawEnemies, drawFlyingCoins, drawItemEffects } from './objects.js';
import { drawPlatform } from './platforms.js';
import { createSky } from './sky.js';
import { createBackdropCache } from './backdrop-cache.js';
import { drawChainHud } from './chain-hud.js';
import { createChainTrail } from './chain-trail.js';

function drawBonusPop(ctx, atlas, game, alpha, x, feet)
{
  let progress;
  let center_x;
  let baseline;

  progress = (game.tick - game.bonusPop.tick + alpha) * game.params.rules.step / game.params.rules.popTime;
  center_x = clamp(x + 12, 40, game.params.rules.width - 40);
  baseline = feet - game.params.rules.playerHeight - 40 - 25 * progress;
  ctx.save();
  ctx.globalAlpha = clamp(1 - progress, 0, 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  drawFrame(ctx, atlas, WORLD_FRAMES.coin_front, center_x - 30, baseline - 20, 22, 22);
  drawHudText(ctx, '+' + game.bonusPop.amount, center_x - 3, baseline, 23, '#ffd66c');
  ctx.restore();
}

function drawWorld(ctx, game, alpha, time, draw_sky, draw_dragon, atlas, region_atlas, item_atlas, draw_effects)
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

  drawFlyingCoins(ctx, atlas, game, x, feet, cameraY, time);
  drawEnemies(ctx, atlas, game.tower.enemies, cameraY, viewHeight, time, p);
  draw_effects(game, x, feet, cameraY, alpha);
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
  if (game.bonusPop)
    drawBonusPop(ctx, atlas, game, alpha, x, feet);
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

export async function createRenderer(canvas, p, opening_y, fire_preview, lang, mode)
{
  let requested_skin;
  let draw_menu;
  let in_menu;
  let skin;
  let icon;
  let dragon;
  let draw_boss;
  let opening_zone;
  let glow;
  let spark_glow;
  let draw_aura;
  let draw_warning;
  let seed;
  let fire_seed;
  let draw_chain_trail;
  let draw_dragon;
  let get_dragon_atlas;

  skin = dragonSkin(p);
  requested_skin = skin;
  const cache = createBackdropCache();
  opening_zone = 0;
  if (mode !== 'boss')
    opening_zone = zoneAtCamera(opening_y, opening_y, p).zone;
  const [atlas, dragon_atlas, item_atlas, fire_atlas, region_atlas, projectiles, rocks, clouds, breath] = await Promise.all([
    loadAtlas('assets/world/world.png'), loadDragon(skin), loadAtlas('assets/items/items.png'),
    loadAtlas('assets/fire/fire.png'), loadAtlas('assets/world/regions.png'),
    loadAtlas('assets/boss/projectiles.png').catch(() => null),
    loadAtlas('assets/boss/rocks.png').catch(() => null),
    loadAtlas('assets/backdrop/clouds.webp').catch(() => null),
    loadAtlas('assets/fire/breath.webp').catch(() => null),
    mode === 'boss' ? loadBossArt() : null,
    cache.get(opening_zone, false).ready, document.fonts.load(hudFont(20)),
  ]);
  const ctx = canvas.getContext('2d', { alpha: false });
  glow = createMagnetGlow();
  spark_glow = createSparkGlow(ctx);
  draw_chain_trail = createChainTrail(ctx, { breath, projectiles, rocks, clouds });
  draw_aura = createFireAura(ctx, fire_atlas, spark_glow);
  draw_warning = createFireWarning(ctx, p.rules.width);
  dragon = dragon_atlas;
  let draw_sky = createSky(ctx, p, cache, lang);
  get_dragon_atlas = createDragonAtlasCache();
  draw_dragon = createDragonPainter(p, skin, dragon_atlas, draw_chain_trail, get_dragon_atlas);
  const draw_fire = createRisingFire(ctx, fire_atlas, p.rules.width, spark_glow);
  const floor = document.querySelector('#floor');
  const hurry = document.querySelector('#hurry');
  const coins = document.querySelector('#coins');
  const coin_count = document.querySelector('#coin-count');
  const fill = document.querySelector('#speed-fill');
  const mark = document.querySelector('#speed-mark');
  const status = document.querySelector('#status');
  const stats = document.querySelector('#stats');
  const render_inventory = createInventoryHud(document.querySelector('#item-slots'), item_atlas, p.rules.itemSlots, lang);
  const effectsHud = createEffectsHud(item_atlas);
  const threshold = wingThreshold(p);
  for (icon of document.querySelectorAll('#coin-icon, .coin'))
    drawFrame(icon.getContext('2d'), atlas, WORLD_FRAMES.coin_front, 0, 0, icon.width, icon.height);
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

  function drawEffects(game, x, feet, camera_y, alpha)
  {
    drawItemEffects(ctx, game, x, feet, camera_y, alpha, glow);
    draw_aura(game, x, feet, camera_y, alpha, fire_seed);
  }

  async function changeStage(params, next)
  {
    let image;

    requested_skin = next;
    image = await loadDragon(next);
    if (requested_skin === next)
    {
      skin = next;
      dragon = image;
      draw_dragon = createDragonPainter(params, next, image, draw_chain_trail, get_dragon_atlas);
    }
  }

  return (function render(game, alpha, frame_dt, paused, language = lang, menu_theme = null)
  {
    let time;
    let death_line_y;
    let next;
    let dpr;

    next = dragonSkin(game.params);
    if (next !== requested_skin)
      changeStage(game.params, next);
    if (menu_theme)
    {
      draw_menu ??= createMenuPainter(ctx, game.seed);
      if (!in_menu)
      {
        in_menu = true;
        status.hidden = true;
        render_inventory(game.inventory, false, language);
      }
      dpr = Math.min(window.devicePixelRatio || 1, p.rules.maxDpr);
      draw_menu(menu_theme, frame_dt, canvas.width / dpr, canvas.height / dpr);
      return;
    }
    if (in_menu)
    {
      in_menu = false;
      draw_menu(null);
    }
    if (language !== lang)
    {
      lang = language;
      draw_sky = createSky(ctx, p, cache, lang);
    }
    ctx.setTransform(canvas.width / p.rules.width, 0, 0, canvas.height / game.viewHeight, 0, 0);
    if (game.mode === 'boss')
    {
      draw_boss ??= createBossPainter(ctx, cache, item_atlas, fire_atlas, spark_glow, get_dragon_atlas);
      draw_boss(game, lang, skin, dragon, frame_dt);
      return;
    }
    if (tutorialPaused(game.tutorial?.lesson))
    {
      alpha = 1;
      paused = true;
    }
    const speed = Math.abs(game.player.vx);
    const fast = speed >= threshold;
    time = Math.max(0, game.tick - 1 + alpha) * p.rules.step;
    if (seed !== game.seed)
    {
      seed = game.seed;
      fire_seed = hashString(seed);
    }
    drawWorld(ctx, game, alpha, time, draw_sky, draw_dragon, atlas, region_atlas, item_atlas, drawEffects);
    if (game.grounded && !fire_preview)
      fire_time = 0;
    else if (!paused)
      fire_time += clamp(frame_dt, 0, p.rules.maxFrameDt);
    death_line_y = deathLineAt(game.cameraY, game.viewHeight) - game.cameraY;
    if (fire_preview)
      death_line_y -= 140;
    if (fire_preview || (!game.grounded && !game.tutorial))
    {
      draw_fire(game.viewHeight, death_line_y, fire_time, game.danger, game.tick < game.scroll.hurryUntil, fire_seed);
      draw_warning(game.warning, game.viewHeight, time);
    }
    const activeEffects = renderEffects(effectsHud, game);
    drawChainHud(ctx, game, alpha, lang);
    render_inventory(game.inventory, !paused && game.state === 'running', lang);
    if (floor.textContent !== String(game.floor))
      floor.textContent = String(game.floor);
    if (coin_count.textContent !== String(game.coins))
    {
      coin_count.textContent = String(game.coins);
      coins.dataset.i18nN = coin_count.textContent;
      coins.setAttribute('aria-label', translate(lang, 'aria.coins', { n: game.coins }));
    }
    hurry.hidden = paused || game.state !== 'running' || game.tick >= game.scroll.hurryUntil;
    fill.style.transform = `scaleX(${clamp(speed / p.maxSpeed, 0, 1)})`;
    fill.classList.toggle('fast', fast);

    status.hidden = paused || game.state !== 'ready';

    if (p.debug) {
      if (frame_dt > 0 && !paused) {
        frames[frameIndex] = frame_dt * 1000;
        frameIndex = (frameIndex + 1) % frames.length;
        debugElapsed += frame_dt;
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
  });
}
