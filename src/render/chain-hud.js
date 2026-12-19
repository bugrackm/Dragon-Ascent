import { CHAIN_END_TIME } from '../chain.js';
import { translate } from '../i18n.js';
import { clamp } from '../params.js';
import { WORLD_FRAMES } from '../world-frames.js';
import { drawHudText, hudFont } from './lettering.js';
import { drawFrame } from './sprites.js';

const COUNTER_FADE = 0.32;
const PULSE_TIME = 0.22;
const GOLD = '#ffd66c';

function chainAge(game, pop, alpha)
{
    return ((game.tick - pop.tick + game.deadTicks + alpha) * game.params.rules.step);
}

function drawCounter(ctx, game, lang, links, scale, opacity)
{
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.translate(game.params.rules.width - 18, game.viewHeight * 0.34);
    ctx.scale(scale, scale);
    drawHudText(ctx, translate(lang, 'hud.chain'), 0, -23, 13);
    drawHudText(ctx, '×' + links, 0, 9, 30, GOLD);
    ctx.restore();
}

function drawChainBanner(ctx, atlas, game, lang, end, progress)
{
    let x;
    let y;
    let amount;
    let left;

    x = game.params.rules.width / 2;
    y = game.viewHeight * 0.4 - progress * 20;
    amount = '+' + end.bonus;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    drawHudText(ctx, translate(lang, 'hud.chain_end', { n: end.links }), x, y, 26, GOLD);
    ctx.font = hudFont(23);
    left = x - (28 + ctx.measureText(amount).width) / 2;
    ctx.textAlign = 'left';
    drawFrame(ctx, atlas, WORLD_FRAMES.coin_front, left, y + 12, 22, 22);
    drawHudText(ctx, amount, left + 28, y + 32, 23, GOLD);
    ctx.restore();
}

export function drawChainHud(ctx, atlas, game, alpha, lang)
{
    let end;
    let age;
    let links;
    let scale;

    if (game.tutorial || !game.chain)
        return;
    end = game.chainEndPop;
    links = game.chain.links;
    age = Infinity;
    if (end)
        age = chainAge(game, end, alpha);
    if (links >= 2)
    {
        scale = 1;
        if (game.chainPop)
            scale += 0.17 * (1 - clamp(chainAge(game, game.chainPop, alpha) / PULSE_TIME, 0, 1));
        drawCounter(ctx, game, lang, links, scale, 1);
    }
    else if (end && end.links >= 2 && age < COUNTER_FADE)
        drawCounter(ctx, game, lang, end.links, 1, 1 - age / COUNTER_FADE);
    if (end && end.bonus > 0 && age < CHAIN_END_TIME)
        drawChainBanner(ctx, atlas, game, lang, end, age / CHAIN_END_TIME);
}
