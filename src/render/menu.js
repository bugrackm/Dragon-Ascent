import { FLAP_FRAMES, FLAP_FRAME_TIME, flapFrameIndex } from '../dragon.js';
import { resolveMenuTheme } from '../theme.js';
import { drawAnchored } from './sprites.js';
import { createMenuEffects } from './menu-effects.js';

const TAU = 2 * Math.PI;

export function fitMenuView(view, width, height, dark, time)
{
    let phase;
    let crop;

    phase = time * TAU / 24;
    view.width = width;
    view.height = height;
    view.h = Math.max(height + 22, width * 1.5) * (1.0075 - 0.0075 * Math.cos(phase));
    view.w = view.h / 1.5;
    view.top = (height - view.h) / 2 + 10 * Math.sin(phase);
    crop = view.w - width;
    view.left = -crop * 0.5;
    // Keep the moon on the right and leave a sliver of the ember valley on the left.
    if (dark)
        view.left = -Math.min(crop * 0.72, view.w * 0.232);
}

export function drawMenuDragon(ctx, skin, atlas, width, height, time)
{
    let frame;
    let reference;
    let phase;
    let beat;
    let scale;
    let x;
    let y;

    frame = skin.frames[FLAP_FRAMES[flapFrameIndex(time) % FLAP_FRAMES.length]];
    reference = skin.frames[FLAP_FRAMES[0]];
    scale = width * 0.31 / skin.frames[FLAP_FRAMES[1]].w;
    phase = time * TAU / 6;
    beat = time / (FLAP_FRAME_TIME * FLAP_FRAMES.length);
    x = width * 0.208 + Math.min(12, width * 0.03) * Math.sin(phase);
    y = height * 0.27 + 8 * Math.sin(phase * 2) - 2.5 * Math.sin(beat * TAU);
    x += (reference.anchor_x - reference.w / 2) * scale;
    y += (reference.foot_y - reference.h / 2) * scale;
    drawAnchored(ctx, atlas, frame, x, y, frame.anchor_x, frame.foot_y, scale, false);
}

function loadPainting(theme)
{
    let image;

    image = new Image();
    image.src = 'assets/menu/' + theme + '.webp';
    return (image);
}

export function createMenuPainter(ctx, seed)
{
    let scheme;
    let reduced;
    let paintings;
    let effects;
    let view;
    let elapsed;
    let still;
    let last_image;
    let last_atlas;

    scheme = window.matchMedia('(prefers-color-scheme: dark)');
    reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    paintings = {};
    effects = {};
    view = {};
    elapsed = 0;

    return (function drawMenu(choice, skin, atlas, dt, width, height)
    {
        let theme;
        let image;
        let time;

        if (!choice)
        {
            still = false;
            last_atlas = null;
            return;
        }
        if (document.hidden)
            return;
        theme = resolveMenuTheme(choice, scheme.matches);
        paintings[theme] ??= loadPainting(theme);
        image = paintings[theme];
        if (!image.complete || !image.naturalWidth)
            image = null;
        if (still && reduced.matches && image === last_image && atlas === last_atlas
            && width === view.width && height === view.height)
            return;
        last_image = image;
        last_atlas = atlas;
        still = reduced.matches;
        if (!still)
            elapsed += Math.min(dt, 0.1);
        time = still ? 0 : elapsed;
        fitMenuView(view, width, height, theme === 'dark', time);
        ctx.save();
        ctx.setTransform(ctx.canvas.width / width, 0, 0, ctx.canvas.height / height, 0, 0);
        if (image)
        {
            ctx.drawImage(image, view.left, view.top, view.w, view.h);
            if (!still)
            {
                effects[theme] ??= createMenuEffects(ctx, theme, seed);
                effects[theme](view, time);
            }
        }
        else
        {
            ctx.fillStyle = '#192643';
            ctx.fillRect(0, 0, width, height);
        }
        if (atlas)
            drawMenuDragon(ctx, skin, atlas, width, height, time);
        ctx.restore();
    });
}
