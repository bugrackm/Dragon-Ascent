import { holdingThrow } from '../../boss/patterns.js';
import { RIGS } from '../../boss/rig.js';
import { PROJECTILE_FRAMES, WARDEN_FRAMES } from '../../boss-frames.js';
import { bossDragonPose } from '../../dragon.js';
import { HUD } from '../../theme.js';
import { atlasScale } from '../dragon-atlas.js';
import { createDustPainter } from '../dust.js';
import { createArenaSky } from '../sky.js';
import { drawAnchored, drawFrame, loadAtlas } from '../sprites.js';
import { createRigPainter, shakeArena } from './rig.js';
import { createDashPainter } from './dash.js';
import { createHealthPainter } from './health.js';
import { createHeartPainter } from './hearts.js';
import { createMedallions } from './medallions.js';
import { createHazardEffects, drawProjectiles } from './hazards.js';
import { createShotPainter } from './shots.js';

let loading;
let art;

const PLAYER_DRAW_WIDTH = 40;

async function optionalAtlas(path)
{
    try
    {
        return (await loadAtlas(path));
    }
    catch
    {
        return (null);
    }
}

export async function loadBossArt()
{
    let atlases;
    let id;

    if (!loading)
    {
        atlases = [optionalAtlas('assets/boss/wardens.png'), optionalAtlas('assets/boss/projectiles.png')];
        atlases.push(optionalAtlas('assets/hud/hearts.png'));
        atlases.push(optionalAtlas('assets/hud/bar.webp'));
        atlases.push(optionalAtlas('assets/hud/socket.webp'));
        atlases.push(optionalAtlas('assets/boss/rocks.png'));
        atlases.push(optionalAtlas('assets/hud/boss-bar.png'));
        atlases.push(optionalAtlas('assets/hud/dash.png'));
        for (id of Object.keys(RIGS))
            atlases.push(optionalAtlas('assets/boss/rig-' + id + '.png'));
        loading = Promise.all(atlases);
    }
    art = await loading;
    return (art[0]);
}

