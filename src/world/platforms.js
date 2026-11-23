const TAU = 2 * Math.PI;

export const CRUMBLE_DELAY = 0.12;
export const CRUMBLE_FALL = 0.28;
export const VANISH_SOLID = 1.8;
export const VANISH_WARNING = 0.6;
export const VANISH_CYCLE = VANISH_SOLID + VANISH_WARNING + 1;
export const SPRING_ANIMATION = 0.18;

export function platformX(platform, time) {
  if (platform.type !== 'moving') return platform.x;
  const { amplitude, period, phase } = platform;
  return platform.x + amplitude * Math.sin(TAU * time / period + phase);
}

export function platformRange(platform) {
  const amplitude = platform.amplitude ?? 0;
  return { left: platform.x - amplitude, right: platform.x + platform.width + amplitude };
}

export function platformState(platform, time) {
  if (platform.type === 'vanishing') {
    const elapsed = (time + platform.phase) % VANISH_CYCLE;
    if (elapsed >= VANISH_SOLID + VANISH_WARNING) return 'gone';
    if (elapsed >= VANISH_SOLID) return 'warning';
  }
  if (platform.type === 'crumbling' && platform.landedAt !== undefined) {
    if (time >= platform.landedAt + CRUMBLE_DELAY + CRUMBLE_FALL) return 'gone';
    if (time >= platform.landedAt + CRUMBLE_DELAY) return 'falling';
    return 'shaking';
  }
  return 'solid';
}

export function isLandable(platform, time) {
  const state = platformState(platform, time);
  return state !== 'gone' && state !== 'falling';
}

export function landingSpeed(platform, speed, jumpBase) {
  return platform.type === 'spring' ? Math.max(speed * 1.35, jumpBase * 1.9) : speed;
}

export function recordLanding(platform, time) {
  if (platform.type === 'spring' || (platform.type === 'crumbling' && platform.landedAt === undefined)) {
    return { ...platform, landedAt: time };
  }
  return platform;
}
