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
  startWidth: 240,    // genis0: 80–540
  endWidth: 90,      // genis1: 80–540
  scroll0: 45,        // kayma0: 0–500
  scrollSpeeds: Object.freeze([80, 110, 150, 185, 215, 250, 280, 310]), // kayma: stage speeds, each 0–500
  boost: Object.freeze([1500, 1.1]), // sicrama: speed 300–3000, duration 0.1–3
  pickupEvery: 40,    // pickup: 1–400 floors, rounded
  pickupKind: null,   // pk: boost, magnet, wings, dash or fire
  magnetTime: 6,     // miknatis: 1–30 s
  dashSpeed: 1250,   // atilma: 600–2500
  wingLaunch: 2100,   // kanat: 800–3000
  fireTime: 4,       // ates: 1–15 s
  startItem: null,   // esya: wings, dash or fire
  enemies: true,      // dusman: 0 or 1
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
    widthFloors: Object.freeze([1, 150, 300, 500]),
    widthProgress: Object.freeze([0, 100 / 150, 140 / 150, 1]),
    firstGapFloor: 6,
    jumpTravelFraction: 0.88,
    movingFirst: 16,
    consecutiveMovingFirst: 100,
    movingShare: 0.30,
    movingWidth: 0.85,
    railSpeedFraction: 0.6,
    railAmplitude: Object.freeze([50, 110]),
    railPeriod: Object.freeze([2.8, 2.2]),
    difficultyPeak: 200,
    springFirst: 20,
    springInterval: 10,
    springChance: 0.1,
    crumblingFirst: 30,
    vanishingFirst: 51,
    sideShare: 0.12,
    sideGap: 40,
    sideMinWidth: 56,
    milestoneEvery: 50,
    coinSize: 12,
    coinHeight: 30,
    boostSize: 28,
    pickupHeight: 30,
    pickupJitter: 0.3,
    itemCoins: 3,
    magnetRadius: 260,
    magnetSpeed: 1100,
    dashTime: 0.2,
    wingImmunity: 0.6,
    fireAura: 18,
    enemyFirst: 40,
    enemyPeak: 250,
    enemyChance: 0.18,
    enemySpacing: 3,
    enemyRestClearance: 2,
    flyerWidth: 44,
    flyerHeight: 30,
    flyerSpeed: Object.freeze([120, 220]),
    bobberRadius: 18,
    bobberAmplitude: 18,
    bobberPeriod: 1.8,
    bobberClearance: 60,
    enemyKnockX: 380,
    enemyKnockY: 500,
    enemyImmunity: 1,
    enemyCoins: 2,
    floorsAhead: 5,
    floorsBehind: 2,
    groundScreenFraction: 0.82,
    followScreenFraction: 0.35,
    scrollStartFloor: 5,
    scrollStartTime: 3,
    scrollEaseTime: 1,
    hurryTime: 1.2,
    scrollFloors: Object.freeze([25, 50, 100, 150, 200, 300, 400, 500]),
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

const numbers = 
{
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
  miknatis: ['magnetTime', 1, 30],
  atilma: ['dashSpeed', 600, 2500],
  kanat: ['wingLaunch', 800, DEFAULTS.rules.maxVerticalSpeed],
  ates: ['fireTime', 1, 15],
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
  for (const [key, name] of [['duvar', 'walls'], ['debug', 'debug'], ['dusman', 'enemies']]) {
    const value = readNumber(query.get(key));
    if (Number.isFinite(value)) params[name] = Math.round(clamp(value, 0, 1)) === 1;
  }
  params.pickupEvery = Math.round(params.pickupEvery);
  const pickupKind = query.get('pk');
  const item_kinds = ['wings', 'dash', 'fire'];
  if (pickupKind === 'boost' || pickupKind === 'magnet' || item_kinds.includes(pickupKind))
    params.pickupKind = pickupKind;
  const startItem = query.get('esya');
  if (item_kinds.includes(startItem))
    params.startItem = startItem;
  if (query.get('kayma')?.split(',').length === 4) {
    // Older playtest links specified speeds only at 25, 100, 200 and 300.
    const legacy = readList(query, 'kayma', Array(4).fill([0, 500]), [70, 95, 125, 160]);
    params.scrollSpeeds = [0, 0, 1, 1, 2, 3, 3, 3].map((i) => legacy[i]);
  } else {
    params.scrollSpeeds = readList(query, 'kayma', DEFAULTS.scrollSpeeds.map(() => [0, 500]), DEFAULTS.scrollSpeeds);
  }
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
    ['pk', 'pickupKind'], ['esya', 'startItem'], ['dusman', 'enemies'], ['seed', 'seed'], ['debug', 'debug'],
  ];
  const format = (value) => typeof value === 'boolean' ? String(Number(value)) : value?.toString() ?? 'auto';
  return keys.map(([key, name]) => ({
    key,
    value: format(params[name]),
    changed: format(params[name]) !== format(DEFAULTS[name]),
  }));
}
