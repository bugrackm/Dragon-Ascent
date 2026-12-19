import { DEFAULT_DRAGON_SKIN, DEFAULT_DRAGON_STAGE, DRAGON_SKINS, SPECIES } from './species.js';
import { stageAbilities, UPGRADES } from './evolution.js';
import { floorAtHeight } from './height.js';
import { LANGUAGES } from './i18n.js';

export const REFERENCE_FLOOR_GAP = 120;
const default_gap = 150;

function introductionFloor(height, floor_gap, milestone_every)
{
  let floor;

  floor = floorAtHeight(height, floor_gap);
  if (floor % milestone_every === 0)
    floor++;
  return (floor);
}

function introductionRules(floor_gap, rules)
{
  return ({
    movingFirst: introductionFloor(rules.movingHeight, floor_gap, rules.milestoneEvery),
    springFirst: introductionFloor(rules.springHeight, floor_gap, rules.milestoneEvery),
    crumblingFirst: introductionFloor(rules.crumblingHeight, floor_gap, rules.milestoneEvery),
    vanishingFirst: introductionFloor(rules.vanishingHeight, floor_gap, rules.milestoneEvery),
  });
}

const tuning = {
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
  zoneOffset: 0,      // bolge: 0–15, rounded
  zoneSpeed: 1,       // bolgehiz: 1–50
  floorGap: default_gap, // kat: 60–200
  startWidth: 240,    // genis0: 80–540
  endWidth: 90,      // genis1: 80–540
  scroll0: 34,        // kayma0: 0–500
  scrollSpeeds: Object.freeze([60, 83, 113, 139, 161, 188, 210, 233]), // kayma: stage speeds, each 0–500
  boost: Object.freeze([1500, 1.1]), // sicrama: speed 300–3000, duration 0.1–3
  pickupEvery: 4800 / default_gap, // pickup: 1–400 default-gap floors, rounded
  pickupKind: null,   // pk: boost, magnet, wings, dash or fire
  magnetTime: UPGRADES.magnetTime.values[0], // miknatis: 1–30 s
  dashSpeed: 1250,   // atilma: 600–2500
  wingLaunch: 2100,   // kanat: 800–3000
  fireTime: 4,       // ates: 1–15 s
  startItem: null,   // esya: wings, dash or fire
  enemies: true,      // dusman: 0 or 1
  coinChance: 0.35,   // coin: 0–1
  chainMinFloors: 2,   // zincir: 1–5
  seed: null,         // seed: any string, including the empty string
  skin: DEFAULT_DRAGON_SKIN,
  power: null,
  crumbleFactor: 1,
  fallGravityFactor: 1,
  accelFactor: 1,
  dashRechargeFactor: 1,
  hatch: null,        // yumurta: hatch preview
  species: 'zeryn',   // soy: playable species
  dragonStage: DEFAULT_DRAGON_STAGE,
  lang: null,         // dil: tr or en
  tutorial: false,    // egitim: 1
  intro: false,       // giris: 1
  resetSave: false,   // sifirla: 1
  debug: false,       // debug: 0 or 1
  rules: Object.freeze({
    width: 540,
    minViewHeight: 960,
    playerWidth: 34,
    playerHeight: 40,
    apexBand: 260,
    maxVerticalSpeed: 3000,
    step: 1 / 120,
    maxFrameDt: 0.1,
    maxDpr: 2,
    baseClearance: 20,
    widthHeights: Object.freeze([REFERENCE_FLOOR_GAP, 3600, 24000, 42000, 66000]),
    widthProgress: Object.freeze([0, 0, 100 / 150, 140 / 150, 1]),
    firstGapHeight: 720,
    jumpTravelFraction: 0.88,
    movingHeight: 1920,
    consecutiveMovingHeight: 12000,
    movingShare: 0.30,
    movingWidth: 0.85,
    railSpeedFraction: 0.6,
    railAmplitude: Object.freeze([50, 110]),
    railPeriod: Object.freeze([2.8, 2.2]),
    difficultyPeakHeight: 24000,
    springHeight: 2400,
    springSpacingHeight: 1200,
    springChance: 0.1,
    crumblingHeight: 3600,
    vanishingHeight: 6120,
    sideShare: 0.12,
    sideGap: 40,
    sideMinWidth: 56,
    milestoneEvery: 50,
    milestoneScales: 2,
    chainLinksPerScale: 5,
    coinSize: 12,
    coinHeight: 30,
    boostSize: 28,
    pickupHeight: 30,
    pickupJitter: 0.3,
    itemSlots: 2,
    itemCoins: 3,
    magnetRadius: UPGRADES.magnetRadius.values[0],
    magnetSpeed: 1100,
    dashTime: 0.2,
    wingImmunity: 0.6,
    fireAura: 18,
    enemyFirstHeight: 4800,
    enemyPeakHeight: 30000,
    enemyRollHeight: REFERENCE_FLOOR_GAP / 0.18, // mean height per spawn opportunity at peak difficulty
    enemySpacingHeight: 360,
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
    scrollStartHeight: 600,
    scrollStartTime: 3,
    scrollEaseTime: 1,
    hurryTime: 1.2,
    scrollHeights: Object.freeze([3000, 6000, 12000, 18000, 24000, 36000, 48000, 60000]),
    fireWarningStartTime: 0.9,
    fireWarningFullTime: 0.25,
    fireWarningDanger: 0.6,
    fireWarningDecay: 4,
    retryDelay: 0.4,
    bigJumpHeight: 360,
    popTime: 0.65,
    trailSamples: 2,
    trailSampleSteps: 3,
    debugFrames: 120,
  }),
};

