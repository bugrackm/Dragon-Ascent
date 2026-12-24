export const DEFAULT_MIN_INTERVAL = 40; // ms
export const FIRE_ORB_VARIANT = 'C';

// Momentary LU relative to the loudest reward, with the allowed deviation.
export const LEVEL_CLASSES = Object.freeze({
  small: Object.freeze({ offset: -12, tolerance: 2 }),
  medium: Object.freeze({ offset: -8, tolerance: 2 }),
  reward: Object.freeze({ offset: -1, tolerance: 1 }),
  danger: Object.freeze({ offset: -4, tolerance: 2 }),
  ui: Object.freeze({ offset: -10, tolerance: 2 }),
});

function sound(priority, level_class, send, gains, options = {})
{
  let selected;

  selected = options.defaultVariant ?? 'B';
  return (Object.freeze({
    priority,
    class: level_class,
    send,
    variants: Object.freeze(gains),
    defaultVariant: selected,
    gainDb: gains[selected],
    minInterval: DEFAULT_MIN_INTERVAL,
    maxVoices: 2,
    loop: false,
    ...options,
  }));
}

export const CATALOG = Object.freeze({
  jump: sound(0, 'small', 0, { A: 33, B: 14.6, C: 14.5, D: 10, E: 15.5, F: 12.3 },
    { defaultVariant: 'D', maxVoices: 1 }),
  jump_big: sound(1, 'medium', 0.25,
    { A: 17.7, B: 12.4, C: 12.6, D: 11.4, E: 11.5, F: 11.2, G: 8, H: 6.5, I: 5.9 },
    { defaultVariant: 'H' }),
  chain_link: sound(1, 'small', 0.12, { A: 16.6 }, { defaultVariant: 'A', maxVoices: 1 }),
  chain_end: sound(2, 'reward', 0.24, { A: 15.8 }, { defaultVariant: 'A', maxVoices: 1 }),
  wall_kick: sound(1, 'small', 0.05, { A: 16, B: 10.2, C: 7, D: 8.2, E: 7.3, F: 5.8 },
    { defaultVariant: 'D', minInterval: 120 }),
  spring: sound(1, 'medium', 0.14, { A: 14, B: 6.5 }),
  coin: sound(1, 'small', 0.1, { A: 11.5, B: 12.7, C: 15.5 }),
  crumble: sound(1, 'small', 0.07, { A: 21, B: 11 }),
  vanish_warn: sound(0, 'small', 0.18, { A: 36, B: 15.6 }, { maxVoices: 1 }),
  pickup: sound(2, 'medium', 0.3, { A: 14.5, B: 11.7, C: 11.7 }),
  boost: sound(2, 'reward', 0.15, { A: 27 },
    { defaultVariant: 'A', minInterval: 120, maxVoices: 1, duck: [0.22, 1050] }),
  wings: sound(2, 'medium', 0.14, { A: 16, B: 11.8, C: 6.6, D: 5.5, E: 4.7 },
    { defaultVariant: 'D', maxVoices: 1 }),
  dash: sound(2, 'medium', 0.08, { A: 27, B: 11.4 }, { maxVoices: 1 }),
  fire_start: sound(2, 'medium', 0.04, { A: 5.7 }, { defaultVariant: 'A', maxVoices: 1 }),
  fire_breath: sound(2, 'medium', 0.04, { A: 19, B: 13.4, C: 15.9 },
    { defaultVariant: FIRE_ORB_VARIANT, maxVoices: 1, loop: true }),
  fire_end: sound(1, 'small', 0.04, { A: 15 }, { defaultVariant: 'A', maxVoices: 1 }),
  enemy_bump: sound(2, 'medium', 0.1, { A: 18, B: 9.5 }),
  milestone: sound(3, 'reward', 0.35, { A: 13.5, B: 13.1, C: 13.1 },
    { minInterval: 150, maxVoices: 1, duck: [0.32, 850] }),
  zone_enter: sound(3, 'reward', 0.38, { A: 12.2 },
    { defaultVariant: 'A', minInterval: 150, maxVoices: 1, duck: [0.25, 1100] }),
  escape: sound(2, 'medium', 0.16, { A: 12 }, { defaultVariant: 'A', maxVoices: 1 }),
  speed_up: sound(2, 'danger', 0.2, { A: 22, B: 8.3 }, { minInterval: 100, maxVoices: 1 }),
  danger: sound(3, 'danger', 0, { A: 11.5, B: 14.8 }, { maxVoices: 1, loop: true }),
  death: sound(3, 'danger', 0.3, { A: 14, B: 7.9, C: 6.2 },
    { minInterval: 150, maxVoices: 1 }),
  ui_tap: sound(0, 'ui', 0, { A: 32, B: 17.3 }, { maxVoices: 1 }),
  ui_start: sound(2, 'ui', 0.23, { A: 15, B: 10.6 }, { maxVoices: 1 }),
  talk_blip: sound(0, 'ui', 0, { A: 14 }, { defaultVariant: 'A' }),
});
