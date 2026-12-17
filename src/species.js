import { DRAGON_FOOT_SPAN_EMERALD, DRAGON_FRAMES_EMERALD } from './dragon-frames-emerald.js';
import { DRAGON_FOOT_SPAN_EMERALD_0, DRAGON_FRAMES_EMERALD_0 } from './dragon-frames-emerald-0.js';
import { DRAGON_FOOT_SPAN_EMERALD_1, DRAGON_FRAMES_EMERALD_1 } from './dragon-frames-emerald-1.js';
import { DRAGON_FOOT_SPAN_EMERALD_2, DRAGON_FRAMES_EMERALD_2 } from './dragon-frames-emerald-2.js';

export const DEFAULT_DRAGON_SKIN = 'emerald';
export const DEFAULT_DRAGON_STAGE = 3;
export const DRAGON_SKINS = Object.freeze({
    __proto__: null,
    [DEFAULT_DRAGON_SKIN]: Object.freeze({
        atlas: 'assets/dragon/emerald.png',
        frames: DRAGON_FRAMES_EMERALD,
        foot_span: DRAGON_FOOT_SPAN_EMERALD,
        draw_scale: 1.15,
    }),
});

export const DRAGON_STAGES = Object.freeze([
    Object.freeze({
        atlas: 'assets/dragon/emerald-0.png',
        frames: DRAGON_FRAMES_EMERALD_0,
        foot_span: DRAGON_FOOT_SPAN_EMERALD_0,
        draw_scale: 0.78,
    }),
    Object.freeze({
        atlas: 'assets/dragon/emerald-1.png',
        frames: DRAGON_FRAMES_EMERALD_1,
        foot_span: DRAGON_FOOT_SPAN_EMERALD_1,
        draw_scale: 1,
    }),
    Object.freeze({
        atlas: 'assets/dragon/emerald-2.png',
        frames: DRAGON_FRAMES_EMERALD_2,
        foot_span: DRAGON_FOOT_SPAN_EMERALD_2,
        draw_scale: 1.11,
    }),
    DRAGON_SKINS[DEFAULT_DRAGON_SKIN],
]);

const slate = Object.freeze([
    { from: 65, to: 190, rgb: [95, 113, 132] },
    { from: 12, to: 40, rgb: [184, 115, 51] },
    { from: 40, to: 65, rgb: [217, 164, 65] },
]);

function placeholderStages(palette)
{
    let stages;
    let stage;

    stages = [];
    for (stage of DRAGON_STAGES)
        stages.push(Object.freeze({ ...stage, palette }));
    return (Object.freeze(stages));
}

function species(id, warden, playable, power, egg, stages = DRAGON_STAGES)
{
    return (Object.freeze({
        id, nameKey: id + '.name', warden, playable, power, stages,
        portrait: './assets/zeryn/portrait-',
        egg: Object.freeze(egg),
    }));
}

export const SPECIES = Object.freeze({
    __proto__: null,
    zeryn: species('zeryn', null, true, null, ['#216042', '#91dc73', '#ffd36a']),
    orhun: species('orhun', 'meander', true, 'stoneScale', ['#263341', '#8498ac', '#d9a441'], placeholderStages(slate)),
    sema: species('sema', 'sailwing', false, null, ['#364867', '#b1def2', '#ffefbd']),
    bora: species('bora', 'thunderanvil', false, null, ['#352e53', '#988ec9', '#ffce59']),
});

export function selectedStage(save)
{
    return (save.dragons[save.dragon.selected].stage);
}

export function available(save, id)
{
    return (id === 'zeryn' || !!SPECIES[id]?.playable && save.dragons[id].unlocked);
}
