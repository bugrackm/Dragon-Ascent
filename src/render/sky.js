import { rulerMarks } from '../ruler.js';
import { ATLAS, PLAYFIELD_EDGE, blendForeground, farGeometry, foregroundOf, mixColor, rulerColors, zoneAtCamera, zonePalette } from '../theme.js';
import { drawAmbient } from './ambient.js';
import { farTile, midTile } from './scenery.js';

const MAJOR_FONT = '600 11px ' + ATLAS.mono;
const ZONE_FONT = '700 13px ' + ATLAS.mono;

function ribbonGradient(ctx, h, color)
{
    let fill;

    fill = ctx.createLinearGradient(0, h * 0.23, 0, h * 0.43);
    fill.addColorStop(0, color + '15');
    fill.addColorStop(0.7, color + '76');
    fill.addColorStop(1, color + 'ae');
    return (fill);
}

function makeScene(ctx, w, h, seed, zone)
{
    let art;
    let points;
    let scene;
    let x;
    let y;
    let i;

    art = zonePalette(zone);
    points = farGeometry(seed, zone);
    scene = {
        foreground: foregroundOf(art),
        art, points, sky: ctx.createLinearGradient(0, 0, 0, h),
        far: farTile(w, h, art, points), mid: midTile(w, h, art, points),
    };
    for (i = 0; i < art.sky.length; i++)
        scene.sky.addColorStop(i / (art.sky.length - 1), art.sky[i]);
    if (art.name === 'Storm')
    {
        x = w * (0.18 + points[0].x * 0.64);
        y = h * 0.22;
        scene.lightning = ctx.createRadialGradient(x, y, 0, x, y, w * 0.42);
        scene.lightning.addColorStop(0, art.glow);
        scene.lightning.addColorStop(1, art.glow + '00');
    }
    if (art.name === 'Aurora')
    {
        scene.green = ribbonGradient(ctx, h, art.far);
        scene.violet = ribbonGradient(ctx, h, art.near);
    }
    return (scene);
}

function scrollTile(ctx, tile, w, h, distance)
{
    let y;
    let split;

    y = distance % h;
    if (y === 0)
    {
        ctx.drawImage(tile, 0, 0, w, h);
        return;
    }
    split = tile.height * (1 - y / h);
    ctx.drawImage(tile, 0, 0, tile.width, split, 0, y, w, h - y);
    ctx.drawImage(tile, 0, split, tile.width, tile.height - split, 0, 0, w, y);
}

function layers(ctx, scene, w, h, climb, time, opacity)
{
    let far_offset;

    far_offset = climb * 0.14;
    ctx.globalAlpha = opacity;
    scrollTile(ctx, scene.far, w, h, far_offset);
    if (scene.mid && scene.art.name !== 'Edge of Space')
        scrollTile(ctx, scene.mid, w, h, climb * 0.23);
    drawAmbient(ctx, scene, w, h, time, climb, far_offset, opacity);
    if (scene.art.name === 'Edge of Space')
    {
        ctx.globalAlpha = opacity;
        ctx.drawImage(scene.mid, 0, 0, w, h);
    }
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

function paintSky(ctx, from, to, blend, w, h, climb, time)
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
    layers(ctx, from, w, h, climb, time, 1 - blend);
    if (to)
        layers(ctx, to, w, h, climb, time, blend);
    ctx.globalAlpha = 1;
    return (art);
}

export function createSky(ctx, p)
{
    let scenes;
    let seed;
    let height;
    let origin_y;
    let last_tick;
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
            scene = makeScene(ctx, p.rules.width, height, seed, zone);
            scenes.set(zone, scene);
        }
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
        let climb;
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
        climb = Math.max(0, origin_y - camera_y);
        ({ zone, blend } = zoneAtCamera(camera_y, origin_y, p));
        for (key of scenes.keys())
        {
            if (Math.abs(key - zone) > 1)
                scenes.delete(key);
        }
        from = getScene(zone);
        if (blend > 0)
            to = getScene(zone + 1);
        art = paintSky(ctx, from, to, blend, w, height, climb, time);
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
