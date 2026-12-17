import { selectedStage } from '../species.js';
import { WARDENS, wardenCard } from '../boss/wardens.js';
import { WARDEN_FRAMES } from '../boss-frames.js';
import { translate } from '../i18n.js';
import { loadBossArt } from '../render/boss/index.js';
import { drawFrame } from '../render/sprites.js';

function portraits(cards, atlas)
{
    let i;
    let ctx;
    let frame;
    let scale;

    for (i = 0; i < WARDENS.length; i++)
    {
        if (!atlas)
        {
            cards.children[i].querySelector('canvas').hidden = true;
            continue;
        }
        frame = WARDEN_FRAMES[WARDENS[i].id + '_idle'];
        ctx = cards.children[i].querySelector('canvas').getContext('2d');
        scale = ctx.canvas.width / frame.w;
        drawFrame(ctx, atlas, frame, 0, (ctx.canvas.height - frame.h * scale) / 2,
            frame.w * scale, frame.h * scale);
    }
}

export async function showWardens(root, save, lang)
{
    let atlas;
    let cards;
    let template;
    let i;
    let card;
    let row;
    let button;
    let text;
    let stage;

    atlas = await loadBossArt();
    cards = root.querySelector('#cards');
    if (!cards.children.length)
    {
        template = root.querySelector('#warden-card');
        for (i = 0; i < WARDENS.length; i++)
            cards.append(template.content.cloneNode(true));
        portraits(cards, atlas);
    }
    for (i = 0; i < WARDENS.length; i++)
    {
        card = wardenCard(save.progress, WARDENS[i].id, selectedStage(save));
        row = cards.children[i];
        row.querySelector('h3').textContent = translate(lang, 'boss.' + card.id);
        row.querySelector('.people').textContent = translate(lang, 'boss.people.' + card.id);
        row.querySelector('.prize').textContent = translate(lang, 'boss.reward', { n: card.reward });
        text = '';
        if (card.beaten)
            text = translate(lang, 'boss.beaten');
        if (card.bestTime)
            text += ' · ' + translate(lang, 'boss.time', { s: card.bestTime.toFixed(1) });
        row.querySelector('.beaten').textContent = text;
        button = row.querySelector('button');
        button.dataset.value = card.id;
        button.disabled = !card.enabled || !card.unlocked;
        if (card.lockedReason === 'boss.locked_stage')
        {
            stage = translate(lang, 'stage.' + card.minStage);
            button.textContent = translate(lang, card.lockedReason, { stage });
        }
        else
            button.textContent = translate(lang, card.lockedReason ?? 'boss.fight');
    }
}

export function showFightResult(root, flow)
{
    let lang;
    let game;
    let time;

    ({ lang, game } = flow);
    root.querySelector('#boss-result [data-action="again"]').hidden = !!flow.hatch;
    root.querySelector('#boss-result [data-action="back"]').textContent =
        translate(lang, flow.hatch ? 'tut2.continue' : 'common.back');
    time = game.tick * game.params.rules.step;
    root.querySelector('#opponent').textContent = translate(lang, 'boss.' + game.id);
    root.querySelector('#verdict').textContent = translate(lang, game.state === 'victory' ? 'boss.victory' : 'boss.defeat');
    root.querySelector('#fight-time').textContent = translate(lang, 'boss.time', { s: time.toFixed(1) });
    root.querySelector('#prize').hidden = !flow.reward;
    root.querySelector('#prize span').textContent = translate(lang, 'boss.reward', { n: flow.reward });
}
