import { relativeX, wrapX } from '../physics.js';
import { nextRandom } from '../rng.js';

const CAPACITY = 40;
const INTERVAL = 4;
const LIFETIME = 0.38;

function drawEmber(ctx, glow, size, heading)
{
    ctx.rotate(heading);
    ctx.scale(size * 2.4, size * 1.5);
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
}

function drawShard(ctx, dust, size, age, seed)
{
    ctx.save();
    ctx.translate(0, -size * 0.8);
    ctx.scale(size * 2, size * 1.4);
    ctx.fillStyle = dust;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();

    ctx.rotate(seed * Math.PI * 2 + (seed - 0.5) * age * 12);
    ctx.scale(size, size);
    ctx.beginPath();
    ctx.moveTo(-0.95, -0.2);
    ctx.lineTo(-0.35, -0.85);
    ctx.lineTo(0.85, -0.65 + seed * 0.4);
    ctx.lineTo(0.75, 0.5);
    ctx.lineTo(-0.15, 0.85);
    ctx.closePath();
    ctx.fillStyle = '#625346';
    ctx.fill();
    ctx.strokeStyle = '#302a27';
    ctx.lineWidth = 0.16;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.85, -0.2);
    ctx.lineTo(-0.35, -0.72);
    ctx.lineTo(0.73, -0.53 + seed * 0.4);
    ctx.strokeStyle = '#d4bba2';
    ctx.stroke();
}

function drawCloud(ctx, cloud, size, age)
{
    size *= 1.55 + age * 1.5;
    ctx.scale(size * 1.23, size);
    ctx.fillStyle = cloud;
    ctx.fillRect(-1, -1, 2, 2);
}

function drawLightning(ctx, spark, size, age, seed)
{
    let flicker;

    ctx.rotate((seed - 0.5) * 2.5);
    ctx.scale(size, size);
    flicker = (Math.floor(age * 12 + seed * 7) % 5) < 3;
    if (flicker)
    {
        ctx.beginPath();
        ctx.moveTo(-1.8, 0.6);
        ctx.lineTo(-0.65, -0.65);
        ctx.lineTo(-0.15, 0.25);
        ctx.lineTo(0.55, -0.35);
        ctx.lineTo(1.65, -1.05);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#3a8fe988';
        ctx.lineWidth = 1.05;
        ctx.stroke();
        ctx.strokeStyle = '#f1fdff';
        ctx.lineWidth = 0.32;
        ctx.stroke();
    }
    if (seed > 0.55)
    {
        ctx.fillStyle = spark;
        ctx.translate(1.8 + age, 0.48);
        ctx.scale(0.68, 0.68);
        ctx.fillRect(-1, -1, 2, 2);
    }
}

export function createChainTrail(ctx, spark_glow)
{
    let pool;
    let next;
    let previous;
    let i;
    let cloud;
    let dust;
    let spark;
    let active;

    cloud = ctx.createRadialGradient(0, -0.12, 0, 0, 0, 1);
    cloud.addColorStop(0, '#ffffff');
    cloud.addColorStop(0.48, '#e6f5ff');
    cloud.addColorStop(0.73, '#80aacc99');
    cloud.addColorStop(1, '#6d98bc00');
    dust = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    dust.addColorStop(0, '#ab937b66');
    dust.addColorStop(1, '#ab937b00');
    spark = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    spark.addColorStop(0, '#e0fbff');
    spark.addColorStop(0.43, '#73d9ff');
    spark.addColorStop(1, '#3a8fe900');
    previous = { tick: 0, x: 0, y: 0, seed: null };
    active = false;
    pool = [];
    for (i = 0; i < CAPACITY; i++)
        pool.push({ tick: -Infinity, x: 0, y: 0, facing: 0, seed: 0, heading: 0 });
    next = 0;

    return (function drawChainTrail(game, x, feet, camera_y, alpha)
    {
        let p;
        let tick;
        let y;
        let dx;
        let sample;
        let blend;
        let count;
        let index;
        let piece;
        let age;
        let px;
        let py;
        let size;
        let species;
        let heading;

        if (game.tutorial || game.grounded || !game.chain || !game.chain.links)
        {
            active = false;
            return;
        }
        p = game.params;
        species = p.species;
        tick = game.tick - 1 + alpha;
        y = feet + camera_y - p.rules.playerHeight / 2;
        if (!active || previous.seed !== game.seed || tick < previous.tick || tick - previous.tick > CAPACITY)
        {
            for (piece of pool)
                piece.tick = -Infinity;
            previous.tick = tick - INTERVAL;
            previous.x = x;
            previous.y = y;
            previous.seed = game.seed;
            active = true;
        }
        heading = Math.atan2(game.player.vy, game.player.vx);
        dx = relativeX(x, previous.x, p);
        count = Math.min(3, Math.ceil(game.chain.links / 2));
        for (sample = (Math.floor(previous.tick / INTERVAL) + 1) * INTERVAL; sample <= tick; sample += INTERVAL)
        {
            blend = (sample - previous.tick) / (tick - previous.tick);
            for (index = 0; index < count; index++)
            {
                piece = pool[next];
                next = (next + 1) % CAPACITY;
                piece.tick = sample;
                piece.facing = game.facing;
                piece.heading = heading;
                piece.seed = nextRandom(sample * CAPACITY + index).value;
                piece.x = previous.x + dx * blend - piece.facing * (18 + 13 * piece.seed);
                piece.y = previous.y + (y - previous.y) * blend + (piece.seed - 0.5) * 24;
            }
        }
        previous.tick = tick;
        previous.x = x;
        previous.y = y;
        for (piece of pool)
        {
            age = (tick - piece.tick) * p.rules.step / LIFETIME;
            if (age >= 1)
                continue;
            px = piece.x - piece.facing * age * (12 + 26 * piece.seed);
            if (!p.walls)
                px = wrapX(px, p.rules.width);
            py = piece.y - camera_y;
            size = 3 + piece.seed * 3.2;
            if (species === 'orhun')
                py += 44 * age * age;
            else if (species === 'zeryn')
                py -= 10 * age;
            ctx.save();
            ctx.translate(px, py);
            ctx.globalAlpha = 0.94 * (1 - age);
            if (species === 'orhun')
                drawShard(ctx, dust, size, age, piece.seed);
            else if (species === 'sema')
                drawCloud(ctx, cloud, size, age);
            else if (species === 'bora')
                drawLightning(ctx, spark, size, age, piece.seed);
            else
                drawEmber(ctx, spark_glow, size, piece.heading);
            ctx.restore();
        }
    });
}
