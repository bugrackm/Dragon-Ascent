export function texture(width, height)
{
    let canvas;

    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return (canvas.getContext('2d'));
}

export function makeRay(core, edge)
{
    let ctx;
    let gradient;
    let i;

    ctx = texture(96, 256);
    gradient = ctx.createLinearGradient(-1, 0, 1, 0);
    gradient.addColorStop(0, edge + '00');
    gradient.addColorStop(0.5, core);
    gradient.addColorStop(1, edge + '00');
    ctx.fillStyle = gradient;
    for (i = 0; i < 256; i++)
    {
        ctx.setTransform(1 + i * 0.18, 0, 0, 1, 48, i);
        ctx.globalAlpha = (1 - i / 256) ** 2;
        ctx.fillRect(-1, 0, 2, 1);
    }
    return (ctx.canvas);
}

function makeMist(tint, points, offset)
{
    let ctx;
    let gradient;
    let point;
    let i;
    let arc;
    let rx;
    let ry;
    let x;
    let y;
    let left;
    let top;
    let right;
    let bottom;

    ctx = texture(320, 96);
    left = ctx.canvas.width;
    top = ctx.canvas.height;
    right = 0;
    bottom = 0;
    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, tint);
    gradient.addColorStop(0.46, tint + '88');
    gradient.addColorStop(1, tint + '00');
    ctx.fillStyle = gradient;
    for (i = 0; i < 24; i++)
    {
        point = points[i + offset];
        arc = Math.sin(i * Math.PI / 23);
        rx = 28 + point.size * 25;
        ry = 6 + point.y * arc * 28;
        x = 54 + i * 9;
        y = 57 - arc * point.x * 23;
        left = Math.min(left, x - rx);
        top = Math.min(top, y - ry);
        right = Math.max(right, x + rx);
        bottom = Math.max(bottom, y + ry);
        ctx.setTransform(rx, 0, 0, ry, x, y);
        ctx.globalAlpha = 0.22 + point.phase * 0.4;
        ctx.fillRect(-1, -1, 2, 2);
    }
    left = Math.max(0, Math.floor(left) - 2);
    top = Math.max(0, Math.floor(top) - 2);
    right = Math.min(ctx.canvas.width, Math.ceil(right) + 2);
    bottom = Math.min(ctx.canvas.height, Math.ceil(bottom) + 2);
    return ({ image: ctx.canvas, x: left, y: top, width: right - left, height: bottom - top });
}

function makeGlow(core, edge, size)
{
    let ctx;
    let gradient;

    ctx = texture(size, size);
    ctx.translate(size / 2, size / 2);
    ctx.scale(size / 2, size / 2);
    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, core);
    gradient.addColorStop(0.16, core + 'e8');
    gradient.addColorStop(0.32, edge + '80');
    gradient.addColorStop(0.62, edge + '2a');
    gradient.addColorStop(1, edge + '00');
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    return (ctx.canvas);
}

function makeMeteor(art)
{
    let ctx;
    let trail;

    ctx = texture(144, 20);
    trail = ctx.createLinearGradient(10, 0, 144, 0);
    trail.addColorStop(0, art.ink);
    trail.addColorStop(1, art.glow + '00');
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(10, 8);
    ctx.lineTo(144, 10);
    ctx.lineTo(10, 12);
    ctx.fill();
    ctx.drawImage(makeGlow(art.ink, art.glow, 20), 0, 0);
    return (ctx.canvas);
}

function makeCurtain(art)
{
    let ctx;
    let light;
    let x;
    let y;

    ctx = texture(384, 128);
    light = ctx.createLinearGradient(0, -84, 0, 0);
    light.addColorStop(0, art.near + '00');
    light.addColorStop(0.68, art.far + '52');
    light.addColorStop(0.91, art.glow);
    light.addColorStop(1, art.far + '00');
    ctx.fillStyle = light;
    for (x = 0; x < 384; x++)
    {
        y = 104 + 13 * Math.sin(x * 0.036) + 6 * Math.cos(x * 0.081);
        ctx.setTransform(1, 0, 0, 1, x, y);
        ctx.globalAlpha = Math.sin(Math.PI * x / 384) * (0.74 + 0.23 * Math.sin(x * 1.7));
        ctx.fillRect(0, -84, 1, 84);
    }
    return (ctx.canvas);
}

export function skyTextures(art, points)
{
    let textures;
    let tint;
    let id;

    id = art.id;
    tint = art.glow;
    if (id === 'storm' || id === 'night' || id === 'space' || id === 'aurora')
        tint = art.near;
    else if (id === 'nebula')
        tint = art.far;
    textures = { far: makeMist(tint, points, 0), near: makeMist(tint, points, 11) };
    if (id === 'night' || id === 'storm' || id === 'nebula')
        textures.halo = makeGlow(art.glow, tint, 128);
    if (id === 'valley' || id === 'sunset' || id === 'night' || id === 'nebula')
        textures.mote = makeGlow('#ffffff', art.glow, 24);
    if (id === 'space')
        textures.meteor = makeMeteor(art);
    if (id === 'aurora')
        textures.curtain = makeCurtain(art);
    return (textures);
}
