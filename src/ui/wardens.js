import { counter } from './count-up.js';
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
        scale = Math.min(ctx.canvas.width / frame.w, ctx.canvas.height / frame.h);
        // Every Warden stands on the floor of its arena.
        drawFrame(ctx, atlas, frame, (ctx.canvas.width - frame.w * scale) / 2, ctx.canvas.height - frame.h * scale,
            frame.w * scale, frame.h * scale);
    }
}

function showChip(chip, value, label)
{
    chip.textContent = value;
    chip.setAttribute('aria-label', label);
}

function showCard(row, card, lang)
{
    let button;
    let chip;
    let seconds;
    let stage;

    row.querySelector('h3').textContent = translate(lang, 'boss.' + card.id);
    row.querySelector('.people').textContent = translate(lang, 'boss.people.' + card.id);
    showChip(row.querySelector('.prize'), String(card.reward), translate(lang, 'boss.reward', { n: card.reward }));
    chip = row.querySelector('.time');
    chip.hidden = !card.bestTime;
    if (card.bestTime)
    {
        seconds = { s: card.bestTime.toFixed(1) };
        showChip(chip, translate(lang, 'boss.seconds', seconds), translate(lang, 'boss.time', seconds));
    }
    chip = row.querySelector('.beaten');
    chip.hidden = !card.beaten;
    chip.textContent = translate(lang, 'boss.beaten');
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

export async function showWardens(root, save, lang)
{
    let cards;
    let template;
    let is_new;
    let i;

    cards = root.querySelector('#cards');
    is_new = !cards.children.length;
    if (is_new)
    {
        template = root.querySelector('#warden-card');
        for (i = 0; i < WARDENS.length; i++)
            cards.append(template.content.cloneNode(true));
    }
    for (i = 0; i < WARDENS.length; i++)
        showCard(cards.children[i], wardenCard(save.progress, WARDENS[i].id, selectedStage(save)), lang);
    // The boss art is large; the cards are usable before their portraits arrive.
    if (is_new)
        portraits(cards, await loadBossArt());
}

export function showFightResult(root, flow, motion, rows)
{
    let lang;
    let game;
    let time;
    let back;

    ({ lang, game } = flow);
    root.querySelector('#boss-result [data-action="again"]').hidden = !!flow.hatch;
    back = root.querySelector('#boss-result [data-action="back"]');
    back.textContent = translate(lang, flow.hatch ? 'tut2.continue' : 'common.back');
    // Here the button leads on to the egg, so it must not carry the back arrow.
    back.dataset.onward = String(!!flow.hatch);
    root.querySelector('#opponent').textContent = translate(lang, 'boss.' + game.id);
    root.querySelector('#verdict').textContent = translate(lang, game.state === 'victory' ? 'boss.victory' : 'boss.defeat');
    root.querySelector('#time-record').hidden = !flow.newTime;
    root.querySelector('#prize').hidden = !flow.reward;
    time = game.tick * game.params.rules.step;
    rows.push(counter(root.querySelector('#fight-time'), lang, 'boss.time', time, motion.count));
    if (flow.reward)
        rows.push(counter(root.querySelector('#prize span'), lang, 'boss.reward', flow.reward, motion.earned));
}
