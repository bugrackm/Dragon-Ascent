import { rulerMarks } from '../ruler.js';
import { HUD, blendForeground, farGeometry, foregroundOf, zoneAtCamera, zoneEntryCamera, zonePalette } from '../theme.js';
import { drawDistantSky, drawRain, makeRays, makeStars, makeSun } from './ambient.js';
import { backdropKey, backdropLayout, drawBackdrop } from './backdrop-layout.js';
import { drawMist, drawParticles } from './atmosphere.js';
import { skyTextures } from './sky-textures.js';
import { drawHudText } from './lettering.js';

function makeGradient(ctx, colors, height)
{
    let gradient;
    let i;

    gradient = ctx.createLinearGradient(0, 0, 0, height);
    for (i = 0; i < colors.length; i++)
        gradient.addColorStop(i / (colors.length - 1), colors[i]);
    return (gradient);
}

function skyBitmap(ctx, scene)
{
    let width;
    let height;
    let bitmap;
    let paint;

    width = ctx.canvas.width;
    height = ctx.canvas.height;
    bitmap = scene.bitmap;
    if (!bitmap || bitmap.width !== width || bitmap.height !== height)
    {
        bitmap = document.createElement('canvas');
        bitmap.width = width;
        bitmap.height = height;
        paint = bitmap.getContext('2d', { alpha: false });
        paint.fillStyle = makeGradient(paint, scene.art.sky, height);
        paint.fillRect(0, 0, width, height);
        scene.bitmap = bitmap;
    }
    return (bitmap);
}

function makeScene(w, h, seed, zone, backdrop)
{
    let art;
    let points;
    let scene;

    art = zonePalette(zone);
    points = farGeometry(seed, zone);
    scene = {
        foreground: foregroundOf(art),
        textures: skyTextures(art, points),
        art, points, backdrop, bitmap: null,
        items: backdropLayout(backdropKey(art), points),
        rays: makeRays(w, h, art, points[0]),
        stars: makeStars(w, h, art, points), sun: makeSun(w, art), rain: art.ink + '59',
    };
    return (scene);
}

function layers(ctx, scene, w, h, camera_y, time, opacity, still)
{
    let climb;

    climb = Math.max(0, scene.entry - camera_y);
    if (still)
    {
        time = 0;
        climb = 0;
    }
    drawDistantSky(ctx, scene, w, h, climb, time, opacity);
    drawMist(ctx, scene, w, h, climb, time, opacity, false);
    drawBackdrop(ctx, scene, w, h, climb, time, opacity, still);
    drawMist(ctx, scene, w, h, climb, time, opacity, true);
    if (still)
        return;
    drawParticles(ctx, scene, w, h, climb, time, opacity);
    drawRain(ctx, scene, w, h, time, climb, opacity);
}

function drawWalls(ctx, w, h, camera_y, art, marks, scale, label_offset)
{
    let mark;
    let length;
    let size;
    let y;

    ctx.fillStyle = art.wall;
    ctx.fillRect(0, 0, 7, h);
    ctx.fillRect(w - 7, 0, 7, h);
    ctx.save();
    ctx.fillStyle = HUD.brass;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(3, 0, 1, h);
    ctx.fillRect(w - 4, 0, 1, h);
    ctx.scale(scale, scale);
    ctx.textAlign = 'left';
    for (mark of marks)
    {
        length = 5;
        if (mark.kind !== 'tick')
            length = 12;
        y = (mark.y - camera_y) / scale;
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = HUD.brass;
        ctx.fillRect(0, y, length, 1);
        ctx.fillRect(w / scale - length, y, length, 1);
        if (mark.label)
        {
            size = 11;
            if (mark.kind === 'zone')
                size = 13;
            ctx.globalAlpha = 1;
            y -= label_offset / scale;
            drawHudText(ctx, mark.label, length + 2, y, size);
        }
    }
    ctx.restore();
}

