import { drawPatterns } from './patterns.js';
import { PROJECTILE_FRAMES } from '../../boss-frames.js';
import { drawFrame } from '../sprites.js';

function shadow(ctx, fist, progress)
{
    let width;
    let x;
    let i;

    width = fist.right - fist.left;
    ctx.translate(fist.left, fist.y);
    if (fist.left > 0)
    {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
    }
    ctx.fillStyle = '#522234';
    ctx.globalAlpha = 0.18 + 0.23 * progress;
    ctx.fillRect(0, -fist.ry, width, fist.ry * 2);
    ctx.globalAlpha = 0.86;
    ctx.strokeStyle = '#a53b1a';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, -fist.ry, width, fist.ry * 2);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffb252';
    ctx.beginPath();
    for (i = 0; i < 5; i++)
    {
        x = 23 + i * 82 + progress * 51;
        ctx.moveTo(x, -18);
        ctx.lineTo(x + 16, 0);
        ctx.lineTo(x, 18);
    }
    ctx.stroke();
}

function dust(ctx, rock, height, progress)
{
    let i;
    let x;
    let y;

    ctx.fillStyle = '#95380d';
    ctx.globalAlpha = 0.12 + 0.14 * progress;
    ctx.fillRect(rock.x - rock.rx, rock.y, rock.rx * 2, height);
    ctx.globalAlpha = 0.86;
    ctx.fillStyle = '#813717';
    for (i = 0; i < 38; i++)
    {
        x = rock.x + Math.sin(i * 53) * 17;
        y = rock.y + (i * 103 + progress * 160) % (height - rock.y);
        ctx.beginPath();
        ctx.arc(x, y, 1 + i % 4, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(rock.x - 14, rock.y);
    ctx.lineTo(rock.x + 14, rock.y);
    ctx.lineTo(rock.x, rock.y + 19);
    ctx.fill();
}

function spark(ctx, ember, progress)
{
    ctx.translate(ember.x, ember.y);
    ctx.rotate(-ember.angle);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ac3215';
    ctx.globalAlpha = 0.35 + 0.45 * progress;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 125);
    ctx.stroke();
    ctx.fillStyle = '#ff861c';
    ctx.beginPath();
    ctx.arc(0, 50 + progress * 75, 8, 0, Math.PI * 2);
    ctx.fill();
}

function warning(ctx, game)
{
    let attack;
    let progress;
    let threat;

    attack = game.attack;
    progress = (game.tick - attack.start) / (attack.launch - attack.start);
    for (threat of game.threats)
    {
        ctx.save();
        if (threat.kind === 'fist')
            shadow(ctx, threat, progress);
        else if (threat.kind === 'rock')
            dust(ctx, threat, game.viewHeight, progress);
        else
            spark(ctx, threat, progress);
        ctx.restore();
    }
}

function hazard(ctx, atlas, threat)
{
    let frame;
    let width;
    let height;
    let y;

    frame = PROJECTILE_FRAMES[threat.kind];
    width = threat.rx * 2;
    height = width * frame.h / frame.w;
    y = threat.y - height / 2;
    if (threat.kind === 'rock')
        y -= height * 0.14;
    if (threat.kind === 'ember')
    {
        ctx.beginPath();
        ctx.arc(threat.x, threat.y, threat.rx + 2, 0, Math.PI * 2);
        ctx.fillStyle = '#47160d';
        ctx.fill();
    }
    drawFrame(ctx, atlas, frame, threat.x - threat.rx, y, width, height);
}

export function drawProjectiles(ctx, atlas, game)
{
    let shot;
    let threat;

    for (shot of game.shots)
    {
        ctx.fillStyle = '#ffcf4370';
        ctx.beginPath();
        ctx.arc(shot.x, shot.y, 14, 0, Math.PI * 2);
        ctx.fill();
        drawFrame(ctx, atlas, PROJECTILE_FRAMES.fireball, shot.x - 10, shot.y - 10, 20, 32);
    }
    if (!game.attack)
        return;
    if (game.id !== 'meander')
    {
        drawPatterns(ctx, atlas, game);
        return;
    }
    if (game.tick < game.attack.launch)
        warning(ctx, game);
    else
    {
        for (threat of game.threats)
            hazard(ctx, atlas, threat);
    }
}
