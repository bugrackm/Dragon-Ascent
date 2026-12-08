const TURN = 2 * Math.PI;

function disc(ctx, x, y, radius, color)
{
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TURN);
    ctx.fill();
}

function halo(ctx, x, y, radius, color)
{
    let light;

    light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, color.slice(0, 7) + '00');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function grove(ctx, x, y, point, color)
{
    let i;
    let tip;
    let height;

    ctx.fillStyle = color;
    ctx.beginPath();
    for (i = 0; i < 5; i++)
    {
        tip = x + (i - 2) * (2.4 + point.phase);
        height = 4 + 6 * Math.abs(Math.sin(i + point.x * TURN));
        ctx.moveTo(tip - height / 4, y + 1.5);
        ctx.lineTo(tip, y - height);
        ctx.lineTo(tip + height / 4, y + 1.5);
    }
    ctx.fill();
}

function ridge(ctx, w, h, points, start, level, depth, color, rounded, detail)
{
    let fill;
    let x;
    let y;
    let last_y;
    let next_y;
    let i;

    fill = ctx.createLinearGradient(0, h * (level + 0.04), 0, h * 0.99);
    fill.addColorStop(0, color);
    fill.addColorStop(1, color + '00');
    ctx.fillStyle = fill;
    ctx.beginPath();
    last_y = h * level;
    ctx.moveTo(-w / 5, last_y);
    for (i = 0; i <= 7; i++)
    {
        x = i * w / 5;
        y = (level - points[start + i].y * depth) * h;
        if (rounded)
            ctx.bezierCurveTo(x - w / 9, last_y, x - w / 9, y, x, y);
        else
            ctx.lineTo(x, y);
        last_y = y;
    }
    ctx.lineTo(w * 1.4, h);
    ctx.lineTo(-w / 5, h);
    ctx.closePath();
    ctx.fill();
    if (!detail)
        return;
    for (i = 0; i < 6; i++)
    {
        x = i * w / 5;
        y = (level - points[start + i].y * depth) * h;
        if (rounded)
            grove(ctx, x, y, points[start + i], color);
        else
        {
            next_y = (level - points[start + i + 1].y * depth) * h;
            ctx.fillStyle = detail + '44';
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + w / 5, next_y);
            ctx.lineTo(x + w / 9, (next_y + y) / 2 + h * 0.04);
            ctx.fill();
        }
    }
}

function landscape(ctx, w, h, art, points)
{
    let valley;
    let x;
    let y;

    valley = art.name === 'Valley';
    x = w * (0.18 + 0.64 * points[0].x);
    y = h * (0.55 + 0.08 * points[0].y);
    if (!valley)
    {
        halo(ctx, x, y, w * 0.18, art.glow + '7a');
        disc(ctx, x, y, w * 0.068, art.glow);
    }
    ridge(ctx, w, h, points, 1, 0.72, 0.18, art.far, valley);
    ridge(ctx, w, h, points, 9, 0.79, 0.13, art.near, valley, art.far);
    ridge(ctx, w, h, points, 18, 0.89, 0.06, art.far, valley);
}

function cloud(ctx, x, y, scale, light, shade, point)
{
    let fill;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale * (0.7 + 0.5 * point.size));
    fill = ctx.createLinearGradient(0, -33, 0, 18);
    fill.addColorStop(0, light);
    fill.addColorStop(0.75, shade);
    fill.addColorStop(1, shade + '20');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(-82, 10);
    ctx.bezierCurveTo(-85, -4, -66, -14, -53, -9);
    ctx.bezierCurveTo(-51, -28, -31, -33, -20, -24);
    ctx.bezierCurveTo(-5, -60 + 25 * point.y, 26, -31 - 18 * point.x, 31, -20);
    ctx.bezierCurveTo(43, -32, 61, -17, 60, -10);
    ctx.bezierCurveTo(80, -13, 92, 1, 92, 10);
    ctx.bezierCurveTo(64, 20, -51, 21, -82, 10);
    ctx.fill();
    ctx.restore();
}

