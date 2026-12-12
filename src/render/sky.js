import { rulerMarks } from '../ruler.js';
import { ATLAS, PLAYFIELD_EDGE, blendForeground, farGeometry, foregroundOf, mixColor, rulerColors, zoneAtCamera, zoneEntryCamera, zonePalette } from '../theme.js';
import { drawDistantSky, drawRain, makeStars, makeSun } from './ambient.js';
import { backdropKey, backdropLayout, drawBackdrop } from './backdrop-layout.js';

const MAJOR_FONT = '600 11px ' + ATLAS.mono;
const ZONE_FONT = '700 13px ' + ATLAS.mono;

function makeScene(ctx, w, h, seed, zone, backdrop)
{
    let art;
    let points;
    let scene;
    let i;

    art = zonePalette(zone);
    points = farGeometry(seed, zone);
    scene = {
        foreground: foregroundOf(art),
        art, points, backdrop, sky: ctx.createLinearGradient(0, 0, 0, h),
        items: backdropLayout(backdropKey(art), points),
        stars: makeStars(w, h, art, points), sun: makeSun(w, art), rain: art.ink + '59',
    };
    for (i = 0; i < art.sky.length; i++)
        scene.sky.addColorStop(i / (art.sky.length - 1), art.sky[i]);
    return (scene);
}

function layers(ctx, scene, w, h, camera_y, time, opacity)
{
    let climb;

    climb = Math.max(0, scene.entry - camera_y);
    drawDistantSky(ctx, scene, w, h, climb, time, opacity);
    drawBackdrop(ctx, scene, w, h, climb, time, opacity);
    drawRain(ctx, scene, w, h, time, climb, opacity);
}

function drawWalls(ctx, w, h, camera_y, art, marks, scale, colors, label_offset)
{
    let mark;
    let length;
    let y;

    ctx.fillStyle = art.wall;
    ctx.fillRect(0, 0, 7, h);
    ctx.fillRect(w - 7, 0, 7, h);
    ctx.fillStyle = ATLAS.rule;
    ctx.fillRect(3, 0, 1, h);
    ctx.fillRect(w - 4, 0, 1, h);
    ctx.save();
    ctx.scale(scale, scale);
    ctx.textAlign = 'left';
    ctx.strokeStyle = colors.halo;
    ctx.lineWidth = 3;
    for (mark of marks)
    {
        length = 5;
        if (mark.kind !== 'tick')
            length = 12;
        y = (mark.y - camera_y) / scale;
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = PLAYFIELD_EDGE.light;
        ctx.fillRect(0, y, length, 1);
        ctx.fillRect(w / scale - length, y, length, 1);
        if (mark.label)
        {
            ctx.font = MAJOR_FONT;
            if (mark.kind === 'zone')
                ctx.font = ZONE_FONT;
            ctx.globalAlpha = 1;
            ctx.fillStyle = colors.text;
            y -= label_offset / scale;
            ctx.strokeText(mark.label, length + 2, y);
            ctx.fillText(mark.label, length + 2, y);
        }
    }
    ctx.restore();
}

function paintSky(ctx, from, to, blend, w, h, camera_y, time)
{
    let art;

    art = from.foreground;
    ctx.fillStyle = from.sky;
    ctx.fillRect(0, 0, w, h);
    if (to)
    {
        ctx.globalAlpha = blend;
        ctx.fillStyle = to.sky;
        ctx.fillRect(0, 0, w, h);
        art = blendForeground(from.art, to.art, blend);
    }
    layers(ctx, from, w, h, camera_y, time, 1 - blend);
    if (to)
        layers(ctx, to, w, h, camera_y, time, blend);
    ctx.globalAlpha = 1;
    return (art);
}

export function createSky(ctx, p, cache)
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

    scenes = new Map();
    last_tick = -1;

    function getScene(zone)
    {
        let scene;

        scene = scenes.get(zone);
        if (!scene)
        {
            scene = makeScene(ctx, p.rules.width, height, seed, zone, cache.get(zone, false));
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

    function drawSky(game, camera_y, time)
    {
        let w;
        let zone;
        let blend;
        let from;
        let to;
        let art;
        let key;
        let middle_stop;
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
        art = paintSky(ctx, from, to, blend, w, height, camera_y, time);
        if (p.walls)
        {
            middle_stop = from.art.sky[1];
            if (to)
                middle_stop = mixColor(middle_stop, to.art.sky[1], blend);
            label_offset = 0.35 * p.floorGap;
            // A raised label can enter the viewport before its floor line.
            marks = rulerMarks(camera_y, camera_y + height + label_offset + 15 * ruler_scale, p, origin_y);
            drawWalls(ctx, w, height, camera_y, art, marks, ruler_scale, rulerColors(middle_stop), label_offset);
        }
        return (art);
    }

    return (drawSky);
}
