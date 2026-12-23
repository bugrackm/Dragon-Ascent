const TURN = 2 * Math.PI;
const MOTES = { valley: 23, sunset: 19, night: 14, nebula: 16 };

function wrap(value, span)
{
    return ((value % span + span) % span);
}

function drawBanks(ctx, bank, points, w, h, shift, scroll, near)
{
    let width;
    let height;
    let scale_x;
    let scale_y;
    let crop_width;
    let crop_height;
    let offset_x;
    let offset_y;
    let start;
    let count;
    let point;
    let x;
    let y;
    let i;

    width = w * 0.82;
    height = h * 0.12;
    start = 24;
    count = 3;
    if (near)
    {
        width = w;
        height = h * 0.18;
        start = 27;
        count = 2;
    }
    scale_x = width / bank.image.width;
    scale_y = height / bank.image.height;
    crop_width = bank.width * scale_x;
    crop_height = bank.height * scale_y;
    offset_x = bank.x * scale_x;
    offset_y = bank.y * scale_y;
    for (i = 0; i < count; i++)
    {
        point = points[start + i];
        x = wrap(point.x * w + shift * (0.85 + point.size * 0.3), w) - width / 2;
        y = (i + 0.12 + point.y * 0.4) / count;
        if (near)
            y += 0.16;
        y = wrap(y * h + scroll + height / 2, h + height) - height;
        x += offset_x;
        y += offset_y;
        if (y >= h || y + crop_height <= 0)
            continue;
        if (x < w && x + crop_width > 0)
            ctx.drawImage(bank.image, bank.x, bank.y, bank.width, bank.height, x, y, crop_width, crop_height);
        // Keep the original draw order at the wrap seam.
        if (x < 0)
            x += w;
        else if (x + crop_width > w)
            x -= w;
        else
            continue;
        if (x < w && x + crop_width > 0)
            ctx.drawImage(bank.image, bank.x, bank.y, bank.width, bank.height, x, y, crop_width, crop_height);
    }
}

export function drawMist(ctx, scene, w, h, climb, time, opacity, near)
{
    let wind;
    let strength;
    let id;

    id = scene.art.id;
    wind = 7;
    strength = 0.36;
    if (id === 'storm')
    {
        wind = -29;
        strength = 0.52;
    }
    else if (id === 'space' || id === 'nebula' || id === 'night' || id === 'aurora')
    {
        wind = 2.5;
        strength = 0.14;
    }
    ctx.globalAlpha = opacity * strength;
    if (near)
        drawBanks(ctx, scene.textures.near, scene.points, w, h, time * wind * 2.1, climb * 0.24, true);
    else
        drawBanks(ctx, scene.textures.far, scene.points, w, h, time * wind, climb * 0.075, false);
}

function edgeWeight(x, w)
{
    return (0.25 + 0.75 * Math.min(1, Math.abs(x / w - 0.5) * 2.8));
}

function drawLeaf(ctx, x, y, phase, size, art)
{
    let tilt;

    tilt = 0.55 + Math.sin(phase) * 0.9;
    ctx.fillStyle = art.near;
    ctx.beginPath();
    ctx.ellipse(x, y, size, size * (0.36 + 0.12 * Math.sin(phase * 2)), tilt, 0, TURN);
    ctx.fill();
    ctx.fillStyle = art.glow;
    ctx.beginPath();
    ctx.ellipse(x, y - 0.6, size * 0.9, size * 0.1, tilt, 0, TURN);
    ctx.fill();
}

