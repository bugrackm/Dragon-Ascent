import { DRAGON_FOOT_SPAN_EMERALD, DRAGON_FRAMES_EMERALD } from './dragon-frames-emerald.js';

export const DEFAULT_DRAGON_SKIN = 'emerald';
export const DRAGON_SKINS = Object.freeze({
    __proto__: null,
    [DEFAULT_DRAGON_SKIN]: Object.freeze({
        atlas: 'assets/dragon/emerald.png',
        frames: DRAGON_FRAMES_EMERALD,
        foot_span: DRAGON_FOOT_SPAN_EMERALD,
        draw_scale: 1.15,
    }),
});
