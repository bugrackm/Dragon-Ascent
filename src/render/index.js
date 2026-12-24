import { motionSettings } from '../ui/motion.js';
import { createScreenFade } from './screen-fade.js';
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
import { createCounters } from '../ui/counters.js';
import { clamp, tuningEntries, wingThreshold } from '../params.js';
import { jumpHeight, relativeX, wrapX } from '../physics.js';
import { zoneAtCamera } from '../theme.js';
import { nextIntroduction } from '../world/generator.js';
import { createDragonPainter } from './dragon.js';
import { createDragonAtlasCache } from './dragon-atlas.js';
import { createFireAura } from './fire-aura.js';
import { createSparkGlow } from './fire.js';
import { createKorPainter } from './kor.js';
import { deathSurge } from '../kor-motion.js';
import { createInventoryHud } from './inventory.js';
import { PICKUP_DRAW_SIZE, setEffectIcon } from './items.js';
import { createFireWarning, createMagnetGlow, drawEnemies, drawFlyingCoins, drawItemEffects } from './objects.js';
import { drawPlatform } from './platforms.js';
import { createSky } from './sky.js';
import { createBackdropCache } from './backdrop-cache.js';
import { drawChainHud } from './chain-hud.js';
import { createChainTrail } from './chain-trail.js';
import { drawArrival, drawEscape } from './moments.js';
import { createImpact, drawImpact, nudgeWorld, platformDip, stepImpact } from './impact.js';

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

function drawWorld(ctx, game, alpha, time, draw_sky, draw_dragon, atlas, region_atlas, item_atlas, draw_effects, impact, reduced)
{
  const p = game.params;
  const { width, playerHeight } = p.rules;
  const { player, previous, viewHeight } = game;
  const cameraY = previous.cameraY + (game.cameraY - previous.cameraY) * alpha;
  const dx = relativeX(player.x, previous.x, p);
  const position = previous.x + dx * alpha;
  const x = p.walls ? position : wrapX(position, width);
  const feet = previous.y + (player.y - previous.y) * alpha - cameraY;

  stepImpact(impact, game, time, reduced);
  draw_sky(game, cameraY, time, nudgeWorld(ctx, impact, game));
  for (const platform of game.tower.platforms) {
    const y = platform.y - cameraY;
    if (y < -48 || y > viewHeight + p.rules.pickupHeight + PICKUP_DRAW_SIZE) continue;
    drawPlatform(ctx, atlas, region_atlas, item_atlas, platform, cameraY, time, p, platformDip(impact, platform));
  }

  drawImpact(ctx, impact, game, cameraY);
  drawFlyingCoins(ctx, atlas, game, x, feet, cameraY, time);
  drawEnemies(ctx, atlas, game.tower.enemies, cameraY, viewHeight, time, p);
  draw_effects(game, x, feet, cameraY, alpha);
  draw_dragon(ctx, game, x, feet, cameraY, time);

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
    hud[kind] = { icon: effect, bar: effect.lastElementChild.firstElementChild.style, scale: null };
  }
  return (hud);
}

function renderEffects(hud, game)
{
  let fire_until;
  let tick;
  let p;
  let active;
  let timers;
  let labels;
  let kind;
  let seconds;
  let total;
  let effect;
  let hidden;
  let scale;

  ({ fireUntil: fire_until, tick, params: p } = game);
  active = game.state === 'running';
  timers = [
    ['boost', game.player.boostLeft, p.boost[1]],
    ['magnet', (game.effects.magnetUntil - tick) * p.rules.step, p.magnetTime],
    ['fire', (fire_until - tick) * p.rules.step, p.fireTime],
  ];
  if (p.debug)
    labels = [];
  for ([kind, seconds, total] of timers)
  {
    effect = hud[kind];
    hidden = !active || seconds <= 1e-9;
    if (effect.icon.hidden !== hidden)
      effect.icon.hidden = hidden;
    if (hidden)
      continue;
    scale = clamp(seconds / total, 0, 1);
    if (effect.scale !== scale)
    {
      effect.bar.transform = `scaleX(${scale})`;
      effect.scale = scale;
    }
    if (labels)
      labels.push(`${kind} ${seconds.toFixed(1)}s`);
  }
  if (labels)
    return (labels.join(', ') || 'none');
}

export function renderSpeed(fill, velocity, max_speed, threshold)
{
  let speed;
  let fraction;
  let fast;

  speed = Math.abs(velocity);
  fraction = String(clamp(speed / max_speed, 0, 1));
  fast = speed >= threshold;
  if (fill.style.getPropertyValue('--speed') !== fraction)
    fill.style.setProperty('--speed', fraction);
  if (fill.classList.contains('fast') !== fast)
    fill.classList.toggle('fast', fast);
}