function fallbackAtlas(frames)
{
    let canvas;
    let ctx;
    let frame;
    let name;
    let width;
    let height;

    width = 0;
    height = 0;
    for (frame of Object.values(frames))
    {
        width = Math.max(width, frame.x + frame.w);
        height = Math.max(height, frame.y + frame.h);
    }
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    ctx = canvas.getContext('2d');
    ctx.strokeStyle = HUD.ink;
    ctx.lineWidth = 4;
    for ([name, frame] of Object.entries(frames))
    {
        ctx.fillStyle = name === 'fireball' ? '#ffda51' : '#f45d43';
        ctx.beginPath();
        ctx.ellipse(frame.x + frame.w / 2, frame.y + frame.h / 2,
            frame.w / 2 - 2, frame.h / 2 - 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
    return (canvas);
}

function flashAtlas(atlas)
{
    let canvas;
    let ctx;

    canvas = document.createElement('canvas');
    canvas.width = atlas.width;
    canvas.height = atlas.height;
    ctx = canvas.getContext('2d');
    ctx.drawImage(atlas, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return (canvas);
}

export function drawWarden(ctx, game, atlas, flash, motion)
{
    let boss;
    let pose;
    let frame;
    let box;
    let x;
    let y;
    let w;
    let h;

    boss = game.boss;
    pose = 'idle';
    if (boss.phase === 2)
        pose = 'rage';
    else if (game.attack && game.tick < game.attack.launch + 30)
        pose = 'attack';
    frame = WARDEN_FRAMES[game.id + '_' + pose];
    box = frame.hurt_box;
    x = boss.x - (box.x + box.w / 2) * boss.scale;
    y = boss.y - (box.y + box.h / 2) * boss.scale;
    w = frame.w * boss.scale;
    h = frame.h * boss.scale;
    if (motion && game.tick - boss.phaseTick < 36 && !holdingThrow(game))
        x += 6 * Math.sin(game.tick * 0.8);
    drawFrame(ctx, atlas, frame, x, y, w, h);
    if (game.tick - boss.hitTick < 7)
    {
        ctx.globalAlpha = 0.48 * (1 - (game.tick - boss.hitTick) / 7);
        drawFrame(ctx, flash, frame, x, y, w, h);
        ctx.globalAlpha = 1;
    }
}

function drawPlayer(ctx, game, skin, sprite, time, motion, draw_dust, draw_muzzle)
{
    let player;
    let pose;
    let frame;
    let scale;
    let chest;
    let y;
    let facing;

    player = game.player;
    pose = bossDragonPose(game, time);
    frame = skin.frames[pose.frame];
    scale = PLAYER_DRAW_WIDTH * skin.draw_scale / skin.foot_span;
    chest = frame.foot_y - skin.frames.glide.h * 0.42;
    y = player.y;
    facing = pose.facing ?? player.facing;
    if (draw_dust)
        draw_dust(game, pose, time, player.x, y + (frame.foot_y - chest) * scale, 0);
    if (motion)
        y += pose.bob;
    ctx.save();
    if (game.tick < player.immuneUntil && Math.floor(game.tick / 7) % 2 === 0)
        ctx.globalAlpha = 0.38;
    ctx.translate(player.x, y);
    ctx.rotate(pose.tilt);
    drawAnchored(ctx, sprite.image, frame, 0, 0, frame.anchor_x, chest, scale, facing < 0,
        sprite.frames[pose.frame]);
    draw_muzzle(game, frame, scale, facing);
    ctx.restore();
}

export function createBossPainter(ctx, cache, items, fire_atlas, spark_glow, get_dragon_atlas)
{
    let wardens;
    let projectiles;
    let sky;
    let flash;
    let arm;
    let rocks;
    let hazards;
    let health;
    let dash;
    let motion;
    let rigs;
    let id;
    let atlas;
    let i;
    let draw_dust;
    let shots;
    let hearts;
    let badges;
    let heart_atlas;
    let bar;
    let socket;
    let frame;
    let emblem;
    let rig_atlases;

    [wardens, projectiles, heart_atlas, bar, socket, rocks, frame, emblem, ...rig_atlases] = art;
    wardens ??= fallbackAtlas(WARDEN_FRAMES);
    projectiles ??= fallbackAtlas(PROJECTILE_FRAMES);
    sky = createArenaSky(ctx, cache);
    rigs = {};
    i = 0;
    for (id of Object.keys(RIGS))
    {
        atlas = rig_atlases[i++];
        if (id === 'meander')
            arm = atlas;
        if (atlas)
            rigs[id] = createRigPainter(ctx, atlas, flashAtlas(atlas), projectiles);
        else
            flash ??= flashAtlas(wardens);
    }
    hearts = createHeartPainter(ctx, heart_atlas, bar);
    motion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function paint(game, lang, skin, dragon, dt = 0)
    {
        let time;
        let scale;
        let sprite;
        let shaken;

        time = game.tick * game.params.rules.step;
        health ??= createHealthPainter(frame);
        dash ??= createDashPainter(ctx, emblem, items);
        health(game, lang, !motion.matches, dt);
        ctx.save();
        if (rigs[game.id] && !motion.matches)
            shaken = shakeArena(ctx, game);
        sky(game, time, shaken);
        if (rigs[game.id])
            rigs[game.id](game, !motion.matches, dt);
        else
            drawWarden(ctx, game, wardens, flash, !motion.matches);
        badges ??= createMedallions(socket);
        hazards ??= createHazardEffects(ctx, arm, rocks);
        shots ??= createShotPainter(ctx, fire_atlas, spark_glow);
        shots.drawShots(game, !motion.matches, dt);
        drawProjectiles(ctx, projectiles, game, badges, !motion.matches, hazards, dt);
        if (game.grounded)
            draw_dust ??= createDustPainter(ctx, game.zone);
        scale = atlasScale(game.params, skin, ctx.canvas.width, PLAYER_DRAW_WIDTH);
        sprite = get_dragon_atlas(dragon, skin.frames, scale);
        drawPlayer(ctx, game, skin, sprite, time, !motion.matches, draw_dust, shots.drawMuzzle);
        ctx.restore();
        hearts.drawHearts(game, !motion.matches, dt);
        dash(game, !motion.matches);
    }

    paint.clearSkyBitmap = sky.clearBitmap;
    return (paint);
}
