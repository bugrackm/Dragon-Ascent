import { PROJECTILE_FRAMES } from '../../boss-frames.js';
import { RIGS } from '../../boss/rig.js';
import { threatsAt } from '../../boss/meander.js';
import { ROCK_FRAMES } from '../../rock-frames.js';
import { drawFrame } from '../sprites.js';
import { glow } from './light.js';

const STONES = [ROCK_FRAMES.stone1, ROCK_FRAMES.stone2, ROCK_FRAMES.stone3];
const CRACKS = [ROCK_FRAMES.cracks1, ROCK_FRAMES.cracks2, ROCK_FRAMES.cracks3];

export function createStoneEffects(arm, rocks)
{
    let debris;
    let impacts;
    let i;

    debris = [];
    impacts = [];
    for (i = 0; i < 16; i++)
        debris.push({ x: 0, y: 0, size: 0, turn: 0, alpha: 0 });
    for (i = 0; i < 4; i++)
        impacts.push({ tick: -Infinity, x: 0, y: 0 });
    return ({ arm, rocks, debris, impacts, launch: -1, hit: -1, end_time: 0 });
}

function fragment(ctx, rocks, chip, dust)
{
    let s;

    s = chip.size;
    ctx.save();
    ctx.translate(chip.x, chip.y);
    ctx.rotate(chip.turn);
    ctx.globalAlpha = chip.alpha;
    if (dust)
    {
        ctx.fillStyle = '#e4cbaf';
        ctx.beginPath();
        ctx.ellipse(0, 0, s, s * 0.71, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    else if (rocks)
        drawFrame(ctx, rocks, ROCK_FRAMES.debris, -s, -s * 0.57, 2 * s, 1.14 * s);
    ctx.restore();
}

function shatter(ctx, fx, impact, t, height)
{
    let i;
    let chip;
    let angle;
    let distance;
    let fade;

    fade = 1 - t;
    ctx.save();
    ctx.translate(impact.x, impact.y * height);
    glow(ctx, fx.fire, 0, 0, 52, 42, fade * fade);
    for (i = 0; i < fx.debris.length; i++)
    {
        chip = fx.debris[i];
        angle = i * 2.4 + impact.x;
        distance = (1 - fade * fade) * (34 + i * 17 % 55);
        chip.x = Math.cos(angle) * distance;
        chip.y = Math.sin(angle) * distance - 115 * t + 136 * t * t;
        chip.turn = angle + 6 * t;
        chip.size = (9 + i % 5) * fade;
        chip.alpha = fade;
        if (i < 8)
        {
            chip.alpha *= 0.42;
            chip.size = 11 + t * 23;
            chip.y -= 47 * t * t;
        }
        fragment(ctx, fx.rocks, chip, i < 8);
    }
    ctx.restore();
}

function recordImpact(impact, threat, tick, height)
{
    impact.tick = tick;
    impact.x = threat.x;
    impact.y = Math.min(threat.y, height - 7) / height;
}

function rockHits(game, fx)
{
    let tick;
    let threats;
    let i;
    let nearest;
    let threat;

    tick = game.player.hitTick;
    if (fx.launch !== game.attack.launch)
    {
        fx.launch = game.attack.launch;
        fx.hit = -1;
    }
    // A paint can span several simulation steps. Recover the contact pose once.
    if (tick >= fx.launch && fx.hit !== tick)
    {
        fx.hit = tick;
        threats = threatsAt({ ...game, tick });
        nearest = 0;
        for (i = 1; i < threats.length; i++)
        {
            if (Math.abs(threats[i].x - game.player.x) < Math.abs(threats[nearest].x - game.player.x))
                nearest = i;
        }
        recordImpact(fx.impacts[nearest], threats[nearest], tick, game.viewHeight);
    }
    for (i = 0; i < game.threats.length; i++)
    {
        threat = game.threats[i];
        if (threat.y + threat.ry >= game.viewHeight && fx.impacts[i].tick < fx.launch)
            recordImpact(fx.impacts[i], threat, game.tick, game.viewHeight);
    }
}

export function drawImpacts(ctx, game, fx, motion, dt)
{
    let impact;
    let age;

    if (game.tick < fx.tick || game.seed !== fx.seed)
    {
        for (impact of fx.impacts)
            impact.tick = -Infinity;
        fx.launch = -1;
        fx.seed = game.seed;
    }
    fx.tick = game.tick;
    if (game.state === 'running')
        fx.end_time = 0;
    else
        fx.end_time += dt;
    if (game.attack?.kind === 'rock' && game.tick >= game.attack.launch)
        rockHits(game, fx);
    if (!motion)
        return;
    for (impact of fx.impacts)
    {
        age = (game.tick - impact.tick) * game.params.rules.step + fx.end_time;
        if (age < 0.42)
            shatter(ctx, fx, impact, age / 0.42, game.viewHeight);
    }
}

export function drawStone(ctx, atlas, game, fx, index, motion)
{
    let threat;
    let variant;
    let width;
    let height;
    let phase;

    if (fx.impacts[index].tick >= game.attack.launch)
        return;
    threat = game.threats[index];
    width = threat.rx * 2;
    height = threat.ry * 2;
    variant = (index + game.rng) % 3;
    phase = 0;
    ctx.translate(threat.x, threat.y);
    if (motion)
    {
        phase = (game.tick - game.attack.launch) * game.params.rules.step;
        ctx.beginPath();
        ctx.moveTo(-17, -7);
        ctx.lineTo(-9, -67);
        ctx.lineTo(-5, -37);
        ctx.lineTo(3, -76);
        ctx.lineTo(7, -32);
        ctx.lineTo(16, -54);
        ctx.lineTo(15, -7);
        ctx.fillStyle = fx.trail;
        ctx.fill();
        glow(ctx, fx.fire, 0, -26, 17, 49, 0.17);
        ctx.rotate((index % 2 ? -1 : 1) * phase * 1.7);
    }
    if (!fx.rocks)
    {
        drawFrame(ctx, atlas, PROJECTILE_FRAMES.rock, -threat.rx, -threat.ry, width, height);
        return;
    }
    drawFrame(ctx, fx.rocks, STONES[variant], -threat.rx, -threat.ry, width, height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(phase * 9 + index);
    drawFrame(ctx, fx.rocks, CRACKS[variant], -threat.rx, -threat.ry, width, height);
}

function arm(ctx, frame, fx, threat, x, alpha, tilt)
{
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(threat.rx / 47, threat.ry / 47);
    ctx.rotate(tilt - Math.PI / 2);
    ctx.globalAlpha = alpha;
    // Pivot on the knuckles instead of the rig's shoulder.
    drawFrame(ctx, fx.arm, frame, -101, -132, frame.w, frame.h);
    ctx.restore();
}

function rubble(ctx, fx, threat, tick, speed)
{
    let i;
    let chip;
    let t;
    let side;

    for (i = 0; i < fx.debris.length; i++)
    {
        chip = fx.debris[i];
        t = (tick / 46 + i * 0.38197) % 1;
        side = i % 2 ? -1 : 1;
        chip.x = threat.rx * (0.58 - t) - 136 * t * speed;
        chip.y = side * threat.ry * (0.74 + 0.36 * t) + 42 * t * t;
        chip.turn = i + 4 * t;
        chip.size = (14 + i % 6) * (1 - 0.55 * t);
        chip.alpha = Math.sin(Math.PI * t);
        if (i < 8)
        {
            chip.size += t * 29;
            chip.alpha *= 0.28;
        }
        fragment(ctx, fx.rocks, chip, i < 8);
    }
}

export function drawFist(ctx, atlas, game, fx, motion)
{
    let threat;
    let part;
    let frame;
    let age;
    let speed;
    let tilt;
    let x;
    let progress;

    threat = game.threats[0];
    age = game.tick - game.attack.launch;
    ctx.translate(threat.x, threat.y);
    ctx.scale(game.attack.fromLeft ? 1 : -1, 1);
    if (!fx.arm)
    {
        if (age < 0)
            return;
        frame = fx.rocks ? STONES[0] : PROJECTILE_FRAMES.rock;
        drawFrame(ctx, fx.rocks ?? atlas, frame, -threat.rx, -threat.ry, threat.rx * 2, threat.ry * 2);
        return;
    }
    part = RIGS.meander.parts[1];
    frame = game.boss.phase === 2 ? part.rage : part.file;
    tilt = 0.58;
    x = 0;
    if (age < 0)
    {
        progress = 1 + age / (game.attack.launch - game.attack.start);
        if (motion)
        {
            x = 69 * Math.sin(Math.PI * progress);
            tilt += 0.09 * Math.sin(age * 0.43);
        }
    }
    else if (motion)
    {
        speed = Math.cos(Math.PI * age / game.attack.duration);
        arm(ctx, frame, fx, threat, -68 * speed, 0.12 * Math.abs(speed), tilt);
        arm(ctx, frame, fx, threat, -33 * speed, 0.25 * Math.abs(speed), tilt);
    }
    arm(ctx, frame, fx, threat, x, 1, tilt);
    if (age >= 0 && motion)
        rubble(ctx, fx, threat, game.tick, speed);
}