export async function createRenderer(canvas, p, opening_y, fire_preview, lang, mode)
{
  let motion;
  let fade;
  let counters;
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
  let draw_sky;
  let impact;
  let get_dragon_atlas;

  skin = dragonSkin(p);
  requested_skin = skin;
  const cache = createBackdropCache();
  opening_zone = 0;
  if (mode !== 'boss')
    opening_zone = zoneAtCamera(opening_y, opening_y, p).zone;
  const [atlas, dragon_atlas, item_atlas, fire_atlas, region_atlas, kor_atlas, wakes] = await Promise.all([
    loadAtlas('assets/world/world.png'), loadDragon(skin), loadAtlas('assets/items/items.png'),
    loadAtlas('assets/fire/fire.png'), loadAtlas('assets/world/regions.png'),
    loadAtlas('assets/fire/kor.webp'), loadAtlas('assets/trail/wakes.webp').catch(() => null),
    mode === 'boss' ? loadBossArt() : null,
    cache.get(opening_zone, false).ready, document.fonts.load(hudFont(20)),
  ]);
  const ctx = canvas.getContext('2d', { alpha: false });
  glow = createMagnetGlow();
  spark_glow = createSparkGlow(ctx);
  draw_chain_trail = createChainTrail(ctx, wakes);
  draw_aura = createFireAura(ctx, fire_atlas, spark_glow);
  draw_warning = createFireWarning(ctx, p.rules.width);
  dragon = dragon_atlas;
  get_dragon_atlas = createDragonAtlasCache();
  draw_dragon = createDragonPainter(p, skin, dragon_atlas, draw_chain_trail, get_dragon_atlas);
  const draw_kor = createKorPainter(ctx, kor_atlas, p.rules.width, spark_glow);
  const hurry = document.querySelector('#hurry');
  motion = motionSettings(document);
  fade = createScreenFade(ctx, motion);
  counters = createCounters(document, motion);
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
    drawEscape(ctx, kor_atlas, game, x, feet, camera_y, alpha, lang, motion.reduced);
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
    let hidden;
    let stats_text;

    next = dragonSkin(game.params);
    if (next !== requested_skin)
      changeStage(game.params, next);
    if (paused || menu_theme)
      fade.clear();
    if (menu_theme)
    {
      draw_menu ??= createMenuPainter(ctx, game.seed);
      if (!in_menu)
      {
        in_menu = true;
        if (!status.hidden)
          status.hidden = true;
        render_inventory(game.inventory, false, language);
      }
      dpr = Math.min(window.devicePixelRatio || 1, p.rules.maxDpr);
      draw_menu(menu_theme, frame_dt, canvas.width / dpr, canvas.height / dpr);
      return;
    }
    if (in_menu)
    {
      if (!paused && game.state === 'running')
        fade.capture();
      in_menu = false;
      draw_menu(null);
    }
    if (language !== lang)
    {
      lang = language;
      draw_sky = null;
    }
    ctx.setTransform(canvas.width / p.rules.width, 0, 0, canvas.height / game.viewHeight, 0, 0);
    if (game.mode === 'boss')
    {
      draw_sky = null;
      draw_boss ??= createBossPainter(ctx, cache, item_atlas, fire_atlas, spark_glow, get_dragon_atlas);
      draw_boss(game, lang, skin, dragon, frame_dt);
      fade.draw(frame_dt);
      return;
    }
    if (!draw_sky)
    {
      draw_boss?.clearSkyBitmap();
      draw_sky = createSky(ctx, p, cache, lang);
    }
    if (tutorialPaused(game.tutorial?.lesson))
    {
      alpha = 1;
      paused = true;
    }
    time = Math.max(0, game.tick - 1 + alpha) * p.rules.step;
    if (seed !== game.seed)
    {
      seed = game.seed;
      fire_seed = hashString(seed);
    }
    impact ??= createImpact(ctx, p.zoneOffset);
    ctx.save();
    drawWorld(ctx, game, alpha, time, draw_sky, draw_dragon, atlas, region_atlas, item_atlas, drawEffects,
      impact, motion.reduced);
    if (game.grounded && !fire_preview)
      fire_time = 0;
    else if (!paused || game.state === 'dead')
      fire_time += clamp(frame_dt, 0, p.rules.maxFrameDt);
    death_line_y = deathLineAt(game.cameraY, game.viewHeight) - game.cameraY;
    if (fire_preview)
      death_line_y -= 140;
    if (fire_preview || (!game.grounded && !game.tutorial))
    {
      draw_kor(game.viewHeight, death_line_y, fire_time, game.danger, game.tick < game.scroll.hurryUntil, fire_seed,
        fire_preview ? Infinity : fire_time, deathSurge(game.deadTicks * p.rules.step));
      draw_warning(game.warning, game.viewHeight, time);
    }
    ctx.restore();
    const activeEffects = renderEffects(effectsHud, game);
    drawChainHud(ctx, game, alpha, lang);
    drawArrival(ctx, game, alpha, lang, motion.reduced);
    fade.draw(frame_dt);
    render_inventory(game.inventory, !paused && game.state === 'running', lang);
    counters(game, lang);
    hidden = paused || game.state !== 'running' || game.tick >= game.scroll.hurryUntil;
    if (hurry.hidden !== hidden)
      hurry.hidden = hidden;
    renderSpeed(fill, game.player.vx, p.maxSpeed, threshold);

    hidden = paused || game.state !== 'ready';
    if (status.hidden !== hidden)
      status.hidden = hidden;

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
        stats_text = `vx ${game.player.vx.toFixed(0)}  vy ${game.player.vy.toFixed(0)}\nJump ${lastJump}\nScroll ${game.scroll.speed.toFixed(1)} u/s · Frame p95 ${p95} ms\nSeed ${game.seed || '(empty)'}\nNext platform: ${introduction}\nEffects: ${activeEffects}\nEnemies: ${game.tower.enemies.length}`;
        if (stats.textContent !== stats_text)
          stats.textContent = stats_text;
      }
    }
  });
}
