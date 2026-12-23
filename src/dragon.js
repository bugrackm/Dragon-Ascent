import { clamp, wingThreshold } from './params.js';

const WING_OPEN_TIME = 0.1;
const WING_CLOSE_TIME = 0.2;
const GLIDE_SPEED_FRACTION = 0.95;
export const FLAP_FRAMES = ['flap_1', 'flap_2', 'flap_3', 'flap_4'];
export const FLAP_FRAME_TIME = 0.09;
const WINGS_BEAT_FRAMES = 3;
const WINGS_POSE_TIME = 0.5;
const SQUASH_TIME = 0.06;
const STRETCH_END = 0.16;
const MAX_TILT = Math.PI / 30;
const TUMBLE_TIME = 0.6;
const BOSS_HOVER_SPEED = 100;
const BOSS_HOVER_FRAMES = ['hover_1', 'hover_2', 'hover_3', 'hover_4', 'hover_5', 'hover_4', 'hover_3', 'hover_2'];
const BOSS_HOVER_BEAT_TIME = FLAP_FRAME_TIME * FLAP_FRAMES.length;
const RUN_THRESHOLD = 0.08;
const RUN_FRAMES = ['run_1', 'run_2', 'run_3', 'run_4'];

function runRate(vx, p)
{
    let fraction;

    fraction = Math.abs(vx) / p.maxSpeed;
    if (fraction < RUN_THRESHOLD)
        return (0);
    return (6 + 12 * (Math.min(fraction, 1) - RUN_THRESHOLD) / (1 - RUN_THRESHOLD));
}

export function createDragonMotion()
{
    return ({ wing_open: 0, boost_tick: null, run_phase: 0 });
}

export function stepDragonMotion(game, player, forced, dt, events)
{
    let open;
    let boost_tick;
    let index;
    let rate;
    let run_phase;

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
    run_phase = 0;
    if (game.grounded)
    {
        rate = runRate(player.vx, game.params);
        if (rate > 0)
            run_phase = game.dragon.run_phase + dt * rate;
    }
    return ({ wing_open: open, boost_tick, run_phase });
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

function airborneFrame(game, p, time)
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

function groundPose(game, p, time)
{
    let rate;
    let phase;
    let pose;

    pose = {
        frame: 'stand', facing: game.facing ?? game.player.facing, tilt: 0,
        scale_x: 1, scale_y: 1, alpha: 1, bob: 0, run_step: 0,
    };
    rate = runRate(game.player.vx, p);
    if (!rate)
        return (pose);
    // Integrate speed on ticks so acceleration never retimes earlier strides.
    if (game.dragon?.run_phase != null)
        phase = game.dragon.run_phase + (time - game.tick * p.rules.step) * rate;
    else
        phase = time * rate;
    phase = Math.max(0, phase);
    pose.run_step = Math.floor(phase + 1e-9);
    pose.frame = RUN_FRAMES[pose.run_step % RUN_FRAMES.length];
    pose.facing = Math.sign(game.player.vx);
    pose.bob = -1.5 * Math.cos(phase * 2 * Math.PI / RUN_FRAMES.length);
    return (pose);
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

    if (game.grounded)
        return (groundPose(game, p, time));
    pose = { frame: 'stand', facing: game.facing, tilt: 0, scale_x: 1, scale_y: 1, alpha: 1 };
    if (game.state === 'dead')
    {
        progress = clamp(game.deadTicks * p.rules.step / TUMBLE_TIME, 0, 1);
        pose.frame = 'fall_folded';
        pose.tilt = Math.PI * progress;
        pose.alpha = 1 - 0.4 * progress;
        return (pose);
    }

    pose.frame = airborneFrame(game, p, time);
    pose.tilt = MAX_TILT * clamp(game.player.vy / p.jumpBase, -1, 1);
    if (game.takeoff)
        applyTakeoff(pose, eventAge(time, game.takeoff.tick, p));
    if (game.tick < game.immuneUntil && Math.floor(time * 16) % 2 === 0)
        pose.alpha = 0.55;
    return (pose);
}

export function bossFlapRate(vx, full_speed)
{
    let fraction;

    fraction = (Math.abs(vx) - BOSS_HOVER_SPEED) / (full_speed - BOSS_HOVER_SPEED);
    return (1 + 0.6 * clamp(fraction, 0, 1));
}

export function bossDragonPose(game, time)
{
    let player;
    let lean;
    let phase;
    let beat;
    let index;

    if (game.grounded)
        return (groundPose(game, game.params, time));
    player = game.player;
    if (game.tick < player.dashUntil)
        return ({ frame: 'glide', tilt: 0, bob: 0 });
    lean = clamp((Math.abs(player.vx) - BOSS_HOVER_SPEED) / 300, 0, 1);
    phase = player.flap_phase + (time - game.tick * game.params.rules.step) * player.flap_rate;
    beat = Math.max(0, phase) / BOSS_HOVER_BEAT_TIME;
    index = Math.floor((beat + 1e-9) * BOSS_HOVER_FRAMES.length) % BOSS_HOVER_FRAMES.length;
    return ({
        frame: BOSS_HOVER_FRAMES[index],
        tilt: lean ? Math.sign(player.vx) * MAX_TILT * lean : 0,
        bob: (2.5 - 1.75 * lean) * Math.cos(beat * 2 * Math.PI),
    });
}
