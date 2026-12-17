import { PROJECTILE_FRAMES } from '../../boss-frames.js';
import { nextRandom } from '../../rng.js';
import { drawFrame } from '../sprites.js';
import { glow } from './light.js';

const STEPS = 68;
const LENGTH = 9;

export function createBolt()
{
    return ({
        seed: null, count: 0, main: new Float32Array(STEPS + 1),
        levels: new Float32Array(STEPS + 1), starts: new Uint8Array(4), forks: new Float32Array(4 * LENGTH),
    });
}

export function sampleBolt(bolt, seed)
{
    let random;
    let i;
    let j;
    let start;
    let side;
    let x;
    let end;

    if (bolt.seed === seed)
        return;
    bolt.seed = seed;
    random = nextRandom(seed);
    bolt.count = 2 + Math.floor(random.value * 3);
    bolt.levels[STEPS] = STEPS;
    for (i = 1; i < STEPS; i++)
    {
        random = nextRandom(random.state);
        bolt.main[i] = (random.value - 0.5) * 29;
        random = nextRandom(random.state);
        bolt.levels[i] = i + (random.value - 0.5) * 0.96;
    }
    for (i = 0; i < bolt.count; i++)
    {
        random = nextRandom(random.state);
        start = Math.floor(2 + (i + random.value) * (STEPS - LENGTH - 2) / bolt.count);
        bolt.starts[i] = start;
        x = bolt.main[start];
        side = x > 0 ? 1 : -1;
        end = side * 23;
        for (j = 0; j < LENGTH; j++)
        {
            random = nextRandom(random.state);
            bolt.forks[i * LENGTH + j] = x + (end - x) * (j + 1) / LENGTH + (random.value - 0.5) * 8;
        }
    }
}

function stroke(ctx, width, color)
{
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
}

function discharge(ctx, bolt, height)
{
    let step;
    let i;
    let j;
    let start;

    step = height / STEPS;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (i = 0; i < bolt.count; i++)
    {
        start = bolt.starts[i];
        ctx.moveTo(bolt.main[start], bolt.levels[start] * step);
        for (j = 0; j < LENGTH; j++)
            ctx.lineTo(bolt.forks[i * LENGTH + j], step * (bolt.levels[start] + (j + 1) * 0.92));
    }
    stroke(ctx, 7, '#04bfffa6');
    stroke(ctx, 2.4, '#dcffff');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (i = 1; i <= STEPS; i++)
        ctx.lineTo(bolt.main[i], bolt.levels[i] * step);
    stroke(ctx, 17, '#0066ea77');
    ctx.globalCompositeOperation = 'lighter';
    stroke(ctx, 11, '#04cfff85');
    stroke(ctx, 7, '#53eeffba');
    stroke(ctx, 3.8, '#efffff');
}

function impact(ctx, fx, age)
{
    let i;
    let t;
    let x;
    let y;
    let flash;

    flash = Math.max(0, 1 - age * 6);
    glow(ctx, fx.cyan, 0, -9, 80, 48, 0.5 + 0.5 * flash);
    glow(ctx, fx.cyan, 0, -6, 112, 8, flash);
    ctx.beginPath();
    for (i = 0; i < 16; i++)
    {
        t = (age * 3.1 + i * 0.137) % 1;
        x = t * (30 + i * 37 % 69);
        if (i % 2)
            x = -x;
        y = -t * (144 + i * 27 % 144) + 160 * t * t;
        ctx.moveTo(x, y);
        ctx.lineTo(x * 0.85, y * 0.85);
    }
    stroke(ctx, 4, '#00baff91');
    stroke(ctx, 1.6, '#e8ffff');
}

export function drawColumn(ctx, atlas, game, threat, fx, index, motion)
{
    let seed;
    let age;
    let bolt;
    let h;

    age = 0;
    if (motion)
        age = (game.tick - game.attack.launch) * game.params.rules.step;
    seed = game.rng ^ Math.imul(game.attack.launch + index, 2654435761) ^ Math.floor(age / 0.06);
    bolt = fx.bolts[index];
    sampleBolt(bolt, seed);
    h = threat.ry * 2;
    ctx.translate(threat.x, threat.y - threat.ry);
    ctx.save();
    ctx.scale(threat.rx, 1);
    ctx.fillStyle = fx.column;
    ctx.fillRect(-1, 0, 2, h);
    ctx.restore();
    // The grounded cog marks the full width even between arcs.
    drawFrame(ctx, atlas, PROJECTILE_FRAMES.gear, -threat.rx, h - 17, threat.rx * 2, 29);
    discharge(ctx, bolt, h);
    ctx.translate(0, h);
    if (motion)
        impact(ctx, fx, age);
    else
        glow(ctx, fx.cyan, 0, -8, 54, 34, 0.65);
}

// Called inside the hammer joint so the charge follows the head through its windup.
export function chargeHammer(ctx, state, spark, motion)
{
    let strength;
    let phase;
    let i;

    strength = 1 + state.age;
    ctx.translate(-186, 316);
    glow(ctx, spark, 0, 0, 165, 155, 0.16 + strength * 0.44);
    if (!motion)
        return;
    phase = Math.floor(state.time / 0.06);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35 + strength * 0.65;
    ctx.rotate(phase * 1.7);
    ctx.beginPath();
    for (i = 0; i < 5; i++)
    {
        ctx.rotate(1.257);
        ctx.moveTo(0, 0);
        ctx.lineTo(47, 16 * Math.sin(phase + i));
        ctx.lineTo(67, -25);
        ctx.lineTo(109, 18);
        ctx.lineTo(98, -11);
        ctx.lineTo(136 + 48 * Math.cos(phase * 7 + i), -26);
    }
    stroke(ctx, 17, '#008aff77');
    stroke(ctx, 5, '#c5ffff');
}
