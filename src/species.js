import { DRAGON_FOOT_SPAN_EMERALD, DRAGON_FRAMES_EMERALD } from './dragon-frames-emerald.js';
import { DRAGON_FOOT_SPAN_EMERALD_0, DRAGON_FRAMES_EMERALD_0 } from './dragon-frames-emerald-0.js';
import { DRAGON_FOOT_SPAN_EMERALD_1, DRAGON_FRAMES_EMERALD_1 } from './dragon-frames-emerald-1.js';
import { DRAGON_FOOT_SPAN_EMERALD_2, DRAGON_FRAMES_EMERALD_2 } from './dragon-frames-emerald-2.js';
import { DRAGON_FOOT_SPAN_ORHUN_0, DRAGON_FRAMES_ORHUN_0 } from './dragon-frames-orhun-0.js';
import { DRAGON_FOOT_SPAN_ORHUN_1, DRAGON_FRAMES_ORHUN_1 } from './dragon-frames-orhun-1.js';
import { DRAGON_FOOT_SPAN_ORHUN_2, DRAGON_FRAMES_ORHUN_2 } from './dragon-frames-orhun-2.js';
import { DRAGON_FOOT_SPAN_ORHUN_3, DRAGON_FRAMES_ORHUN_3 } from './dragon-frames-orhun-3.js';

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

function orhunStage(index, frames, foot_span)
{
    return (Object.freeze({
        atlas: 'assets/dragon/orhun-' + index + '.png',
        frames, foot_span, draw_scale: DRAGON_STAGES[index].draw_scale,
    }));
}

const ORHUN_STAGES = Object.freeze([
    orhunStage(0, DRAGON_FRAMES_ORHUN_0, DRAGON_FOOT_SPAN_ORHUN_0),
    orhunStage(1, DRAGON_FRAMES_ORHUN_1, DRAGON_FOOT_SPAN_ORHUN_1),
    orhunStage(2, DRAGON_FRAMES_ORHUN_2, DRAGON_FOOT_SPAN_ORHUN_2),
    orhunStage(3, DRAGON_FRAMES_ORHUN_3, DRAGON_FOOT_SPAN_ORHUN_3),
]);

const cloud = Object.freeze([
    { from: 65, to: 190, rgb: [209, 235, 252], midpoint: 88 },
    { from: 12, to: 65, rgb: [72, 181, 246], accent: [245, 186, 56] },
]);

const storm = Object.freeze([
    { from: 65, to: 190, rgb: [42, 37, 111] },
    { from: 12, to: 65, rgb: [12, 234, 255], accent: [201, 149, 56] },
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

function species(id, warden, playable, power, art = {})
{
    return (Object.freeze({
        id, nameKey: id + '.name', warden, playable, power,
        stages: art.stages ?? DRAGON_STAGES,
        portrait: art.portrait ?? './assets/zeryn/portrait-',
        hatch: art.hatch,
    }));
}

export const SPECIES = Object.freeze({
    __proto__: null,
    zeryn: species('zeryn', null, true, null),
    orhun: species('orhun', 'meander', true, 'stoneScale', {
        stages: ORHUN_STAGES,
        portrait: './assets/orhun/portrait-',
        hatch: Object.freeze({
            egg: 'assets/hatch/orhun-egg.webp',
            hatched: 'assets/hatch/orhun-hatched.webp',
        }),
    }),
    sema: species('sema', 'sailwing', true, 'glide', { stages: placeholderStages(cloud) }),
    bora: species('bora', 'thunderanvil', true, 'stormDash', { stages: placeholderStages(storm) }),
});

export function selectedStage(save)
{
    return (save.dragons[save.dragon.selected].stage);
}

export function available(save, id)
{
    return (id === 'zeryn' || !!SPECIES[id]?.playable && save.dragons[id].unlocked);
}
