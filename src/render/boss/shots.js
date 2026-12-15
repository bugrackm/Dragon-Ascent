import { FRONT_FRAMES, drawParticles } from '../fire.js';
import { drawFrame } from '../sprites.js';

const FLASH_TIME = 0.08;
const IMPACT_TIME = 0.3;
const MOUTH_HEIGHT = [15, 23, 33, 34];

function createSparks()
{
    let sparks;
    let i;

    sparks = [];
    for (i = 0; i < 8; i++)
        sparks.push({ x: 0, y: 0, size: 0, alpha: 0 });
    return (sparks);
}

function createHead(ctx)
{
    let head;

    head = ctx.createRadialGradient(0, 1, 2, 0, 5, 17);
    head.addColorStop(0, '#ffffdf');
    head.addColorStop(0.38, '#fff79a');
    head.addColorStop(0.65, '#ffbd0d');
    head.addColorStop(0.85, '#ff5a00');
    head.addColorStop(1, '#b92100');
    return (head);
}

function glow(ctx, gradient, x, y, width, height, alpha)
{
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width, height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
}

function drawBolt(ctx, atlas, shot, frame, head, spark_glow, trail)
{
    ctx.save();
    ctx.translate(shot.x, shot.y);
    if (trail > 0)
    {
        glow(ctx, spark_glow, 0, 4, 33, 37, 0.38);
        glow(ctx, spark_glow, 0, 24 * trail, 5, 37 * trail, 0.5);
        ctx.globalAlpha = Math.min(1, trail * 1.6);
    }
    ctx.fillStyle = '#530b04';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.scale(1, trail > 0 ? -trail : -1);
    drawFrame(ctx, atlas, frame, -15, -37, 30, 42);
    ctx.restore();
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(0, 0, 11.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawImpact(ctx, hit, height, age, sparks, spark_glow)
{
    let fade;
    let i;
    let spark;
    let angle;
    let distance;

    fade = 1 - age;
    ctx.save();
    ctx.translate(hit.x, hit.y * height);
    glow(ctx, spark_glow, 0, 0, 48, 48, fade * fade);
    ctx.strokeStyle = '#ec641b';
    ctx.lineWidth = 5 * fade;
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.arc(0, 0, 9 + 32 * (1 - fade * fade), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fff7ab';
    ctx.lineWidth = 2.5 * fade;
    ctx.stroke();
    // Sample each burst by age so overlapping hits can share the same eight slots.
    for (i = 0; i < sparks.length; i++)
    {
        spark = sparks[i];
        angle = hit.tick * 0.37 + i * Math.PI / 4 + 0.21 * Math.sin(i * 11);
        distance = 7 + (33 + i * 17 % 37) * (1 - fade * fade);
        spark.x = Math.cos(angle) * distance;
        spark.y = Math.sin(angle) * distance + age * age * 21;
        spark.size = (6 + i % 3) * (1 - age * 0.6);
        spark.alpha = 1 - age * age;
    }
    drawParticles(ctx, sparks, spark_glow, 0, 0, 1.35);
    ctx.restore();
}

export function createShotPainter(ctx, atlas, spark_glow)
{
    let head;
    let sparks;
    let end_time;
    let flash;

    head = createHead(ctx);
    sparks = createSparks();
    end_time = 0;
    flash = 0;

    function drawShots(game, motion, dt = 0)
    {
        let step;
        let i;
        let shot;
        let age;
        let frame;
        let trail;
        let hit;

        step = game.params.rules.step;
        if (game.state === 'running')
            end_time = 0;
        else
            end_time += dt;
        flash = 0;
        for (i = 0; i < game.shots.length; i++)
        {
            shot = game.shots[i];
            age = (game.tick - shot.born) * step + end_time;
            frame = 0;
            trail = 0;
            if (motion)
            {
                frame = Math.floor(age * 18) % FRONT_FRAMES.length;
                trail = Math.min(1, 0.15 + age * 13);
                if (age < FLASH_TIME)
                    flash = 1 - age / FLASH_TIME;
            }
            drawBolt(ctx, atlas, shot, FRONT_FRAMES[frame], head, spark_glow, trail);
        }
        if (!motion)
            return;
        for (i = 0; i < game.boss.impacts.length; i++)
        {
            hit = game.boss.impacts[i];
            age = (game.tick - hit.tick) * step + end_time;
            if (age < IMPACT_TIME)
                drawImpact(ctx, hit, game.viewHeight, age / IMPACT_TIME, sparks, spark_glow);
        }
    }

    function drawMuzzle(game, frame, scale, facing)
    {
        let x;
        let y;

        if (!flash)
            return;
        x = facing * (frame.w - frame.anchor_x) * scale;
        y = -MOUTH_HEIGHT[game.params.dragonStage];
        if (game.tick < game.player.dashUntil)
            y = -1;
        glow(ctx, spark_glow, x, y, 19, 19, flash);
    }

    return ({ drawShots, drawMuzzle, sparks });
}
