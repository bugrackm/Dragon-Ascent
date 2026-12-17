import { FLYER_DENSITY, SLABS, WORLD_FRAMES } from './world-frames.js';
import { enemyPosition } from './world/enemies.js';
import { CRUMBLE_DELAY, CRUMBLE_FALL, SPRING_ANIMATION, platformState, platformX } from './world/platforms.js';

const VALLEY_MATERIALS = {
    solid: SLABS.slate, spring: SLABS.slate, moving: SLABS.slate_brass,
    crumbling: SLABS.sandstone, vanishing: SLABS.crystal, milestone: SLABS.slate_tall,
};
const MATERIALS = {
    valley: VALLEY_MATERIALS, clouds: regionMaterials('clouds'), sunset: regionMaterials('sunset'),
    storm: regionMaterials('storm'), night: regionMaterials('night'), aurora: regionMaterials('aurora'),
    space: regionMaterials('space'), nebula: regionMaterials('nebula'),
};
const COIN_SPIN = ['coin_front', 'coin_turn', 'coin_edge', 'coin_turn'];
const BOBBER_BODY_PIXELS = 112;
export const COIN_HEIGHT = 20;

function regionMaterials(zone_id)
{
    if (!SLABS[zone_id])
        return (VALLEY_MATERIALS);
    return ({
        solid: SLABS[zone_id], spring: SLABS[zone_id], moving: SLABS[zone_id + '_brass'],
        crumbling: SLABS[zone_id + '_cracked'], vanishing: SLABS.crystal, milestone: SLABS[zone_id + '_tall'],
    });
}

export function platformPose(platform, time, zone_id = 'valley')
{
    let state;
    let x;
    let pose;
    let age;
    let progress;
    let materials;

    state = platformState(platform, time);
    if (state === 'gone' && platform.type !== 'vanishing')
        return (null);
    x = platformX(platform, time);
    materials = MATERIALS[zone_id];
    pose = {
        slab: materials[platform.type], height: 20, x, landing_x: x,
        dip: 0, tilt: 0, alpha: 1, spring: null, state,
    };
    age = time - platform.landedAt;
    if (platform.milestone)
    {
        pose.slab = materials.milestone;
        pose.height = 36;
    }
    if (state === 'shaking')
        pose.x += Math.sin(age * 130) * 2.5;
    else if (state === 'falling')
    {
        age -= platform.crumbleDelay ?? CRUMBLE_DELAY;
        pose.dip = 420 * age ** 2;
        progress = Math.max(0, Math.min(1, age / CRUMBLE_FALL));
        pose.tilt = progress * 0.12;
        pose.alpha = 1 - progress;
    }
    else if (state === 'gone')
        pose.alpha = 0.16;
    else if (state === 'warning' && Math.floor(time * 12) % 2)
        pose.alpha = 0.35;
    if (platform.type === 'spring')
    {
        pose.spring = WORLD_FRAMES.spring_up;
        if (age >= 0 && age < SPRING_ANIMATION)
        {
            pose.spring = WORLD_FRAMES.spring_down;
            pose.dip = 4 * Math.sin(Math.PI * age / SPRING_ANIMATION);
        }
    }
    pose.top = (pose.slab.block.y - pose.slab.top) * pose.height / pose.slab.block.h;
    return (pose);
}

export function slabSlices(slab, x, width, height)
{
    let scale;
    let left;
    let right;
    let run;
    let count;
    let slices;
    let start;
    let end;
    let i;

    scale = height / slab.block.h;
    left = x + slab.left.w * scale;
    right = x + width - slab.right.w * scale;
    run = right - left;
    count = Math.max(1, Math.round(run / (slab.block.w * scale)));
    slices = [{ frame: slab.left, start: x, end: left }];
    start = left;
    for (i = 1; i <= count; i++)
    {
        end = left + run * i / count;
        slices.push({ frame: slab.block, start, end });
        start = end;
    }
    slices.push({ frame: slab.right, start: right, end: x + width });
    return (slices);
}

export function springPlacement(pose, width)
{
    let scale;
    let w;
    let h;
    let cap_scale;
    let left;
    let right;

    scale = 0.295;
    w = pose.spring.w * scale;
    h = pose.spring.h * scale;
    cap_scale = pose.height / pose.slab.block.h;
    left = pose.x + pose.slab.left.w * cap_scale / 2;
    right = pose.x + width - pose.slab.right.w * cap_scale / 2;
    return ({ left: left - w / 2, right: right - w / 2, top: pose.top + pose.height - 2, w, h });
}

export function coinPose(time, x, y, world_width)
{
    let phase;
    let spin;
    let glint;

    // A smooth, wrap-periodic phase also follows coins drawn toward a magnet.
    phase = y / 740 + 0.28 * Math.sin(2 * Math.PI * x / world_width);
    spin = Math.floor((time / 0.9 + phase) * 4);
    spin = (spin % 4 + 4) % 4;
    glint = time / 2.7 + phase;
    glint -= Math.floor(glint);
    return ({ frame: WORLD_FRAMES[COIN_SPIN[spin]], flip: spin === 3,
        glint: Math.max(0, 1 - Math.abs(glint - 0.045) / 0.045) });
}

export function enemyPose(enemy, time, p)
{
    let position;
    let flip;
    let duration;
    let scale;
    let index;
    let frame;

    position = enemyPosition(enemy, time, p);
    flip = false;
    duration = 0.22;
    scale = (2 * p.rules.bobberRadius + 8) / BOBBER_BODY_PIXELS;
    if (enemy.kind === 'flyer')
    {
        // Sample the outbound direction at the turn as well.
        flip = enemyPosition(enemy, time + 0.000001, p).x < position.x;
        duration = 0.11;
        scale = 1 / FLYER_DENSITY;
    }
    index = Math.floor(time / duration + enemy.phase * 4) % 4 + 1;
    frame = WORLD_FRAMES[enemy.kind + '_' + index];
    return ({ x: position.x, y: position.y, frame, scale, flip });
}
