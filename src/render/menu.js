import { resolveMenuTheme } from '../theme.js';
import { createMenuDragon } from './menu-dragon.js';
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
    let dragon;
    let dragon_theme;
    let dragon_atlas;

    scheme = window.matchMedia('(prefers-color-scheme: dark)');
    reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    paintings = {};
    effects = {};
    view = {};
    elapsed = 0;

    return (function drawMenu(choice, dt, width, height, skin, atlas)
    {
        let theme;
        let image;
        let time;

        if (!choice)
        {
            still = false;
            return;
        }
        if (document.hidden)
            return;
        theme = resolveMenuTheme(choice, scheme.matches);
        paintings[theme] ??= loadPainting(theme);
        image = paintings[theme];
        if (!image.complete || !image.naturalWidth)
            image = null;
        if (still && reduced.matches && image === last_image
            && width === view.width && height === view.height)
            return;
        last_image = image;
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
                if (atlas && (theme !== dragon_theme || atlas !== dragon_atlas))
                {
                    dragon = createMenuDragon(ctx, theme, skin, atlas);
                    dragon_theme = theme;
                    dragon_atlas = atlas;
                }
                // Under the mist and light, so it belongs to the painting.
                dragon?.(view, time);
                effects[theme] ??= createMenuEffects(ctx, theme, seed);
                effects[theme](view, time);
            }
        }
        else
        {
            ctx.fillStyle = '#192643';
            ctx.fillRect(0, 0, width, height);
        }
        ctx.restore();
    });
}