// Reuse the scene's seeded point pool. Absolute time also handles replay and pause.
function drawMotes(ctx, scene, w, h, climb, time, opacity)
{
    let id;
    let point;
    let phase;
    let drift;
    let x;
    let y;
    let size;
    let i;

    id = scene.art.id;
    for (i = 0; i < MOTES[id]; i++)
    {
        point = scene.points[i + 6];
        phase = point.phase * TURN + time * (0.85 + point.size);
        drift = time * (6 + 9 * point.size);
        x = point.x * w + 14 * Math.sin(phase);
        y = point.y * h + climb * (0.12 + 0.2 * point.size);
        if (id === 'valley')
        {
            x += 1.6 * drift;
            y += drift + 6 * Math.cos(phase);
        }
        else if (id === 'sunset')
        {
            x += drift * 0.54;
            y -= drift;
        }
        else if (id === 'night')
            y += 18 * Math.cos(phase * 0.67);
        else
        {
            x = point.x * w + 3 * Math.sin(phase * 0.3);
            y += 3 * Math.cos(phase * 0.3);
        }
        x = wrap(x + 14, w + 28) - 14;
        y = wrap(y + 14, h + 28) - 14;
        size = 6 + point.size * 7;
        if (id === 'valley' && i % 4 === 0)
        {
            ctx.globalAlpha = opacity * edgeWeight(x, w) * 0.68;
            drawLeaf(ctx, x, y, phase, size * 0.68, scene.art);
        }
        else
        {
            ctx.globalAlpha = opacity * edgeWeight(x, w) * (0.6 + 0.39 * Math.sin(phase * 1.7));
            ctx.drawImage(scene.textures.mote, x - size, y - size, size * 2, size * 2);
            if (id === 'nebula')
            {
                ctx.fillStyle = scene.art.ink;
                ctx.fillRect(x - 0.6, y - 6, 1.2, 12);
                ctx.fillRect(x - 4, y - 0.6, 8, 1.2);
            }
        }
    }
}

function drawFlock(ctx, scene, w, h, time, opacity)
{
    let age;
    let lead;
    let point;
    let x;
    let y;
    let span;
    let flap;
    let i;

    age = (time + scene.points[34].phase * 30) % 30;
    if (age > 11)
        return;
    lead = age * (w + 120) / 11 - 12;
    ctx.strokeStyle = scene.art.ink;
    ctx.lineWidth = 1.7;
    for (i = 0; i < 5; i++)
    {
        point = scene.points[29 + i];
        x = lead - i * 16 + point.x * 8;
        y = h * (0.13 + scene.points[34].y * 0.16) + i * 7 - i % 2 * 31;
        y += 10 * Math.sin(age * 0.8 + point.phase);
        span = 5 + point.size * 4;
        flap = 4 * Math.sin(time * 5 + TURN * point.phase);
        ctx.globalAlpha = opacity * edgeWeight(x, w) * 0.54;
        ctx.beginPath();
        ctx.moveTo(x - span, y + flap);
        ctx.quadraticCurveTo(x - span * 0.4, y - 3, x, y + 2);
        ctx.quadraticCurveTo(x + span * 0.4, y - 3, x + span, y + flap);
        ctx.stroke();
    }
}

function drawMeteor(ctx, scene, w, h, time, opacity)
{
    let point;
    let age;

    point = scene.points[34];
    age = (time + point.phase * 16) % 16;
    if (age > 1.5)
        return;
    ctx.save();
    ctx.globalAlpha = opacity * 0.66 * Math.sin(age * Math.PI / 1.5);
    ctx.translate(w * (0.68 + 0.32 * point.x) - age * 245, h * (0.06 + 0.19 * point.y) + age * 116);
    ctx.rotate(-0.44);
    ctx.drawImage(scene.textures.meteor, -10, -10);
    ctx.restore();
}

export function drawParticles(ctx, scene, w, h, climb, time, opacity)
{
    let id;

    id = scene.art.id;
    if (scene.textures.mote)
        drawMotes(ctx, scene, w, h, climb, time, opacity);
    if (id === 'valley' || id === 'sunset')
        drawFlock(ctx, scene, w, h, time, opacity);
    else if (id === 'space')
        drawMeteor(ctx, scene, w, h, time, opacity);
}
