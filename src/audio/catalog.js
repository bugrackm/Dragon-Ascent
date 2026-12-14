export const DEFAULT_MIN_INTERVAL = 40; // ms

// Momentary LU relative to the loudest reward, with the allowed deviation.
export const LEVEL_CLASSES = Object.freeze({
  small: Object.freeze({ offset: -12, tolerance: 2 }),
  medium: Object.freeze({ offset: -8, tolerance: 2 }),
  reward: Object.freeze({ offset: -1, tolerance: 1 }),
  danger: Object.freeze({ offset: -4, tolerance: 2 }),
  ui: Object.freeze({ offset: -10, tolerance: 2 }),
});

function sound(priority, level_class, gain_db, options = {})
{
  return (Object.freeze({
    priority,
    class: level_class,
    gainDb: gain_db,
    minInterval: DEFAULT_MIN_INTERVAL,
    maxVoices: 2,
    loop: false,
    ...options,
  }));
}

export const CATALOG = Object.freeze({
  jump: sound(0, 'small', 33, { maxVoices: 1 }),
  jump_big: sound(1, 'medium', 19),
  wall_kick: sound(1, 'small', 16, { minInterval: 120 }),
  spring: sound(1, 'medium', 14),
  coin: sound(1, 'small', 11.5),
  crumble: sound(1, 'small', 21),
  vanish_warn: sound(0, 'small', 36, { maxVoices: 1 }),
  pickup: sound(2, 'medium', 16),
  boost: sound(2, 'reward', 27, { minInterval: 120, maxVoices: 1, duck: [0.22, 1050] }),
  wings: sound(2, 'medium', 16.5, { maxVoices: 1 }),
  dash: sound(2, 'medium', 27, { maxVoices: 1 }),
  fire_breath: sound(2, 'medium', 19.5, { maxVoices: 1, loop: true }),
  enemy_bump: sound(2, 'medium', 18),
  milestone: sound(3, 'reward', 14, { minInterval: 150, maxVoices: 1, duck: [0.32, 850] }),
  speed_up: sound(2, 'danger', 23, { minInterval: 100, maxVoices: 1 }),
  danger: sound(3, 'danger', 11.5, { maxVoices: 1, loop: true }),
  death: sound(3, 'danger', 15, { minInterval: 150, maxVoices: 1, duck: [0.03, 1300] }),
  ui_tap: sound(0, 'ui', 32, { maxVoices: 1 }),
  ui_start: sound(2, 'ui', 15, { maxVoices: 1 }),
  talk_blip: sound(0, 'ui', 14),
});
