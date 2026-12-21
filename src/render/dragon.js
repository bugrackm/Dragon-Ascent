import { dragonPose, dragonSpritePlacement } from '../dragon.js';
import { clamp, wingThreshold } from '../params.js';
import { PLAYFIELD_EDGE } from '../theme.js';
import { atlasScale } from './dragon-atlas.js';
import { createDustPainter } from './dust.js';

const MIN_TRAIL_ALPHA = 0.10;
const MAX_TRAIL_ALPHA = 0.22;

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

export function createDragonPainter(p, skin, atlas, draw_chain_trail, get_atlas)
{
    let placements;
    let names;
    let name;
    let index;
    let width;
    let height;
    let world_width;
    let threshold;
    let draw_dust;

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

    function drawWrappedSprite(ctx, image, frame, pose, x, feet, facing)
    {
        let placement;
        let reach;

        placement = placements[pose.frame];
        drawSprite(ctx, image, frame, placement, pose, x, feet, facing);
        if (p.walls)
            return;
        reach = Math.hypot(Math.max(-placement.x, placement.x + placement.w) * pose.scale_x,
            Math.max(-placement.y, placement.y + placement.h) * pose.scale_y);
        if (x < reach)
            drawSprite(ctx, image, frame, placement, pose, x + world_width, feet, facing);
        if (x + reach > world_width)
            drawSprite(ctx, image, frame, placement, pose, x - world_width, feet, facing);
    }

    function drawTrail(ctx, game, image, frame, pose, camera_y, speed)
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
            drawWrappedSprite(ctx, image, frame, pose, point.x, point.y - camera_y, point.facing);
        }
    }

    return (function drawDragon(ctx, game, x, feet, camera_y, time)
    {
        let pose;
        let frame;
        let speed;
        let sprite;

        pose = dragonPose(game, p, time);
        speed = Math.abs(game.player.vx);
        ctx.save();
        sprite = get_atlas(atlas, skin.frames, atlasScale(p, skin, ctx.canvas.width));
        frame = sprite.frames[pose.frame];
        if (game.grounded)
        {
            // Bob around the feet so contact frames stay planted.
            pose.scale_y += pose.bob / placements[pose.frame].y;
        }
        draw_dust ??= createDustPainter(ctx, p.zoneOffset);
        draw_dust(game, pose, time, x, feet + camera_y, camera_y);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        draw_chain_trail(game, x, feet, camera_y, time, pose, placements[pose.frame]);
        if (!game.grounded && speed >= threshold && !pose.frame.startsWith('flap_'))
            drawTrail(ctx, game, sprite.image, frame, pose, camera_y, speed);
        ctx.globalAlpha = pose.alpha;
        drawWrappedSprite(ctx, sprite.image, frame, pose, x, feet, pose.facing);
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
