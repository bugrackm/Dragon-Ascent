export const DEFAULT_MIN_INTERVAL = 40; // ms

function sound(priority, options = {}) {
  return Object.freeze({
    priority,
    minInterval: DEFAULT_MIN_INTERVAL,
    maxVoices: 2,
    loop: false,
    ...options,
  });
}

export const CATALOG = Object.freeze({
  jump: sound(0, { maxVoices: 1 }),
  jump_big: sound(1),
  wall_kick: sound(1, { minInterval: 120 }),
  spring: sound(1),
  coin: sound(1),
  crumble: sound(1),
  vanish_warn: sound(0, { maxVoices: 1 }),
  pickup: sound(2),
  boost: sound(2, { minInterval: 120, maxVoices: 1, duck: [0.22, 1050] }),
  wings: sound(2, { maxVoices: 1 }),
  glide: sound(1, { maxVoices: 1, loop: true }),
  fire_breath: sound(2, { maxVoices: 1, loop: true }),
  enemy_bump: sound(2),
  milestone: sound(3, { minInterval: 150, maxVoices: 1, duck: [0.32, 850] }),
  speed_up: sound(2, { minInterval: 100, maxVoices: 1 }),
  danger: sound(3, { maxVoices: 1, loop: true }),
  death: sound(3, { minInterval: 150, maxVoices: 1, duck: [0.03, 1300] }),
  ui_tap: sound(0, { maxVoices: 1 }),
  ui_start: sound(2, { maxVoices: 1 }),
});
