import { clamp, wingThreshold } from './params.js';

const WING_OPEN_TIME = 0.1;
const WING_CLOSE_TIME = 0.2;
const GLIDE_SPEED_FRACTION = 0.95;
const FLAP_FRAMES = ['flap_1', 'flap_2', 'flap_3', 'flap_4'];
const FLAP_FRAME_TIME = 0.09;
const WINGS_BEAT_FRAMES = 3;
const WINGS_POSE_TIME = 0.5;
const SQUASH_TIME = 0.06;
const STRETCH_END = 0.16;
const MAX_TILT = Math.PI / 30;
const TUMBLE_TIME = 0.6;
const BOSS_HOVER_SPEED = 100;

export function createDragonMotion()
{
    return ({ wing_open: 0, boost_tick: null });
}

export function stepDragonMotion(game, player, forced, dt, events)
{
    let open;
    let boost_tick;
    let index;

    open = game.dragon.wing_open;
    if (forced || Math.abs(player.vx) >= wingThreshold(game.params))
        open = Math.min(1, open + dt / WING_OPEN_TIME);
    else
        open = Math.max(0, open - dt / WING_CLOSE_TIME);
    boost_tick = null;
    if (player.boostLeft > 0)
    {
        boost_tick = game.dragon.boost_tick;
        for (index = 0; index < events.length; index++)
        {
            if (events[index].type === 'boost')
                boost_tick = game.tick + 1;
        }
    }
    return ({ wing_open: open, boost_tick });
}

// Rendering interpolates from the previous tick, so a new event can start before its tick time.
function eventAge(time, tick, p)
{
    return (Math.max(0, time - tick * p.rules.step));
}

function flapFrameIndex(age)
{
    // Keep exact frame boundaries stable after subtracting simulation times.
    return (Math.floor((Math.max(0, age) + 1e-9) / FLAP_FRAME_TIME));
}

function flightActionFrame(game, p, time)
{
    let start_time;
    let age;
    let index;

    if (game.flap)
    {
        start_time = game.flap.tick * p.rules.step;
        if (time < start_time + WINGS_POSE_TIME)
        {
            index = flapFrameIndex(time - start_time);
            if (index < WINGS_BEAT_FRAMES)
                return (FLAP_FRAMES[index]);
            return ('soar');
        }
    }
    if (game.player.boostLeft > 0)
    {
        start_time = game.dragon.boost_tick * p.rules.step;
        if (game.dragon.boost_tick == null)
            start_time = game.tick * p.rules.step - (p.boost[1] - game.player.boostLeft);
        age = time - start_time;
        return (FLAP_FRAMES[flapFrameIndex(age) % FLAP_FRAMES.length]);
    }
    return (null);
}

function runningFrame(game, p, time)
{
    let action;
    let open;
    let vy;

    if (game.dash)
        return ('glide');
    action = flightActionFrame(game, p, time);
    if (action)
        return (action);

    open = game.dragon.wing_open >= 0.5;
    vy = game.player.vy;
    if (vy >= -p.rules.apexBand && open && Math.abs(game.player.vx) >= GLIDE_SPEED_FRACTION * p.maxSpeed)
        return ('glide');
    if (game.kick)
        return ('apex_open');
    if (vy < -p.rules.apexBand)
        return (open ? 'rise_open' : 'rise_folded');
    if (vy > p.rules.apexBand)
        return (open ? 'fall_open' : 'fall_folded');
    return (open ? 'apex_open' : 'apex_folded');
}

export function dragonSpritePlacement(frame, skin, player_width)
{
    let scale;

    scale = (player_width / skin.foot_span) * skin.draw_scale;
    return ({
        x: -frame.anchor_x * scale,
        y: -frame.foot_y * scale,
        w: frame.w * scale,
        h: frame.h * scale,
    });
}

function applyTakeoff(pose, age)
{
    let remaining;

    if (age < SQUASH_TIME)
    {
        pose.scale_x = 1.08;
        pose.scale_y = 0.92;
    }
    else if (age < STRETCH_END)
    {
        remaining = (STRETCH_END - age) / (STRETCH_END - SQUASH_TIME);
        remaining *= remaining;
        pose.scale_x = 1 - 0.05 * remaining;
        pose.scale_y = 1 + 0.06 * remaining;
    }
}

export function dragonPose(game, p, time)
{
    let pose;
    let progress;

    pose = { frame: 'stand', facing: game.facing, tilt: 0, scale_x: 1, scale_y: 1, alpha: 1 };
    if (game.grounded)
    {
        if (game.dragon.wing_open >= 0.5)
            pose.frame = 'stand_wings';
        return (pose);
    }
    if (game.state === 'dead')
    {
        progress = clamp(game.deadTicks * p.rules.step / TUMBLE_TIME, 0, 1);
        pose.frame = 'fall_folded';
        pose.tilt = Math.PI * progress;
        pose.alpha = 1 - 0.4 * progress;
        return (pose);
    }

    pose.frame = runningFrame(game, p, time);
    pose.tilt = MAX_TILT * clamp(game.player.vy / p.jumpBase, -1, 1);
    if (game.takeoff)
        applyTakeoff(pose, eventAge(time, game.takeoff.tick, p));
    if (game.tick < game.immuneUntil && Math.floor(time * 16) % 2 === 0)
        pose.alpha = 0.55;
    return (pose);
}

export function bossDragonPose(game, time)
{
    let player;
    let speed;
    let lean;
    let beat;

    player = game.player;
    if (game.tick < player.dashUntil)
        return ({ frame: 'glide', tilt: 0, bob: 0 });
    speed = Math.abs(player.vx);
    if (speed > BOSS_HOVER_SPEED)
    {
        lean = clamp((speed - BOSS_HOVER_SPEED) / 300, 0, 1);
        return ({ frame: 'soar', tilt: Math.sign(player.vx) * MAX_TILT * lean, bob: 0 });
    }
    beat = time / (FLAP_FRAME_TIME * FLAP_FRAMES.length);
    return ({
        frame: FLAP_FRAMES[flapFrameIndex(time) % FLAP_FRAMES.length],
        tilt: 0, bob: -2.5 * Math.sin(beat * 2 * Math.PI),
    });
}
