export function createScreenFade(ctx, motion)
{
    let shot;
    let elapsed;

    function clear()
    {
        if (!shot)
            return;
        shot.width = 0;
        shot = null;
    }

    function capture()
    {
        let copy;

        clear();
        if (motion.reduced || !motion.flight)
            return;
        shot = document.createElement('canvas');
        shot.width = ctx.canvas.width;
        shot.height = ctx.canvas.height;
        copy = shot.getContext('2d', { alpha: false });
        if (!copy)
        {
            clear();
            return;
        }
        copy.drawImage(ctx.canvas, 0, 0);
        elapsed = 0;
    }

    function draw(dt)
    {
        let progress;
        let zoom;
        let width;
        let height;

        if (!shot)
            return;
        elapsed += dt * 1000;
        progress = elapsed / motion.flight;
        if (progress >= 1 || motion.reduced)
        {
            clear();
            return;
        }
        ({ width, height } = ctx.canvas);
        zoom = 0.16 * (1 - (1 - progress) ** 2);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1 - progress;
        ctx.drawImage(shot, -width * zoom * 0.5, -height * zoom * 0.72,
            width * (1 + zoom), height * (1 + zoom));
        ctx.restore();
    }

    return ({ capture, draw, clear });
}
