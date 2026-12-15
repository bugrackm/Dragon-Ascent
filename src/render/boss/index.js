import { DASH_COOLDOWN } from '../../boss/fight.js';
import { holdingThrow } from '../../boss/patterns.js';
import { RIGS } from '../../boss/rig.js';
import { PROJECTILE_FRAMES, WARDEN_FRAMES } from '../../boss-frames.js';
import { bossDragonPose } from '../../dragon.js';
import { translate } from '../../i18n.js';
import { clamp } from '../../params.js';
import { HUD } from '../../theme.js';
import { createDustPainter } from '../dust.js';
import { drawItemIcon } from '../items.js';
import { createArenaSky } from '../sky.js';
import { drawAnchored, drawFrame, loadAtlas } from '../sprites.js';
import { createRigPainter, shakeArena } from './rig.js';
import { drawProjectiles } from './hazards.js';
import { createShotPainter } from './shots.js';

let loading;
let art;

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

function tinted(atlas, colors)
{
    let canvas;
    let ctx;
    let kind;
    let frame;

    canvas = document.createElement('canvas');
    canvas.width = atlas.width;
    canvas.height = atlas.height;
    ctx = canvas.getContext('2d');
    ctx.drawImage(atlas, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    for (kind of Object.keys(colors))
    {
        frame = PROJECTILE_FRAMES[kind];
        ctx.fillStyle = colors[kind];
        if (kind === 'all')
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        else
            ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
    }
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

function drawPlayer(ctx, game, skin, atlas, time, motion, draw_dust, draw_muzzle)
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
    scale = 40 * skin.draw_scale / skin.foot_span;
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
    drawAnchored(ctx, atlas, frame, 0, 0, frame.anchor_x, chest, scale, facing < 0);
    draw_muzzle(game, frame, scale, facing);
    ctx.restore();
}

function heart(ctx, x, y, full)
{
    ctx.beginPath();
    ctx.moveTo(x, y + 16);
    ctx.bezierCurveTo(x - 36, y - 7, x - 12, y - 24, x, y - 11);
    ctx.bezierCurveTo(x + 12, y - 24, x + 36, y - 7, x, y + 16);
    ctx.fillStyle = full ? '#ea422f' : HUD.slate;
    ctx.fill();
    ctx.strokeStyle = HUD.ink;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#ffdc8c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (full)
    {
        ctx.fillStyle = '#ffbda1';
        ctx.beginPath();
        ctx.arc(x - 8, y - 7, 3, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawStatus(ctx, game, items)
{
    let y;
    let x;
    let i;
    let ready;

    y = game.viewHeight - 53;
    x = game.params.rules.width - 49;
    ready = clamp(1 - (game.player.dashReady - game.tick) / DASH_COOLDOWN, 0, 1);
    for (i = 0; i < 3; i++)
        heart(ctx, 43 + 44 * i, y, i < game.player.hearts);
    ctx.beginPath();
    ctx.arc(x, y, 28, 0, 2 * Math.PI);
    ctx.fillStyle = HUD.slate;
    ctx.fill();
    ctx.strokeStyle = HUD.ink;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 28, -Math.PI / 2, Math.PI * (2 * ready - 0.5));
    ctx.strokeStyle = ready === 1 ? HUD.fast : HUD.brass;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.globalAlpha = ready === 1 ? 1 : 0.46;
    drawItemIcon(ctx, items, 'dash', x, y, 39);
    ctx.globalAlpha = 1;
}

export function createBossPainter(ctx, cache, items, fire_atlas, spark_glow)
{
    let wardens;
    let projectiles;
    let sky;
    let flash;
    let warm;
    let label;
    let hp;
    let motion;
    let rigs;
    let id;
    let atlas;
    let i;
    let draw_dust;
    let shots;

    [wardens, projectiles] = art;
    wardens ??= fallbackAtlas(WARDEN_FRAMES);
    projectiles ??= fallbackAtlas(PROJECTILE_FRAMES);
    sky = createArenaSky(ctx, cache);
    rigs = {};
    i = 2;
    for (id of Object.keys(RIGS))
    {
        atlas = art[i++];
        if (atlas)
            rigs[id] = createRigPainter(ctx, atlas, tinted(atlas, { all: '#fff' }), projectiles);
        else
            flash ??= tinted(wardens, { all: '#fff' });
    }
    warm = tinted(projectiles, { rock: '#ff5b172e', fist: '#ed5c203f' });
    label = document.querySelector('#boss-health label');
    hp = document.querySelector('#boss-hp');
    motion = window.matchMedia('(prefers-reduced-motion: reduce)');

    return (function paint(game, lang, skin, dragon, dt = 0)
    {
        let name;
        let time;

        time = game.tick * game.params.rules.step;
        name = translate(lang, 'boss.' + game.id);
        if (label.textContent !== name)
            label.textContent = name;
        if (hp.max !== game.boss.maxHp)
            hp.max = game.boss.maxHp;
        if (hp.value !== game.boss.hp)
            hp.value = game.boss.hp;
        ctx.save();
        if (rigs[game.id] && !motion.matches)
            shakeArena(ctx, game);
        sky(game, time);
        if (rigs[game.id])
            rigs[game.id](game, !motion.matches, dt);
        else
            drawWarden(ctx, game, wardens, flash, !motion.matches);
        shots ??= createShotPainter(ctx, fire_atlas, spark_glow);
        shots.drawShots(game, !motion.matches, dt);
        drawProjectiles(ctx, warm, game);
        if (game.grounded)
            draw_dust ??= createDustPainter(ctx, game.zone);
        drawPlayer(ctx, game, skin, dragon, time, !motion.matches, draw_dust, shots.drawMuzzle);
        ctx.restore();
        drawStatus(ctx, game, items);
    });
}
