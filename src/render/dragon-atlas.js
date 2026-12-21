const POSE_MARGIN = 1.1;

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
