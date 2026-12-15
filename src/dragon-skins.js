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

export function dragonSkin(params)
{
    let stage;

    stage = params.dragonStage ?? DEFAULT_DRAGON_STAGE;
    if (stage === DEFAULT_DRAGON_STAGE)
        return (DRAGON_SKINS[params.skin] ?? DRAGON_STAGES[stage]);
    return (DRAGON_STAGES[stage]);
}
