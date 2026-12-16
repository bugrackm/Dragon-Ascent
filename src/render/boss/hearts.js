import { HEART_FRAMES } from '../../heart-frames.js';
import { HUD } from '../../theme.js';
import { drawFrame } from '../sprites.js';

const BREAK_TIME = 0.3;
// The painted hearts read small on phones at their drawn size; grow the whole gauge from its corner.
const GAUGE_SCALE = 1.3;

function plaque(ctx, bar, y)
{
    let cap;
    let h;

    if (!bar)
    {
        ctx.fillStyle = HUD.ink;
        ctx.fillRect(11, y - 24, 152, 48);
        return;
    }
    // Keep the painted end caps intact on the shorter health bar.
    h = bar.height;
    cap = Math.round(h * 0.36);
    ctx.drawImage(bar, 0, 0, cap, h, 9, y - 26, 18, 52);
    ctx.drawImage(bar, cap, 0, bar.width - cap * 2, h, 27, y - 26, 120, 52);
    ctx.drawImage(bar, bar.width - cap, 0, cap, h, 147, y - 26, 18, 52);
}

function drawHeart(ctx, atlas, frame, x, y, size)
{
    let width;

    width = size * frame.w / frame.h;
    if (atlas)
    {
        drawFrame(ctx, atlas, frame, x - width / 2, y - size / 2, width, size);
        return;
    }
    ctx.fillStyle = frame === HEART_FRAMES.empty ? HUD.slate : '#ea422f';
    ctx.strokeStyle = HUD.brass;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 15);
    ctx.bezierCurveTo(x - 36, y - 7, x - 12, y - 24, x, y - 11);
    ctx.bezierCurveTo(x + 12, y - 24, x + 36, y - 7, x, y + 15);
    ctx.fill();
    ctx.stroke();
}

function drawShards(ctx, shards, x, y, t)
{
    let shard;

    for (shard of shards)
    {
        ctx.save();
        ctx.translate(x + shard.dx * t, y + shard.dy * t + 45 * t * t);
        ctx.rotate(shard.dx * 0.1 * t);
        ctx.globalAlpha = 1 - t * t;
        ctx.fillStyle = '#dd1535';
        ctx.strokeStyle = '#631329';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-3, -2);
        ctx.lineTo(1, -6);
        ctx.lineTo(4, -1);
        ctx.lineTo(0, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffcc9c';
        ctx.beginPath();
        ctx.moveTo(-3, -2);
        ctx.lineTo(1, -6);
        ctx.lineTo(0, 2);
        ctx.fill();
        ctx.restore();
    }
}

export function createHeartPainter(ctx, atlas, bar)
{
    let shards;
    let i;
    let end_time;

    shards = [];
    for (i = 0; i < 6; i++)
        shards.push({ dx: (i - 2.5) * 14, dy: -24 - (i * 23 % 50) });
    end_time = 0;

    function drawHearts(game, motion, dt = 0)
    {
        let player;
        let age;
        let t;
        let x;
        let y;
        let size;
        let frame;
        let i;

        player = game.player;
        if (game.state === 'running')
            end_time = 0;
        else
            end_time += dt;
        age = (game.tick - player.hitTick) * game.params.rules.step + end_time;
        t = Math.min(1, age / BREAK_TIME);
        y = game.viewHeight - 53;
        ctx.save();
        ctx.translate(0, game.viewHeight);
        ctx.scale(GAUGE_SCALE, GAUGE_SCALE);
        ctx.translate(0, -game.viewHeight);
        plaque(ctx, bar, y);
        for (i = 0; i < 3; i++)
        {
            x = 43 + 44 * i;
            size = 40;
            frame = HEART_FRAMES.empty;
            if (i < player.hearts)
            {
                frame = HEART_FRAMES.full;
                if (motion && player.hearts === 1)
                    size += 3 * Math.sin(game.tick * game.params.rules.step * 3.6) ** 4;
            }
            else if (i === player.hearts && t < 1)
            {
                frame = HEART_FRAMES.breaking;
                if (motion)
                    x += Math.cos(t * 26) * 3 * (1 - t);
            }
            drawHeart(ctx, atlas, frame, x, y, size);
        }
        if (motion && t < 1)
            drawShards(ctx, shards, 43 + 44 * player.hearts, y, t);
        ctx.restore();
    }

    return ({ drawHearts, shards });
}