function resolveParams(params, upgrades)
{
  let clearance;
  let min_base;
  let abilities;
  let radius;

  // One extra gravity step covers semi-implicit Euler's loss of height.
  clearance = params.floorGap + params.rules.baseClearance;
  min_base = Math.ceil(Math.sqrt(2 * params.gravity * clearance) + params.gravity * params.rules.step);
  params.jumpBase = Math.max(params.jumpBase, min_base);
  params.jumpMax = Math.max(params.jumpMax, params.jumpBase);
  if (params.dragonStage === 3)
    params.power = SPECIES[params.species].power;
  if (params.power === 'stoneScale')
    params.crumbleFactor = 1.6;
  else if (params.power === 'glide')
    params.fallGravityFactor = 0.8;
  else if (params.power === 'stormDash')
  {
    params.accelFactor = 1.25;
    params.dashRechargeFactor = 1.3;
  }
  abilities = stageAbilities(params.dragonStage);
  params.wingLaunch *= abilities.wingLaunch;
  params.dashSpeed *= abilities.dashSpeed;
  radius = UPGRADES.magnetRadius.values[upgrades?.magnetRadius] ?? params.rules.magnetRadius;
  params.rules = Object.freeze({
    ...params.rules,
    ...introductionRules(params.floorGap, params.rules),
    fireAura: params.rules.fireAura * abilities.fireAura,
    magnetRadius: radius,
  });
  return (params);
}

export const DEFAULTS = Object.freeze(resolveParams({ ...tuning }));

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
  bolge: ['zoneOffset', 0, 15],
  bolgehiz: ['zoneSpeed', 1, 50],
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
  zincir: ['chainMinFloors', 1, 5],
};

export const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

export function wingThreshold(p)
{
  if (p.jumpMax <= p.jumpBase || p.k === 0)
    return (Infinity);
  return (p.jumpBase / p.k);
}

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

export function parseParams(search_string = '', save)
{
  let lang;
  let stage;
  let species;
  const query = new URLSearchParams(search_string);
  const params = { ...tuning };

  params.magnetTime = UPGRADES.magnetTime.values[save?.upgrades?.magnetTime] ?? tuning.magnetTime;
  species = query.get('yumurta');
  if (SPECIES[species]?.playable && SPECIES[species].warden)
    params.hatch = species;
  species = query.get('soy');
  if (SPECIES[species]?.playable)
    params.species = species;
  else if (save?.dragon?.selected)
    params.species = save.dragon.selected;
  params.dragonStage = save?.dragons?.[params.species]?.stage ?? DEFAULT_DRAGON_STAGE;
  for (const [key, [name, min, max]] of Object.entries(numbers)) {
    const value = readNumber(query.get(key));
    if (Number.isFinite(value)) params[name] = clamp(value, min, max);
  }
  for (const [key, name] of [['duvar', 'walls'], ['debug', 'debug'], ['dusman', 'enemies']]) {
    const value = readNumber(query.get(key));
    if (Number.isFinite(value)) params[name] = Math.round(clamp(value, 0, 1)) === 1;
  }
  const skin = query.get('skin');
  if (Object.hasOwn(DRAGON_SKINS, skin))
    params.skin = skin;
  stage = query.get('evre');
  if (/^[0-3]$/.test(stage))
    params.dragonStage = Number(stage);
  lang = query.get('dil');
  if (LANGUAGES.includes(lang))
    params.lang = lang;
  params.zoneOffset = Math.round(params.zoneOffset);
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
  params.tutorial = query.get('egitim') === '1';
  params.intro = query.get('giris') === '1';
  params.resetSave = query.get('sifirla') === '1';

  return (resolveParams(params, save?.upgrades));
}

export function tuningEntries(params) {
  const keys = [
    ...Object.entries(numbers).map(([key, [name]]) => [key, name]),
    ['duvar', 'walls'], ['kayma', 'scrollSpeeds'], ['sicrama', 'boost'],
    ['skin', 'skin'], ['soy', 'species'], ['yumurta', 'hatch'], ['evre', 'dragonStage'], ['pk', 'pickupKind'], ['esya', 'startItem'],
    ['dusman', 'enemies'], ['seed', 'seed'],
    ['dil', 'lang'], ['debug', 'debug'],
  ];
  const format = (value) => typeof value === 'boolean' ? String(Number(value)) : value?.toString() ?? 'auto';
  return keys.map(([key, name]) => ({
    key,
    value: format(params[name]),
    changed: format(params[name]) !== format(DEFAULTS[name]),
  }));
}
