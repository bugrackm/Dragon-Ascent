import { BOSS_RIGS } from '../boss-rig-frames.js';
import { holdingThrow } from './patterns.js';
import { ATTACKS, ENDS, HURT, IDLE, ROAR } from './rig-clips.js';

export const RIGS = BOSS_RIGS;

export function createRigPose()
{
    let parts;
    let i;

    parts = [];
    for (i = 0; i < 5; i++)
        parts.push({ angle: 0, x: 0, y: 0, scale_y: 1 });
    return ({ parts, state: {} });
}

function ease(kind, t)
{
    if (kind === 'in')
        return (t * t);
    if (kind === 'out')
        return (t * (2 - t));
    if (kind === 'hold')
        return (t >= 1 ? 1 : 0);
    return (t * t * (3 - 2 * t));
}

function blend(out, a, b, t, sign, additive, start_sign = sign)
{
    let angle;
    let x;
    let y;
    let scale_y;

    angle = a.angle * start_sign * (1 - t) + b.angle * sign * t;
    x = a.x * start_sign * (1 - t) + b.x * sign * t;
    y = a.y + (b.y - a.y) * t;
    scale_y = a.scale_y + (b.scale_y - a.scale_y) * t;
    if (additive)
    {
        angle += out.angle;
        x += out.x;
        y += out.y;
        scale_y *= out.scale_y;
    }
    out.angle = angle;
    out.x = x;
    out.y = y;
    out.scale_y = scale_y;
}

function sampleKeys(parts, keys, time, sign = 1, additive = false)
{
    let i;
    let a;
    let b;
    let t;
    let index;
    let part;

    i = 1;
    while (i < keys.length - 1 && time > keys[i].time)
        i++;
    a = keys[i - 1];
    b = keys[i];
    t = ease(b.ease, Math.min(1, Math.max(0, (time - a.time) / (b.time - a.time))));
    for (i = 0; i < 3; i++)
    {
        index = i;
        if (sign < 0 && i < 2)
            index = 1 - i;
        part = parts[i];
        if (!a.parts)
            blend(part, part, b.parts[index], t, sign, false, 1);
        else if (!b.parts)
            blend(part, part, a.parts[index], 1 - t, sign, false, 1);
        else
            blend(part, a.parts[index], b.parts[index], t, sign, additive);
    }
}

function attackStage(clip, time)
{
    if (time < 0)
        return ('anticipation');
    if (time < clip.strike)
        return ('strike');
    if (time < clip.hold)
        return ('hold');
    if (time < clip.end)
        return ('recovery');
    return ('idle');
}

export function chooseRigState(game, end_time = 0, state = {})
{
    let step;
    let attack;
    let age;

    step = game.params.rules.step;
    attack = game.attack;
    state.rage = game.boss.phase === 2;
    state.time = game.tick * step;
    state.hit_ticks = game.tick - game.boss.hitTick + end_time / step;
    state.hurt = state.hit_ticks * step;
    state.phase = (game.tick - game.boss.phaseTick) * step + end_time;
    state.roar = state.rage && state.phase >= 0 && state.phase < 0.6;
    state.idle = state.time;
    if (state.rage)
        state.idle += Math.max(0, state.phase - end_time) * 0.2;
    state.stage = 'idle';
    state.clip = 'idle';
    state.sign = 1;
    state.age = 0;
    if (attack && game.tick >= attack.start)
    {
        age = (game.tick - attack.launch) * step;
        if (age < 0)
            age = (game.tick - attack.launch) / (attack.launch - attack.start);
        state.age = age;
        state.stage = attackStage(ATTACKS[attack.kind], age);
        if (state.stage !== 'idle')
            state.clip = attack.kind;
        if (attack.fromLeft === false || attack.direction < 0)
            state.sign = -1;
    }
    state.ending = null;
    if (game.state === 'victory' || game.state === 'defeat')
        state.ending = game.state;
    return (state);
}

function attackWeight(age, start, hold, end)
{
    if (age < start)
        return (ease('out', Math.max(0, age + 1) / (start + 1)));
    if (age > hold)
        return (1 - ease('out', (age - hold) / (end - hold)));
    return (1);
}

function aim(game)
{
    let attack;
    let x;
    let y;
    let rig;
    let shoulder;
    let scale;

    rig = RIGS[game.id];
    shoulder = rig.parts[4].attach;
    scale = game.boss.scale * rig.scale;
    attack = game.attack;
    x = attack.targetX ?? game.player.x;
    y = (attack.targetY ?? game.player.y / game.viewHeight) * game.viewHeight;
    x -= attack.x + (shoulder[0] - rig.center[0]) * scale;
    y -= game.boss.y + (shoulder[1] - rig.center[1]) * scale;
    // The painted fist already points 29 degrees to the right of vertical.
    return (29 - Math.atan2(x, y) * 180 / Math.PI);
}

function sampleAttack(game, pose)
{
    let state;
    let clip;
    let weight;
    let tremble;

    state = pose.state;
    clip = ATTACKS[state.clip];
    sampleKeys(pose.parts, clip.keys, state.age, state.sign);
    weight = attackWeight(state.age, clip.keys[1].time, clip.hold, clip.end);
    if (state.clip === 'bolt')
    {
        pose.parts[1].angle += aim(game) * weight;
    }
    if (state.clip === 'spiral')
    {
        tremble = Math.sin(state.time * 46) * 3 * weight;
        pose.parts[0].angle += tremble;
        pose.parts[1].angle -= tremble;
    }
}

function reduceMotion(pose)
{
    let i;
    let part;

    for (i = 0; i < 3; i++)
    {
        part = pose.parts[i];
        part.x = 0;
        part.y = 0;
        part.scale_y = 1;
        part.angle *= 0.4;
    }
}

// A painter supplies its own reusable output. No game state or clip data is mutated.
export function sampleRig(game, end_time = 0, motion = true, pose = createRigPose())
{
    let state;
    let idle;
    let rig;
    let i;
    let spin;

    state = chooseRigState(game, end_time, pose.state);
    idle = IDLE[game.id];
    rig = RIGS[game.id];
    sampleKeys(pose.parts, idle, motion ? state.idle % idle[idle.length - 1].time : 0);
    if (state.clip !== 'idle')
        sampleAttack(game, pose);
    if (state.roar && motion)
        sampleKeys(pose.parts, ROAR, state.phase, 1, true);
    if (state.hurt >= 0 && state.hurt < 0.16 && motion)
        sampleKeys(pose.parts, HURT, state.hurt, 1, true);
    if (state.ending && end_time > 0)
        sampleKeys(pose.parts, ENDS[state.ending], end_time);
    if (!motion)
        reduceMotion(pose);
    pose.shake = 0;
    if (motion && state.roar && !holdingThrow(game) && state.phase < 0.3)
        pose.shake = 6 * Math.sin(game.tick * 0.8);
    for (i = 3; i < pose.parts.length; i++)
    {
        spin = rig.parts[i]?.spin ?? 0;
        pose.parts[i].angle = motion ? spin * (state.time + end_time) * 108 : 0;
    }
    return (pose);
}
