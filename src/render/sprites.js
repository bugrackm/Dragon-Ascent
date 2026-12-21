export async function loadAtlas(path)
{
    let image;

    image = new Image();
    image.src = path;
    await image.decode();
    return (image);
}

export function drawFrame(ctx, atlas, frame, x, y, w, h)
{
    ctx.drawImage(atlas, frame.x, frame.y, frame.w, frame.h, x, y, w, h);
}

export function drawAnchored(ctx, atlas, frame, x, y, anchor_x, anchor_y, scale, flip, source_frame = frame)
{
    ctx.save();
    ctx.translate(x, y);
    if (flip)
        ctx.scale(-1, 1);
    drawFrame(ctx, atlas, source_frame, -anchor_x * scale, -anchor_y * scale, frame.w * scale, frame.h * scale);
    ctx.restore();
}
