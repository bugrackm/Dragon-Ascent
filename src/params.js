export const DEFAULTS = Object.freeze({
  gravity: 3400,       // g: 1200–6000
  jumpBase: 1020,      // taban: 400–2300, raised if the next floor needs more clearance
  jumpMax: 1900,       // tavan: 400–2800, at least jumpBase
  k: 3.4,              // katsayi: 0–12
  maxSpeed: 560,       // hiz: 100–1000
  accel: 1500,         // ivme: 100–5000
  turnBoost: 2200,     // donus: 0–6000
  decel: 1800,         // fren: 0–5000
  walls: true,         // duvar: 0 or 1
  wallBounce: 0.9,     // sekme: 0–1 (share of speed kept when bouncing off a wall)
  wallLock: 0.18,      // sekmekilit: 0–0.5 s, input toward the wall just hit is ignored
  floorGap: 120,      // kat: 60–200
  startWidth: 260,    // genis0: 80–540
  endWidth: 150,      // genis1: 80–540
  scroll0: 45,        // kayma0: 0–500
  scrollSpeeds: Object.freeze([70, 95, 125, 160]), // kayma: four speeds, each 0–500
  boost: Object.freeze([1500, 1.1]), // sicrama: speed 300–3000, duration 0.1–3
  pickupEvery: 40,    // pickup: 1–400 floors, rounded
  coinChance: 0.35,   // coin: 0–1
  seed: null,         // seed: any string, including the empty string
  debug: false,       // debug: 0 or 1
  rules: Object.freeze({
    width: 540,
    minViewHeight: 960,
    playerWidth: 34,
    playerHeight: 40,
    maxVerticalSpeed: 3000,
    step: 1 / 120,
    maxFrameDt: 0.1,
    maxDpr: 2,
    baseClearance: 20,
    widthEndFloor: 300,
    milestoneEvery: 50,
    coinSize: 12,
    coinHeight: 30,
    boostSize: 28,
    boostHeight: 34,
    pickupJitter: 0.3,
    floorsAhead: 5,
    floorsBehind: 2,
    groundScreenFraction: 0.82,
    followScreenFraction: 0.35,
    scrollStartFloor: 5,
    scrollStartTime: 3,
    scrollEaseTime: 1,
    scrollFloors: Object.freeze([25, 100, 200, 300]),
    fireHeight: 20,
    retryDelay: 0.4,
    bigJumpFloors: 3,
    popTime: 0.65,
    trailSpeedFraction: 0.7,
    trailSamples: 5,
    trailSampleSteps: 3,
    debugFrames: 120,
  }),
});

const numbers = {
  g: ['gravity', 1200, 6000],
  taban: ['jumpBase', 400, 2300],
  tavan: ['jumpMax', 400, 2800],
  katsayi: ['k', 0, 12],
  hiz: ['maxSpeed', 100, 1000],
  ivme: ['accel', 100, 5000],
  donus: ['turnBoost', 0, 6000],
  fren: ['decel', 0, 5000],
  sekme: ['wallBounce', 0, 1],
  sekmekilit: ['wallLock', 0, 0.5],
  kat: ['floorGap', 60, 200],
  genis0: ['startWidth', 80, DEFAULTS.rules.width],
  genis1: ['endWidth', 80, DEFAULTS.rules.width],
  kayma0: ['scroll0', 0, 500],
  pickup: ['pickupEvery', 1, 400],
  coin: ['coinChance', 0, 1],
};

export const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

function readNumber(value) {
  return value === null || value.trim() === '' ? NaN : Number(value);
}

function readList(query, key, limits, defaults) {
  const parts = query.get(key)?.split(',');
  if (parts?.length !== limits.length) return defaults;

  return limits.map(([min, max], index) => {
    const value = readNumber(parts[index]);
    return Number.isFinite(value) ? clamp(value, min, max) : defaults[index];
  });
}

export function parseParams(searchString = '') {
  const query = new URLSearchParams(searchString);
  const params = { ...DEFAULTS };

  for (const [key, [name, min, max]] of Object.entries(numbers)) {
    const value = readNumber(query.get(key));
    if (Number.isFinite(value)) params[name] = clamp(value, min, max);
  }
  for (const [key, name] of [['duvar', 'walls'], ['debug', 'debug']]) {
    const value = readNumber(query.get(key));
    if (Number.isFinite(value)) params[name] = Math.round(clamp(value, 0, 1)) === 1;
  }
  params.pickupEvery = Math.round(params.pickupEvery);
  params.scrollSpeeds = readList(query, 'kayma', DEFAULTS.scrollSpeeds.map(() => [0, 500]), DEFAULTS.scrollSpeeds);
  params.boost = readList(query, 'sicrama', [[300, DEFAULTS.rules.maxVerticalSpeed], [0.1, 3]], DEFAULTS.boost);
  params.seed = query.get('seed');

  // One extra gravity step covers semi-implicit Euler's loss of height.
  const clearance = params.floorGap + params.rules.baseClearance;
  const minBase = Math.ceil(Math.sqrt(2 * params.gravity * clearance) + params.gravity * params.rules.step);
  params.jumpBase = Math.max(params.jumpBase, minBase);
  params.jumpMax = Math.max(params.jumpMax, params.jumpBase);

  return params;
}

export function tuningEntries(params) {
  const keys = [
    ...Object.entries(numbers).map(([key, [name]]) => [key, name]),
    ['duvar', 'walls'], ['kayma', 'scrollSpeeds'], ['sicrama', 'boost'],
    ['seed', 'seed'], ['debug', 'debug'],
  ];
  const format = (value) => typeof value === 'boolean' ? String(Number(value)) : value?.toString() ?? 'auto';
  return keys.map(([key, name]) => ({
    key,
    value: format(params[name]),
    changed: format(params[name]) !== format(DEFAULTS[name]),
  }));
}
