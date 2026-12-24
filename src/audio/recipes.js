import { minor, pentatonic } from './scale.js';

import { bandpass, bell, highpass, limit, lowpass, noise, tone } from './layers.js';
import { candidates } from './candidates.js';
import { variantFor, varyLayers } from './variants.js';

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
  // The big jump's little sibling: a soft wing flap and one quiet pluck. The note
  // climbs the pentatonic scale with takeoff speed (degrees -4 .. -1), so building
  // speed is audible and a full-speed jump leads into the big-jump run.
  jump({ speed }) {
    const s = limit(speed, 0, 1);
    const hz = pentatonic(Math.round(-4 + 3 * s));
    return [
      noise(lowpass(520 + 200 * s, 180, 0.7), 0.055, 0.05, { attack: 0.003 }),
      tone('triangle', hz, hz, 0.09, 0.032 + 0.012 * s, { start: 0.012, attack: 0.003 }),
      tone('sine', hz * 2, hz * 2, 0.045, 0.01, { start: 0.012, attack: 0.002 }),
    ];
  },

  // A dragon wing beat, then a quick rising pentatonic run: one plucked note per
  // floor gained (3-5), ending in a soft high ping.
  jump_big({ floorsGained }) {
    const notes = Math.min(5, Math.max(3, Math.round(limit(floorsGained, 2, 6))));
    const layers = [noise(lowpass(420, 140, 0.7), 0.1, 0.24, { attack: 0.004 })];
    let top = 0;
    for (let i = 0; i < notes; i++) {
      top = pentatonic(i - 1);
      const start = 0.035 + i * 0.048;
      layers.push(tone('triangle', top, top, 0.13, 0.075, { start, attack: 0.003 }));
      layers.push(tone('sine', top * 2, top * 2, 0.06, 0.022, { start, attack: 0.002 }));
    }
    layers.push(tone('sine', top * 2, top * 2, 0.2, 0.028, { start: 0.035 + notes * 0.048, attack: 0.004 }));
    return layers;
  },

  chain_link({ links })
  {
    let hz;

    hz = pentatonic(Math.floor(limit(links, 1, 20, 1)) - 5);
    return ([
      tone('triangle', hz, hz, 0.12, 0.12, { attack: 0.004 }),
      tone('sine', hz * 2, hz * 2, 0.09, 0.027, { start: 0.012, attack: 0.008 }),
    ]);
  },

  chain_end({ links, record })
  {
    let tier;
    let accent;
    let layers;
    let top;

    tier = 0;
    if (links >= 10)
      tier = 2;
    else if (links >= 5)
      tier = 1;
    if (record)
      tier++;
    accent = 0.18 + tier * 0.012;
    top = pentatonic(5 + tier);
    layers = [
      bell(pentatonic(1), 0, 0.2, accent, 2, 0.26),
      bell(top, 0.14, 0.28 + tier * 0.05, accent, 2, 0.25),
      tone('triangle', top / 2, top / 2, 0.28, 0.15, { start: 0.14, attack: 0.065, hold: 0.065 }),
    ];
    if (tier > 0)
      layers.push(bell(pentatonic(3), 0.07, 0.22, accent * 0.7, 2, 0.25));
    return (layers);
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

  pickup()
  {
    return ([
      ...arpeggio([pentatonic(0), pentatonic(2), pentatonic(4)], 0.17, 0.13),
      noise(highpass(6000), 0.13, 0.04, { start: 0.11, attack: 0.02 }),
    ]);
  },

  // The dragon takes off: wing beats that speed up, under a climbing pentatonic run
  // (the jump family's pluck), topped with a soft two-note chime.
  boost() {
    const beats = [0, 0.15, 0.28, 0.39, 0.485, 0.565, 0.635, 0.695];
    const layers = beats.map((start, i) =>
      noise(lowpass(500, 160, 0.7), 0.07, 0.12 + 0.014 * i, { start, attack: 0.004 }));
    for (let i = 0; i < 8; i++) {
      const hz = pentatonic(i - 2);
      const start = 0.05 + i * 0.11;
      layers.push(tone('triangle', hz, hz, 0.14, 0.06 + 0.006 * i, { start, attack: 0.003 }));
      layers.push(tone('sine', hz * 2, hz * 2, 0.06, 0.018, { start, attack: 0.002 }));
    }
    layers.push(tone('sine', pentatonic(7), pentatonic(7), 0.45, 0.05, { start: 0.92, attack: 0.004 }));
    layers.push(tone('sine', pentatonic(9), pentatonic(9), 0.4, 0.03, { start: 0.95, attack: 0.004 }));
    return layers;
  },

  wings() {
    return [
      noise(bandpass(800, 2200, 0.9), 0.19, 0.16, { attack: 0.035 }),
      noise(bandpass(950, 2800, 1), 0.22, 0.18, { attack: 0.04, start: 0.16 }),
      tone('sine', 220, 440, 0.29, 0.10, { attack: 0.04, start: 0.09 }),
    ];
  },

  dash()
  {
    let hz;

    hz = pentatonic(-1);
    return ([
      noise(bandpass(350, 1700, 0.9), 0.17, 0.16, { attack: 0.02 }),
      noise(bandpass(1200, 3400, 1.2), 0.12, 0.07, { attack: 0.03, start: 0.04 }),
      tone('triangle', hz, hz, 0.12, 0.07, { start: 0.15, attack: 0.004 }),
      tone('sine', hz * 2, hz * 2, 0.06, 0.02, { start: 0.15, attack: 0.002 }),
    ]);
  },

  enemy_bump()
  {
    return ([tone('sine', 520, 270, 0.25, 0.52), ...rumble(0.45, 0.22)]);
  },

  milestone({ floor }) {
    const roots = [0, 2, 3];
    const root = roots[Math.floor(limit(floor, 0, Number.MAX_SAFE_INTEGER) / 50) % roots.length];
    const bell = pentatonic(root - 5);
    const partials = [
      { ratio: 1, dur: 1.8, gain: 0.25 },
      { ratio: 2.03, dur: 1.25, gain: 0.13 },
      { ratio: 2.76, dur: 0.82, gain: 0.085 },
      { ratio: 5.4, dur: 0.46, gain: 0.038 },
    ];
    return [
      ...partials.map(({ ratio, dur, gain }) => tone('sine', bell * ratio, bell * ratio, dur, gain,
        { attack: 0.003, instrument: 'tower_bell', partialRatio: ratio })),
      tone('triangle', pentatonic(root + 5), pentatonic(root + 5), 0.16, 0.075,
        { start: 0.12, instrument: 'bell_flourish' }),
      tone('triangle', pentatonic(root + 7), pentatonic(root + 7), 0.19, 0.09,
        { start: 0.22, instrument: 'bell_flourish' }),
    ];
  },

  // A gate opens onto a new sky: a gust swells, then an open chord rises one step higher in every zone.
  zone_enter({ zone })
  {
    let root;
    let notes;
    let layers;
    let i;
    let hz;

    root = Math.floor(limit(zone, 1, Number.MAX_SAFE_INTEGER) - 1) % 7 % 5 - 5;
    notes = [root, root + 3, root + 5, root + 8];
    layers = [
      noise({ ...bandpass(420, 700, 0.7), peak: { at: 0.34, hz: 2100 } }, 0.95, 0.16,
        { attack: 0.3, role: 'gust' }),
      tone('triangle', pentatonic(root) / 2, pentatonic(root) / 2, 1.1, 0.12, { start: 0.2, attack: 0.09, hold: 0.3 }),
    ];
    for (i = 0; i < notes.length; i++)
    {
      hz = pentatonic(notes[i]);
      layers.push(bell(hz, 0.22 + i * 0.085, 0.75 + i * 0.1, 0.17, 2, 0.28));
    }
    return (layers);
  },

  // Out of the Kor's reach: a whoosh off the wings and two plucked notes that jump up with relief.
  escape()
  {
    return ([
      noise({ ...bandpass(620, 1500, 0.8), peak: { at: 0.09, hz: 2700 } }, 0.3, 0.2, { attack: 0.03, role: 'whoosh' }),
      tone('triangle', pentatonic(2), pentatonic(2), 0.12, 0.15, { start: 0.09, attack: 0.004 }),
      tone('triangle', pentatonic(6), pentatonic(6), 0.22, 0.16, { start: 0.18, attack: 0.004 }),
      tone('sine', pentatonic(6) * 2, pentatonic(6) * 2, 0.14, 0.03, { start: 0.19, attack: 0.006 }),
    ]);
  },

  // "HURRY UP!": two war-drum hits, then a rising pentatonic call that ends on a
  // quick repeated top note.
  speed_up() {
    const drum = (start, f0, f1) => [
      tone('sine', f0, f1, 0.22, 0.4, { start, attack: 0.002 }),
      noise(bandpass(1800, 900, 1.2), 0.03, 0.08, { start, attack: 0.001 }),
    ];
    const call = [[1, 0.34], [2, 0.42], [4, 0.5], [4, 0.62], [4, 0.7], [4, 0.78]];
    return [
      ...drum(0, 170, 70),
      ...drum(0.16, 190, 80),
      ...call.flatMap(([degree, start], i) => {
        const hz = pentatonic(degree);
        const gain = i < 3 ? 0.09 : 0.06;
        return [
          tone('triangle', hz, hz, i < 3 ? 0.12 : 0.09, gain, { start, attack: 0.003 }),
          tone('sine', hz * 2, hz * 2, 0.06, 0.025, { start, attack: 0.002 }),
        ];
      }),
    ];
  },

  danger({ danger }) {
    const level = limit(danger, 0, 1, 1);
    const emberLevel = Math.max(0, (level - 0.55) / 0.45);
    return [
      noise(lowpass(230 + 90 * level, 330 + 70 * level, 0.65), 2, 0.035 + 0.045 * level,
        { lfo: { target: 'gain', rate: 0.14 + 0.08 * level, depth: 0.012 }, role: 'fire_bed' }),
      tone('sine', 372, 288, 2, 0.13 + 0.055 * level, {
        filter: lowpass(1100),
        rhythm: { type: 'heartbeat', bpm: 70 + 80 * level, secondBeat: 0.16 },
        role: 'heartbeat',
      }),
      noise(highpass(3200), 2, 0.014 * emberLevel, {
        rhythm: { type: 'crackle', minInterval: 0.26, maxInterval: 0.7 },
        role: 'embers',
      }),
    ];
  },

  death() {
    const notes = [pentatonic(0), pentatonic(-1), pentatonic(-2)];
    return [
      noise({ ...lowpass(260, 230, 0.7), peak: { at: 0.055, hz: 1050 } }, 0.28, 0.24,
        { attack: 0.022, role: 'ignition' }),
      ...notes.flatMap((hz, index) => [
        tone('sine', hz, hz, 0.3, 0.16, {
          start: 0.12 + index * 0.16, attack: 0.003, instrument: 'wood', note: index,
        }),
        tone('sine', hz * 3.2, hz * 3.2, 0.09, 0.032, {
          start: 0.12 + index * 0.16, attack: 0.002, instrument: 'wood_partial', note: index,
        }),
      ]),
      tone('sine', pentatonic(-7), pentatonic(-7), 0.48, 0.17,
        { start: 0.62, attack: 0.018, instrument: 'settle' }),
    ];
  },

  ui_tap() {
    return [
      tone('square', minor(0), minor(0), 0.025, 0.03, { filter: lowpass(2200) }),
      tone('sine', minor(2), minor(2), 0.06, 0.05, { start: 0.014 }),
    ];
  },

  ui_start: () => arpeggio([minor(0), minor(2), minor(4)], 0.11, 0.12),

  talk_blip({ pitch })
  {
    let hz;

    hz = 560 * limit(pitch, 0.9, 1.12, 1);
    return ([tone('triangle', hz, hz, 0.05, 0.108, { attack: 0.005, hold: 0.021 })]);
  },

  fire_start()
  {
    return ([
      noise({ ...bandpass(340, 500, 0.8), peak: { at: 0.092, hz: 2150 } }, 0.32, 0.31,
        { attack: 0.068, hold: 0.04, linear: true, role: 'ignition' }),
      noise(lowpass(750, 245, 0.9), 0.36, 0.26,
        { start: 0.026, attack: 0.074, hold: 0.039, linear: true, role: 'ignition_roar' }),
    ]);
  },

  fire_end()
  {
    return ([
      noise(bandpass(1150, 390, 0.85), 0.115, 0.22,
        { attack: 0.012, hold: 0.009, linear: true, role: 'extinguish' }),
    ]);
  },

  fire_breath() {
    return [
      noise(lowpass(260, 420, 0.65), 2, 0.105, {
        lfo: { target: 'gain', rate: 0.18, depth: 0.035 }, role: 'flame_rumble',
      }),
      noise(highpass(3600), 2, 0.018, {
        rhythm: { type: 'crackle', minInterval: 0.06, maxInterval: 0.14 }, role: 'soft_crackle',
      }),
      noise({ ...lowpass(300, 260, 0.75), peak: { at: 0.08, hz: 1150 } }, 0.34, 0.15,
        { attack: 0.035, once: true, role: 'ignition' }),
    ];
  },
};

export function recipe(name, state = {}, variant = state?.variant)
{
  let choice, layers;

  if (!Object.hasOwn(recipes, name))
    return ([]);
  choice = variantFor(name, variant);
  if (choice === 'A')
    layers = recipes[name](state ?? {});
  else
  {
    layers = candidates[name](state ?? {}, choice);
    for (const layer of layers)
    {
      if (!layer.fm && layer.kind !== 'pluck' && !layer.rhythm)
        layer.linear = true;
    }
  }
  varyLayers(layers, state?.variation);
  return (layers);
}
