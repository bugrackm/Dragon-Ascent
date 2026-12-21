const POSE_MARGIN = 1.1;
const SHARPEN = 0.55;
const EDGE_INK = [20, 28, 18];
const EDGE_STRENGTH = 0.6;
const SOLID = 200;
const CLEAR = 64;

export function atlasScale(p, skin, canvas_width, player_width = p.rules.playerWidth)
{
    return (Math.min(1, (player_width / skin.foot_span) * skin.draw_scale * (canvas_width / p.rules.width)));
}

export function atlasScaleSteps(scale)
{
    let steps;

    steps = [];
    if (scale <= 0)
        return (steps);
    while (scale < 0.5)
    {
        steps.push(0.5);
        scale *= 2;
    }
    if (scale < 1)
        steps.push(scale);
    return (steps);
}

export function scaledFrameRect(frame, scale)
{
    let x;
    let y;
    let right;
    let bottom;

    x = Math.round(frame.x * scale);
    y = Math.round(frame.y * scale);
    right = Math.round((frame.x + frame.w) * scale);
    bottom = Math.round((frame.y + frame.h) * scale);
    return ({ x, y, w: Math.max(1, right - x), h: Math.max(1, bottom - y) });
}

function isEdge(data, width, height, x, y)
{
    let offsets;
    let index;
    let nx;
    let ny;

    offsets = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (index = 0; index < offsets.length; index++)
    {
        nx = x + offsets[index][0];
        ny = y + offsets[index][1];
        if (nx < 0 || ny < 0 || nx >= width || ny >= height)
            return (true);
        if (data[(ny * width + nx) * 4 + 3] < CLEAR)
            return (true);
    }
    return (false);
}

function sharpenPixel(source, data, width, height, x, y)
{
    let channel;
    let sum;
    let count;
    let dx;
    let dy;
    let nx;
    let ny;
    let at;

    at = (y * width + x) * 4;
    for (channel = 0; channel < 3; channel++)
    {
        sum = 0;
        count = 0;
        for (dy = -1; dy <= 1; dy++)
        {
            for (dx = -1; dx <= 1; dx++)
            {
                nx = x + dx;
                ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= width || ny >= height || source[(ny * width + nx) * 4 + 3] < CLEAR)
                    continue;
                sum += source[(ny * width + nx) * 4 + channel];
                count++;
            }
        }
        data[at + channel] = source[at + channel] + SHARPEN * (source[at + channel] - sum / count);
    }
}

// The atlas outline is 2 source px; at a third of that size it melts into a grey fringe.
// Re-ink the silhouette edge at one device pixel and restore some lost texture contrast.
export function crispPixels(data, width, height)
{
    let source;
    let x;
    let y;
    let at;
    let channel;

    source = data.slice();
    for (y = 0; y < height; y++)
    {
        for (x = 0; x < width; x++)
        {
            at = (y * width + x) * 4;
            if (source[at + 3] < SOLID)
                continue;
            sharpenPixel(source, data, width, height, x, y);
            if (!isEdge(source, width, height, x, y))
                continue;
            for (channel = 0; channel < 3; channel++)
                data[at + channel] += (EDGE_INK[channel] - data[at + channel]) * EDGE_STRENGTH;
        }
    }
    return (data);
}

function prescaleAtlas(atlas, scale)
{
    let image;
    let output;
    let ctx;
    let step;
    let width;
    let height;
    let steps;
    let index;
    let pixels;

    image = atlas;
    steps = atlasScaleSteps(scale);
    for (index = 0; index < steps.length; index++)
    {
        step = steps[index];
        width = image.width * step;
        height = image.height * step;
        output = document.createElement('canvas');
        output.width = Math.ceil(width);
        output.height = Math.ceil(height);
        ctx = output.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        if (index === steps.length - 1)
            ctx.imageSmoothingQuality = 'high';
        // Keep the exact ratio on odd dimensions so all frame coordinates share one scale.
        ctx.drawImage(image, 0, 0, width, height);
        if (image !== atlas)
            image.width = 0;
        image = output;
    }
    if (image !== atlas)
    {
        pixels = ctx.getImageData(0, 0, image.width, image.height);
        crispPixels(pixels.data, image.width, image.height);
        ctx.putImageData(pixels, 0, 0);
    }
    return (image);
}

export function createDragonAtlasCache()
{
    let source;
    let source_frames;
    let target;
    let result;

    return (function getAtlas(atlas, frames, scale)
    {
        let next;
        let next_result;
        let rects;
        let name;

        next = Math.min(1, scale * POSE_MARGIN);
        if (source === atlas && source_frames === frames && target === next)
            return (result);
        next_result = { image: atlas, frames };
        if (next < 1)
        {
            rects = Object.create(null);
            // Round both edges across the transparent gutters between atlas cells.
            for (name of Object.keys(frames))
                rects[name] = scaledFrameRect(frames[name], next);
            next_result = { image: prescaleAtlas(atlas, next), frames: rects };
        }
        if (result && result.image !== source)
            result.image.width = 0;
        source = atlas;
        source_frames = frames;
        target = next;
        result = next_result;
        return (result);
    });
}