function banks(ctx, w, h, art, points, mid)
{
    let start;
    let light;
    let shade;
    let scale;
    let point;
    let i;

    start = 0;
    light = art.glow;
    shade = art.far;
    scale = 0.7;
    if (mid)
    {
        start = 7;
        shade = art.near;
        scale = 1.15;
    }
    if (art.name === 'Storm')
        light = art.sky[2];
    for (i = 0; i < 5; i++)
    {
        point = points[start + i];
        cloud(ctx, point.x * w, (0.10 + 0.18 * i + point.y * 0.04) * h,
            scale * (0.85 + point.phase * 0.7), light, shade, point);
    }
}

export function starY(point, height)
{
    return ((0.01 + point.y * 0.98) * height);
}

function starField(ctx, w, h, art, points, count)
{
    let point;
    let radius;
    let i;

    for (i = 0; i < count; i++)
    {
        point = points[i];
        radius = 0.65 + point.size * 1.05;
        disc(ctx, point.x * w, starY(point, h), radius, art.ink + 'b8');
    }
}

function nebula(ctx, w, h, art, points)
{
    let i;
    let x;
    let y;
    let color;

    ctx.save();
    ctx.scale(1, 0.64);
    for (i = 0; i < 18; i++)
    {
        x = w * (i / 16 + 0.2 * points[i].x - 0.11);
        y = h * (0.67 - 0.31 * Math.sin(i / 5) + 0.08 * points[i].y);
        color = art.far;
        if (i % 3 === 0)
            color = art.near;
        halo(ctx, x, y / 0.64, w * (0.18 + 0.17 * points[i].size), color + '50');
    }
    ctx.restore();
}

function moon(ctx, w, h, art, points)
{
    let x;
    let y;
    let r;
    let i;
    let angle;

    x = w * (0.22 + points[0].x * 0.56);
    y = h * (0.19 + points[0].y * 0.21);
    r = w * 0.048;
    halo(ctx, x, y, r * 2.2, art.glow + '41');
    disc(ctx, x, y, r, art.glow);
    for (i = 1; i <= 6; i++)
    {
        angle = TURN * points[i].phase;
        disc(ctx, x + r * 0.72 * Math.cos(angle) * points[i].x,
            y + r * 0.72 * Math.sin(angle) * points[i].x, r * (0.08 + 0.1 * points[i].y), art.far + '43');
    }
}

function planet(ctx, w, h, art, points)
{
    let x;
    let y;
    let radius;
    let fill;

    x = w * (0.78 + points[0].x * 0.2);
    radius = w * 1.24;
    y = h * 0.67 + radius;
    fill = ctx.createRadialGradient(x, y, radius * 0.77, x, y, radius * 1.022);
    fill.addColorStop(0, art.sky[1]);
    fill.addColorStop(0.7, art.far);
    fill.addColorStop(0.91, art.near);
    fill.addColorStop(0.93, art.glow);
    fill.addColorStop(0.96, art.near + '74');
    fill.addColorStop(1, art.near + '00');
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
}

function makeTile(width, height)
{
    let tile;

    // Distant silhouettes can use half resolution while the playfield stays sharp.
    tile = document.createElement('canvas');
    tile.width = Math.ceil(width * 0.5);
    tile.height = Math.ceil(height * 0.5);
    tile.getContext('2d').scale(tile.width / width, tile.height / height);
    return (tile);
}

export function farTile(w, h, art, points)
{
    let tile;
    let ctx;

    tile = makeTile(w, h);
    ctx = tile.getContext('2d');
    if (art.name === 'Valley' || art.name === 'Sunset')
        landscape(ctx, w, h, art, points);
    else if (art.name === 'Clouds' || art.name === 'Storm')
        banks(ctx, w, h, art, points, false);
    else
    {
        if (art.name === 'Nebula')
            nebula(ctx, w, h, art, points);
        if (art.name === 'Night')
        {
            starField(ctx, w, h, art, points, 10);
            moon(ctx, w, h, art, points);
        }
        else if (art.name === 'Edge of Space')
            starField(ctx, w, h, art, points, points.length);
        else
            starField(ctx, w, h, art, points, 23);
    }
    return (tile);
}

export function midTile(w, h, art, points)
{
    let tile;
    let ctx;

    if (art.name !== 'Clouds' && art.name !== 'Storm' && art.name !== 'Edge of Space')
        return (null);
    tile = makeTile(w, h);
    ctx = tile.getContext('2d');
    if (art.name === 'Edge of Space')
        planet(ctx, w, h, art, points);
    else
        banks(ctx, w, h, art, points, true);
    return (tile);
}
