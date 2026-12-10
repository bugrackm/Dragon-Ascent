import { DEFAULT_DRAGON_SKIN, DRAGON_SKINS } from '../dragon-skins.js';
import { dragonPose, dragonSpritePlacement } from '../dragon.js';
import { clamp, wingThreshold } from '../params.js';
import { PLAYFIELD_EDGE } from '../theme.js';
import { drawBlock } from './objects.js';

const atlases = new Map();
const MIN_TRAIL_ALPHA = 0.10;
const MAX_TRAIL_ALPHA = 0.22;

function loadAtlas(path)
{
    let atlas;

    atlas = atlases.get(path);
    if (!atlas)
    {
        atlas = new Image();
        atlas.src = path;
        atlases.set(path, atlas);
    }
    return (atlas);
}

function drawSprite(ctx, atlas, frame, placement, pose, x, feet, facing)
{
    ctx.save();
    ctx.translate(x, feet);
    ctx.scale(facing, 1);
    ctx.rotate(pose.tilt);
    ctx.scale(pose.scale_x, pose.scale_y);
    ctx.drawImage(atlas, frame.x, frame.y, frame.w, frame.h,
        placement.x, placement.y, placement.w, placement.h);
    ctx.restore();
}

export function createDragonPainter(p)
{
    let skin;
    let atlas;
    let placements;
    let names;
    let name;
    let index;
    let width;
    let height;
    let world_width;
    let threshold;

    skin = DRAGON_SKINS[p.skin] ?? DRAGON_SKINS[DEFAULT_DRAGON_SKIN];
    atlas = loadAtlas(skin.atlas);
    width = p.rules.playerWidth;
    height = p.rules.playerHeight;
    world_width = p.rules.width;
    threshold = wingThreshold(p);
    placements = Object.create(null);
    names = Object.keys(skin.frames);
    for (index = 0; index < names.length; index++)
    {
        name = names[index];
        placements[name] = dragonSpritePlacement(skin.frames[name], skin, width);
    }

    function drawWrappedSprite(ctx, frame, pose, x, feet, facing)
    {
        let placement;
        let reach;

        placement = placements[pose.frame];
        drawSprite(ctx, atlas, frame, placement, pose, x, feet, facing);
        if (p.walls)
            return;
        reach = Math.hypot(Math.max(-placement.x, placement.x + placement.w) * pose.scale_x,
            Math.max(-placement.y, placement.y + placement.h) * pose.scale_y);
        if (x < reach)
            drawSprite(ctx, atlas, frame, placement, pose, x + world_width, feet, facing);
        if (x + reach > world_width)
            drawSprite(ctx, atlas, frame, placement, pose, x - world_width, feet, facing);
    }

    function drawTrail(ctx, game, frame, pose, camera_y, speed)
    {
        let first;
        let index;
        let point;
        let strength;
        let recency;

        first = Math.max(0, game.trail.length - p.rules.trailSamples);
        strength = clamp(speed / p.maxSpeed, 0, 1);
        for (index = first; index < game.trail.length; index++)
        {
            point = game.trail[index];
            recency = (index - first + 1) / (game.trail.length - first);
            ctx.globalAlpha = MIN_TRAIL_ALPHA + (MAX_TRAIL_ALPHA - MIN_TRAIL_ALPHA) * strength * recency;
            drawWrappedSprite(ctx, frame, pose, point.x, point.y - camera_y, point.facing);
        }
    }

    function drawFallback(ctx, x, feet, fast, ink)
    {
        let left;
        let top;

        left = x - width / 2;
        top = feet - height;
        ctx.fillStyle = '#a9bccc';
        if (fast)
            ctx.fillStyle = '#d9faff';
        drawBlock(ctx, left, top, width, height, ink);
        if (!p.walls && left < 0)
            drawBlock(ctx, left + world_width, top, width, height, ink);
        else if (!p.walls && left + width > world_width)
            drawBlock(ctx, left - world_width, top, width, height, ink);
    }

    return (function drawDragon(ctx, game, x, feet, camera_y, time, ink)
    {
        let pose;
        let frame;
        let speed;

        pose = dragonPose(game, p, time);
        speed = Math.abs(game.player.vx);
        ctx.save();
        if (atlas.complete && atlas.naturalWidth > 0)
        {
            frame = skin.frames[pose.frame];
            ctx.imageSmoothingQuality = 'high';
            if (speed >= threshold && !pose.frame.startsWith('flap_'))
                drawTrail(ctx, game, frame, pose, camera_y, speed);
            ctx.globalAlpha = pose.alpha;
            drawWrappedSprite(ctx, frame, pose, x, feet, pose.facing);
        }
        else
        {
            ctx.globalAlpha = pose.alpha;
            drawFallback(ctx, x, feet, speed >= threshold, ink);
        }
        if (p.debug)
        {
            ctx.globalAlpha = 1;
            ctx.strokeStyle = PLAYFIELD_EDGE.light;
            ctx.lineWidth = 1;
            ctx.strokeRect(x - width / 2, feet - height, width, height);
        }
        ctx.restore();
    });
}
