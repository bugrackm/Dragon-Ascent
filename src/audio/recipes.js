import { minor, pentatonic } from './scale.js';

const filter = (type, f0, f1 = f0, q = 0.8) => ({ type, f0, f1, q });
const lowpass = (f0, f1, q) => filter('lowpass', f0, f1, q);
const bandpass = (f0, f1, q) => filter('bandpass', f0, f1, q);
const highpass = (f0) => filter('highpass', f0);
const tone = (wave, f0, f1, dur, gain, options) =>
  ({ kind: 'tone', wave, f0, f1, start: 0, dur, gain, ...options });
const noise = (filter, dur, gain, options) =>
  ({ kind: 'noise', filter, start: 0, dur, gain, ...options });

function limit(value, min, max, fallback = min) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function arpeggio(notes, dur, gain) {
  return notes.map((hz, index) => tone('triangle', hz, hz, dur, gain, { start: index * 0.055 }));
}

function rumble(gain, transient) {
  return [
    noise(lowpass(1800, 200), 0.22, gain),
    noise(bandpass(3000, 2200, 1.3), 0.035, transient, { attack: 0.002 }),
  ];
}

const recipes = {
  jump({ speed }) {
    const s = limit(speed, 0, 1);
    return [
      noise(bandpass(500 + 1500 * s, 2000 + 6000 * s, 1.2), 0.12 + 0.08 * s,
        0.055 + 0.02 * s, { attack: 0.02 }),
      tone('sine', 105 + 55 * s, 160 + 75 * s, 0.085 + 0.035 * s, 0.024, { attack: 0.012 }),
    ];
  },

  jump_big({ floorsGained }) {
    const size = (limit(floorsGained, 2, 5) - 2) / 3;
    const hz = 110 + 55 * size;
    return [
      noise(bandpass(600, 4000 + 1600 * size, 1.05), 0.4 + 0.12 * size,
        0.26 + 0.10 * size, { attack: 0.10 }),
      tone('sawtooth', hz, hz * 2, 0.35 + 0.13 * size, 0.09 + 0.05 * size,
        { attack: 0.065, filter: lowpass(850, 2600, 0.9) }),
      noise(highpass(6000), 0.15, 0.075 + 0.035 * size, { start: 0.12 + 0.08 * size }),
    ];
  },

  wall_kick({ speed }) {
    const s = limit(speed, 0, 1);
    const low = 240 + 40 * s;
    const high = low * 3;
    return [
      tone('sine', low, high, 0.15, 0.17),
      tone('triangle', low * 2, high * 2, 0.115, 0.055),
      noise(bandpass(2300, 3200, 1.5), 0.035, 0.13, { attack: 0.002 }),
    ];
  },

  spring() {
    return [tone('sine', 420, 670, 0.3, 0.23, {
      pitchDip: { at: 0.08, hz: 150 },
      lfo: { target: 'detune', rate: 18, depth: 25 },
    })];
  },

  coin({ streak }) {
    const degree = Math.floor(limit(streak, 1, 8)) - 1;
    const bell = pentatonic(degree);
    const chime = pentatonic(degree + 1);
    return [
      tone('square', bell, bell, 0.07, 0.09, { filter: lowpass(2500) }),
      tone('sine', chime, chime, 0.14, 0.15, { start: 0.05 }),
      tone('sine', 118, 76, 0.045, 0.046),
    ];
  },

  crumble: () => rumble(0.31, 0.14),
  vanish_warn: () => [tone('triangle', 1568, 1330, 0.048, 0.026)],

  pickup() {
    return [
      ...arpeggio([pentatonic(0), pentatonic(2), pentatonic(4)], 0.17, 0.13),
      noise(highpass(6000), 0.13, 0.085, { start: 0.11 }),
    ];
  },

  boost() {
    return [
      noise(lowpass(380, 7200, 0.9), 1.2, 0.37, { attack: 0.48 }),
      tone('sawtooth', 110, 440, 1.16, 0.23, { attack: 0.40, filter: lowpass(650, 4400) }),
      tone('sine', 55, 110, 1.0, 0.24, { attack: 0.28 }),
    ];
  },

  wings() {
    return [
      noise(bandpass(800, 2200, 0.9), 0.19, 0.16, { attack: 0.035 }),
      noise(bandpass(950, 2800, 1), 0.22, 0.18, { attack: 0.04, start: 0.16 }),
      tone('sine', 220, 440, 0.29, 0.10, { attack: 0.04, start: 0.09 }),
    ];
  },

  enemy_bump() {
    return [tone('sine', 120, 40, 0.25, 0.52), ...rumble(0.45, 0.22)];
  },

  milestone({ floor }) {
    const roots = [0, 2, 3];
    const root = roots[Math.floor(limit(floor, 0, Number.MAX_SAFE_INTEGER) / 50) % roots.length];
    const chord = [minor(root), minor(root + 2), minor(root + 4)];
    return [
      ...arpeggio(chord, 0.19, 0.16),
      tone('sawtooth', chord[0], chord[0], 0.82, 0.19,
        { start: 0.165, attack: 0.035, hold: 0.24, filter: lowpass(4500, 900), detune: 6 }),
      ...chord.map((hz) => tone('sine', hz, hz, 0.78, 0.08, { start: 0.165, attack: 0.025, hold: 0.24 })),
      tone('sine', 109, 53, 0.22, 0.23, { start: 0.165 }),
    ];
  },

  speed_up() {
    return [
      noise(bandpass(800, 6000, 1.1), 0.68, 0.30, { attack: 0.35 }),
      tone('triangle', 220, 440, 0.48, 0.17, { attack: 0.115, start: 0.19 }),
    ];
  },

  danger({ danger }) {
    const level = limit(danger, 0, 1, 1);
    return [
      tone('sawtooth', 55, 55, 1, 0.10 * level, { filter: lowpass(260) }),
      tone('sawtooth', 55.6, 55.6, 1, 0.08 * level, { filter: lowpass(260) }),
      tone('sawtooth', 82.4, 82.4, 1, 0.07 * level, { filter: lowpass(260) }),
    ];
  },

  death() {
    return [
      noise(lowpass(2500, 60), 1.4, 0.50, { attack: 0.025 }),
      tone('sine', 90, 25, 1.0, 0.52, { attack: 0.015 }),
      tone('sawtooth', minor(-7), minor(-21), 1.2, 0.31, { attack: 0.045, filter: lowpass(3000, 130) }),
    ];
  },

  ui_tap() {
    return [
      tone('square', minor(0), minor(0), 0.025, 0.03, { filter: lowpass(2200) }),
      tone('sine', minor(2), minor(2), 0.06, 0.05, { start: 0.014 }),
    ];
  },

  ui_start: () => arpeggio([minor(0), minor(2), minor(4)], 0.11, 0.12),

  glide() {
    return [noise(bandpass(1150, 1150, 0.85), 2, 0.19, {
      lfo: { target: 'cutoff', rate: 0.46, depth: 460 },
    })];
  },

  fire_breath() {
    return [
      noise(bandpass(1650, 1650, 0.95), 2, 0.45, { crackle: true }),
      tone('sine', 58, 58, 2, 0.12),
    ];
  },
};

export function recipe(name, state) {
  return Object.hasOwn(recipes, name) ? recipes[name](state ?? {}) : [];
}
