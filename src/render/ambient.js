const TURN = 2 * Math.PI;

function starY(point, height)
{
    return ((0.01 + point.y * 0.98) * height);
}

export function makeStars(w, h, art, points)
{
    let tile;
    let ctx;
    let count;
    let point;
    let i;

    count = 23;
    if (art.name === 'Night')
        count = 10;
    else if (art.name === 'Edge of Space')
        count = points.length;
    else if (art.name !== 'Aurora' && art.name !== 'Nebula')
        return (null);
    tile = document.createElement('canvas');
    tile.width = Math.ceil(w / 2);
    tile.height = Math.ceil(h / 2);
    ctx = tile.getContext('2d');
    ctx.scale(tile.width / w, tile.height / h);
    ctx.fillStyle = art.ink + 'b8';
    for (i = 0; i < count; i++)
    {
        point = points[i];
        ctx.beginPath();
        ctx.arc(point.x * w, starY(point, h), 0.65 + point.size * 1.05, 0, TURN);
        ctx.fill();
    }
    return (tile);
}

export function makeSun(w, art)
{
    let tile;
    let ctx;
    let glow;
    let radius;

    if (art.name !== 'Sunset')
        return (null);
    tile = document.createElement('canvas');
    radius = Math.ceil(w * 0.18);
    tile.width = radius * 2;
    tile.height = radius * 2;
    ctx = tile.getContext('2d');
    glow = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
    glow.addColorStop(0, art.glow + '7a');
    glow.addColorStop(1, art.glow + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, tile.width, tile.height);
    ctx.beginPath();
    ctx.arc(radius, radius, w * 0.068, 0, TURN);
    ctx.fillStyle = art.glow;
    ctx.fill();
    return (tile);
}

function rain(ctx, w, h, points, time, climb)
{
    let i;
    let x;
    let y;

    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (i = 0; i < 26; i++)
    {
        x = w - (points[i].x * w + time * 46) % (w + 8);
        y = (points[i].y * h + time * (210 + points[i].size * 90) + climb * 0.22) % (h + 24) - 12;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 3, y + 8 + points[i].size * 7);
    }
    ctx.stroke();
}

function twinkles(ctx, w, h, points, time, far_offset, opacity)
{
    let i;
    let x;
    let y;
    let pulse;

    for (i = 0; i < 5; i++)
    {
        x = points[i].x * w;
        y = (starY(points[i], h) + far_offset) % h;
        pulse = 0.5 + 0.5 * Math.sin(time * 1.3 + TURN * points[i].phase);
        ctx.globalAlpha = opacity * pulse * 0.72;
        ctx.fillRect(x - 2.5, y - 0.5, 5, 1);
        ctx.fillRect(x - 0.5, y - 2.5, 1, 5);
    }
}

export function drawDistantSky(ctx, scene, w, h, climb, time, opacity)
{
    let offset;
    let y;
    let x;

    ctx.globalAlpha = opacity;
    if (scene.sun)
    {
        x = w * (0.18 + 0.64 * scene.points[0].x) - scene.sun.width / 2;
        y = h * (0.55 + 0.08 * scene.points[0].y) + climb * 0.14 - scene.sun.height / 2;
        if (y < h && y + scene.sun.height > 0)
            ctx.drawImage(scene.sun, x, y);
    }
    if (scene.stars)
    {
        offset = climb * 0.14 % h;
        ctx.drawImage(scene.stars, 0, offset, w, h);
        if (offset > 0)
            ctx.drawImage(scene.stars, 0, offset - h, w, h);
        ctx.fillStyle = scene.art.glow;
        twinkles(ctx, w, h, scene.points, time, offset, opacity);
    }
}

export function drawRain(ctx, scene, w, h, time, climb, opacity)
{
    if (scene.art.name === 'Storm')
    {
        ctx.globalAlpha = opacity;
        ctx.strokeStyle = scene.rain;
        rain(ctx, w, h, scene.points, time, climb);
    }
}