function paintSky(ctx, from, to, blend, w, h, camera_y, time, still, shaken = false)
{
    let art;
    let smoothing;

    art = from.foreground;
    if (shaken)
    {
        // Camera motion scales and shifts the viewport by fractional pixels.
        from.gradient ??= makeGradient(ctx, from.art.sky, h);
        ctx.fillStyle = from.gradient;
        ctx.fillRect(0, 0, w, h);
        if (to)
        {
            to.gradient ??= makeGradient(ctx, to.art.sky, h);
            ctx.globalAlpha = blend;
            ctx.fillStyle = to.gradient;
            ctx.fillRect(0, 0, w, h);
        }
    }
    else
    {
        smoothing = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(skyBitmap(ctx, from), 0, 0, w, h);
        if (to)
        {
            ctx.globalAlpha = blend;
            ctx.drawImage(skyBitmap(ctx, to), 0, 0, w, h);
        }
        ctx.imageSmoothingEnabled = smoothing;
    }
    if (to)
        art = blendForeground(from.art, to.art, blend);
    layers(ctx, from, w, h, camera_y, time, 1 - blend, still);
    if (to)
        layers(ctx, to, w, h, camera_y, time, blend, still);
    ctx.globalAlpha = 1;
    return (art);
}

export function createSky(ctx, p, cache, lang)
{
    let scenes;
    let seed;
    let height;
    let origin_y;
    let last_tick;
    let active_zone;
    let bitmap_width;
    let client_width;
    let ruler_scale;
    let motion;

    motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    scenes = new Map();
    last_tick = -1;

    function getScene(zone)
    {
        let scene;

        scene = scenes.get(zone);
        if (!scene)
        {
            scene = makeScene(p.rules.width, height, seed, zone, cache.get(zone, false));
            scenes.set(zone, scene);
        }
        scene.entry = zoneEntryCamera(zone, origin_y, p);
        return (scene);
    }

    function updateRun(game)
    {
        if (game.seed !== seed || game.tick < last_tick || game.state === 'ready')
            origin_y = -p.rules.groundScreenFraction * game.viewHeight;
        if (bitmap_width !== ctx.canvas.width || height !== game.viewHeight || client_width === 0)
        {
            bitmap_width = ctx.canvas.width;
            client_width = ctx.canvas.clientWidth;
            ruler_scale = 1;
            if (client_width > 0)
                ruler_scale = p.rules.width / client_width;
        }
        if (game.seed !== seed || game.viewHeight !== height)
            scenes.clear();
        seed = game.seed;
        height = game.viewHeight;
        last_tick = game.tick;
    }

    function drawSky(game, camera_y, time, shaken = false)
    {
        let w;
        let zone;
        let blend;
        let from;
        let to;
        let art;
        let key;
        let label_offset;
        let marks;

        updateRun(game);
        w = p.rules.width;
        ({ zone, blend } = zoneAtCamera(camera_y, origin_y, p));
        if (active_zone !== zone)
        {
            active_zone = zone;
            cache.select(zone);
            for (key of scenes.keys())
            {
                if (key !== zone && key !== zone + 1)
                    scenes.delete(key);
            }
        }
        from = getScene(zone);
        if (blend > 0)
            to = getScene(zone + 1);
        art = paintSky(ctx, from, to, blend, w, height, camera_y, time, motion.matches, shaken);
        if (p.walls)
        {
            label_offset = 0.35 * p.floorGap;
            // A raised label can enter the viewport before its floor line.
            marks = rulerMarks(camera_y, camera_y + height + label_offset + 15 * ruler_scale, p, origin_y, lang);
            drawWalls(ctx, w, height, camera_y, art, marks, ruler_scale, label_offset);
        }
        return (art);
    }

    return (drawSky);
}

export function createArenaSky(ctx, cache)
{
    let scene;
    let height;
    let seed;
    let motion;

    motion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function drawArena(game, time, shaken)
    {
        let width;

        width = game.params.rules.width;
        if (!scene || height !== game.viewHeight || seed !== game.seed || scene.zone !== game.zone)
        {
            height = game.viewHeight;
            seed = game.seed;
            scene = makeScene(width, height, seed, game.zone, cache.get(game.zone, false));
            scene.zone = game.zone;
            scene.entry = 0;
        }
        paintSky(ctx, scene, null, 0, width, height, -time * 19, time, motion.matches, shaken);
    }

    drawArena.clearBitmap = function clearBitmap()
    {
        if (scene)
            scene.bitmap = null;
    };
    return (drawArena);
}
