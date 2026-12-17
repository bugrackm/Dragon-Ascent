import { DRAGON_FOOT_SPAN_EMERALD, DRAGON_FRAMES_EMERALD } from './dragon-frames-emerald.js';
import { DRAGON_FOOT_SPAN_EMERALD_0, DRAGON_FRAMES_EMERALD_0 } from './dragon-frames-emerald-0.js';
import { DRAGON_FOOT_SPAN_EMERALD_1, DRAGON_FRAMES_EMERALD_1 } from './dragon-frames-emerald-1.js';
import { DRAGON_FOOT_SPAN_EMERALD_2, DRAGON_FRAMES_EMERALD_2 } from './dragon-frames-emerald-2.js';
import { DRAGON_FOOT_SPAN_ORHUN_0, DRAGON_FRAMES_ORHUN_0 } from './dragon-frames-orhun-0.js';
import { DRAGON_FOOT_SPAN_ORHUN_1, DRAGON_FRAMES_ORHUN_1 } from './dragon-frames-orhun-1.js';
import { DRAGON_FOOT_SPAN_ORHUN_2, DRAGON_FRAMES_ORHUN_2 } from './dragon-frames-orhun-2.js';
import { DRAGON_FOOT_SPAN_ORHUN_3, DRAGON_FRAMES_ORHUN_3 } from './dragon-frames-orhun-3.js';
import { DRAGON_FOOT_SPAN_SEMA_0, DRAGON_FRAMES_SEMA_0 } from './dragon-frames-sema-0.js';
import { DRAGON_FOOT_SPAN_SEMA_1, DRAGON_FRAMES_SEMA_1 } from './dragon-frames-sema-1.js';
import { DRAGON_FOOT_SPAN_SEMA_2, DRAGON_FRAMES_SEMA_2 } from './dragon-frames-sema-2.js';
import { DRAGON_FOOT_SPAN_SEMA_3, DRAGON_FRAMES_SEMA_3 } from './dragon-frames-sema-3.js';
import { DRAGON_FOOT_SPAN_BORA_0, DRAGON_FRAMES_BORA_0 } from './dragon-frames-bora-0.js';
import { DRAGON_FOOT_SPAN_BORA_1, DRAGON_FRAMES_BORA_1 } from './dragon-frames-bora-1.js';
import { DRAGON_FOOT_SPAN_BORA_2, DRAGON_FRAMES_BORA_2 } from './dragon-frames-bora-2.js';
import { DRAGON_FOOT_SPAN_BORA_3, DRAGON_FRAMES_BORA_3 } from './dragon-frames-bora-3.js';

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

function paintedStage(id, index, frames, foot_span)
{
    return (Object.freeze({
        atlas: 'assets/dragon/' + id + '-' + index + '.png',
        frames, foot_span, draw_scale: DRAGON_STAGES[index].draw_scale,
    }));
}

const ORHUN_STAGES = Object.freeze([
    paintedStage('orhun', 0, DRAGON_FRAMES_ORHUN_0, DRAGON_FOOT_SPAN_ORHUN_0),
    paintedStage('orhun', 1, DRAGON_FRAMES_ORHUN_1, DRAGON_FOOT_SPAN_ORHUN_1),
    paintedStage('orhun', 2, DRAGON_FRAMES_ORHUN_2, DRAGON_FOOT_SPAN_ORHUN_2),
    paintedStage('orhun', 3, DRAGON_FRAMES_ORHUN_3, DRAGON_FOOT_SPAN_ORHUN_3),
]);

const SEMA_STAGES = Object.freeze([
    paintedStage('sema', 0, DRAGON_FRAMES_SEMA_0, DRAGON_FOOT_SPAN_SEMA_0),
    paintedStage('sema', 1, DRAGON_FRAMES_SEMA_1, DRAGON_FOOT_SPAN_SEMA_1),
    paintedStage('sema', 2, DRAGON_FRAMES_SEMA_2, DRAGON_FOOT_SPAN_SEMA_2),
    paintedStage('sema', 3, DRAGON_FRAMES_SEMA_3, DRAGON_FOOT_SPAN_SEMA_3),
]);

const BORA_STAGES = Object.freeze([
    paintedStage('bora', 0, DRAGON_FRAMES_BORA_0, DRAGON_FOOT_SPAN_BORA_0),
    paintedStage('bora', 1, DRAGON_FRAMES_BORA_1, DRAGON_FOOT_SPAN_BORA_1),
    paintedStage('bora', 2, DRAGON_FRAMES_BORA_2, DRAGON_FOOT_SPAN_BORA_2),
    paintedStage('bora', 3, DRAGON_FRAMES_BORA_3, DRAGON_FOOT_SPAN_BORA_3),
]);

function species(id, warden, playable, power, art = {})
{
    return (Object.freeze({
        id, nameKey: id + '.name', warden, playable, power,
        stages: art.stages ?? DRAGON_STAGES,
        portrait: art.portrait ?? './assets/zeryn/portrait-',
        hatch: art.hatch,
    }));
}

// Seam, halo and flash colours of the hatching scene; also the fallback for species without hatch art.
export const EMBER_LIGHT = Object.freeze({
    shadow: '#ff8a00',
    seam: '#ff971b',
    core: '#fff6bc',
    halo: ['#ffc567', '#ffa632a8', '#ff8a1200'],
    flash: ['#fffdea', '#ffe79b'],
    ray: '#ffecac',
    spark: '#fff6bf',
});

export const SPECIES = Object.freeze({
    __proto__: null,
    zeryn: species('zeryn', null, true, null),
    orhun: species('orhun', 'meander', true, 'stoneScale', {
        stages: ORHUN_STAGES,
        portrait: './assets/orhun/portrait-',
        hatch: Object.freeze({
            egg: 'assets/hatch/orhun-egg.webp',
            hatched: 'assets/hatch/orhun-hatched.webp',
            light: EMBER_LIGHT,
        }),
    }),
    sema: species('sema', 'sailwing', true, 'glide', {
        stages: SEMA_STAGES,
        portrait: './assets/sema/portrait-',
        hatch: Object.freeze({
            egg: 'assets/hatch/sema-egg.webp',
            hatched: 'assets/hatch/sema-hatched.webp',
            light: Object.freeze({
                shadow: '#5fc8ff',
                seam: '#8fd9ff',
                core: '#f4fcff',
                halo: ['#bfe9ff', '#8fd3ffa8', '#7ccfff00'],
                flash: ['#ffffff', '#dff4ff'],
                ray: '#e8f7ff',
                spark: '#ffffff',
            }),
        }),
    }),
    bora: species('bora', 'thunderanvil', true, 'stormDash', {
        stages: BORA_STAGES,
        portrait: './assets/bora/portrait-',
        hatch: Object.freeze({
            egg: 'assets/hatch/bora-egg.webp',
            hatched: 'assets/hatch/bora-hatched.webp',
            light: Object.freeze({
                shadow: '#00c8ff',
                seam: '#2ee0ff',
                core: '#eaffff',
                halo: ['#6fe8ff', '#21c4ffa8', '#00b4ff00'],
                flash: ['#f4ffff', '#b8f6ff'],
                ray: '#c8f8ff',
                spark: '#e6ffff',
            }),
        }),
    }),
});

export function selectedStage(save)
{
    return (save.dragons[save.dragon.selected].stage);
}

export function available(save, id)
{
    return (id === 'zeryn' || !!SPECIES[id]?.playable && save.dragons[id].unlocked);
}
