import { farGeometry, zoneAtCamera, zonePalette } from '../theme.js';
import { drawAmbient } from './ambient.js';
import { farTile, midTile } from './scenery.js';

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
        foreground: { platform: art.platform, ink: art.ink, wall: art.wall, detail: art.sky[1] },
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

function blendColor(a, b, t)
{
    let color;
    let first;
    let second;
    let i;

    color = '#';
    for (i = 1; i < 7; i += 2)
    {
        first = parseInt(a.slice(i, i + 2), 16);
        second = parseInt(b.slice(i, i + 2), 16);
        color += Math.round(first + (second - first) * t).toString(16).padStart(2, '0');
    }
    return (color);
}

function drawWalls(ctx, w, h, climb, art)
{
    let x;
    let y;

    ctx.fillStyle = art.wall;
    ctx.fillRect(0, 0, 7, h);
    ctx.fillRect(w - 7, 0, 7, h);
    ctx.fillStyle = art.ink;
    ctx.globalAlpha = 0.55;
    for (x of [0, w - 7])
    {
        ctx.fillRect(x + 3, 0, 1, h);
        for (y = climb % 52 - 52; y < h; y += 52)
            ctx.fillRect(x, y, 7, 2);
    }
    ctx.globalAlpha = 1;
}

export function drawBanner(ctx, frame, w, h)
{
    let age;

    age = frame.age;
    if (age >= 2 || !frame.name)
        return;
    ctx.save();
    ctx.globalAlpha = 0.88 * Math.min(age / 0.22, 1, (2 - age) / 0.65);
    ctx.textAlign = 'center';
    ctx.font = '600 36px system-ui, sans-serif';
    ctx.strokeStyle = frame.art.detail;
    ctx.lineWidth = 2;
    ctx.strokeText(frame.name, w / 2, h * 0.19);
    ctx.fillStyle = frame.art.ink;
    ctx.fillText(frame.name, w / 2, h * 0.19);
    ctx.restore();
}

function paintSky(ctx, from, to, blend, w, h, climb, time)
{
    let art;
    let key;
    let amount;

    art = from.foreground;
    ctx.fillStyle = from.sky;
    ctx.fillRect(0, 0, w, h);
    if (to)
    {
        ctx.globalAlpha = blend;
        ctx.fillStyle = to.sky;
        ctx.fillRect(0, 0, w, h);
        art = {};
        // Lead with the outline so a light/dark handoff never greys out every playfield cue together.
        for (key of Object.keys(from.foreground))
        {
            amount = blend;
            if (key === 'ink')
                amount = 1 - (1 - blend) ** 3;
            else if (key === 'platform' || key === 'detail')
                amount = blend ** 3;
            art[key] = blendColor(from.foreground[key], to.foreground[key], amount);
        }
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
    let seen;
    let seed;
    let height;
    let origin_y;
    let last_tick;
    let banner_zone;
    let banner_start;

    scenes = new Map();
    seen = new Set();
    last_tick = -1;
    banner_start = 0;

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
        {
            seen.clear();
            banner_zone = null;
            origin_y = -p.rules.groundScreenFraction * game.viewHeight;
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
        let name;
        let key;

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
            drawWalls(ctx, w, height, climb, art);
        if (game.state === 'running')
        {
            if (!seen.has(zone))
            {
                seen.add(zone);
                banner_zone = zone;
                banner_start = time;
            }
            if (banner_zone === zone)
                name = from.art.name;
        }
        return ({ art, name, age: time - banner_start });
    }

    return (drawSky);
}
