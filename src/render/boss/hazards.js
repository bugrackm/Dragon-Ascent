import { drawWarning } from './warnings.js';
import { drawPatterns } from './patterns.js';
import { PROJECTILE_FRAMES } from '../../boss-frames.js';
import { drawFrame } from '../sprites.js';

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

export function drawProjectiles(ctx, atlas, game, badges, motion)
{
    let threat;

    if (!game.attack || game.tick < game.attack.start)
        return;
    if (game.tick <= game.attack.launch)
        drawWarning(ctx, game, badges, motion);
    if (game.tick < game.attack.launch)
        return;
    if (game.id !== 'meander')
    {
        drawPatterns(ctx, atlas, game);
        return;
    }
    for (threat of game.threats)
        hazard(ctx, atlas, threat);
}
