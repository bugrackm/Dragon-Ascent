import { DEFAULTS, clamp } from '../params.js';
import { stepPlayer } from '../physics.js';
import { nextRandom } from '../rng.js';
import { platformRange, VANISH_CYCLE } from './platforms.js';

export function nextIntroduction(floor, rules = DEFAULTS.rules) {
  if (floor < rules.movingFirst) return { type: 'moving', floor: rules.movingFirst };
  if (floor < rules.springFirst) return { type: 'spring', floor: rules.springFirst };
  if (floor < rules.crumblingFirst) return { type: 'crumbling', floor: rules.crumblingFirst };
  if (floor < rules.vanishingFirst) return { type: 'vanishing', floor: rules.vanishingFirst };
  return null;
}

export function schedulePickup(rng, after, p) {
  const roll = nextRandom(rng);
  const spread = p.rules.pickupJitter;
  const minInterval = Math.ceil(p.pickupEvery * (1 - spread));
  const maxInterval = Math.floor(p.pickupEvery * (1 + spread));
  const interval = minInterval + Math.floor(roll.value * (maxInterval - minInterval + 1));
  return { index: after + interval, rng: roll.state };
}

export function baseJumpTravel(p) {
  // Measure the horizontal distance available on a base jump in open space.
  const probeParams = { ...p, walls: false, rules: { ...p.rules, width: 10_000 } };
  const target = { x: 0, y: -p.floorGap, width: probeParams.rules.width };
  let player = { x: 0, y: 0, vx: 0, vy: -p.jumpBase, boostLeft: 0 };
  for (;;) {
    const step = stepPlayer(player, { right: true }, [target], probeParams, p.rules.step);
    if (step.events.landing) return step.events.landingX;
    player = step.player;
  }
}

export function backboneWidth(index, p) {
  const { widthFloors, widthProgress } = p.rules;
  for (let i = 1; i < widthFloors.length; i++) {
    if (index <= widthFloors[i]) {
      const t = (index - widthFloors[i - 1]) / (widthFloors[i] - widthFloors[i - 1]);
      const progress = widthProgress[i - 1] + (widthProgress[i] - widthProgress[i - 1]) * t;
      return p.startWidth + (p.endWidth - p.startWidth) * progress;
    }
  }
  return p.endWidth;
}

function chooseBackbone(index, previous, lastSpring, movingRoll, springRoll, difficulty, rules) {
  const rest = index % rules.milestoneEvery === 0;
  if (rest || index === rules.crumblingFirst || index === rules.vanishingFirst) return 'solid';
  if (index === rules.movingFirst) return 'moving';
  const movingAllowed = index >= rules.consecutiveMovingFirst || previous.type !== 'moving';
  if (index !== rules.springFirst && movingAllowed && movingRoll < rules.movingShare * difficulty) return 'moving';
  if (index >= rules.springFirst && index - lastSpring >= rules.springInterval
      && (index + 1) % rules.milestoneEvery !== 0 && previous.amplitude !== rules.railAmplitude[1]
      && (index === rules.springFirst || springRoll < rules.springChance)) return 'spring';
  return 'solid';
}

// Work with the entire swept rail. Its near edge must clear the previous
// rail, and the two farthest positions must still be within jump travel.
function placementRanges(previous, width, amplitude, gap, reach, nextWidth, separate, p) {
  const world = p.rules.width;
  const span = width + 2 * amplitude;
  const prior = platformRange(previous);
  const farGap = reach - 2 * (amplitude + (previous.amplitude ?? 0));
  const directions = separate
    ? [[prior.left - span - farGap, prior.left - span - gap],
      [prior.right + gap, prior.right + farGap]]
    : [[prior.left + 2 * (previous.amplitude ?? 0) - width - reach,
      prior.right - 2 * (previous.amplitude ?? 0) - 2 * amplitude + reach]];
  // Reserve room on at least one side for the next ordinary slab. This also
  // keeps floor five and the exits from rest stops from blocking the next hop.
  const reserve = nextWidth + gap;
  const rooms = [[0, world - span - reserve], [reserve, world - span]];
  const ranges = [];
  for (const [lo, hi] of directions) {
    for (const [roomLo, roomHi] of rooms) {
      const min = Math.max(lo, roomLo);
      const max = Math.min(hi, roomHi);
      if (min <= max) ranges.push([min, max]);
    }
  }
  return ranges;
}

function placeBackbone(slab, previous, travel, difficulty, roll, p) {
  const { rules } = p;
  // The first four wide slabs lead gently toward one wall. Floor five then
  // leaves room for the first compulsory crossing in the opposite direction.
  if (slab.index < rules.firstGapFloor - 1) {
    const center = (rules.width - slab.width) / 2;
    const sign = slab.index === 1 ? (roll() < 0.5 ? -1 : 1)
      : Math.sign(previous.x + previous.width / 2 - rules.width / 2);
    slab.x = center + sign * center * slab.index / (rules.firstGapFloor - 1);
    return;
  }
  const reach = travel * rules.jumpTravelFraction;
  const gap = Math.min(rules.playerWidth, reach);
  const nextWidth = backboneWidth(slab.index + 1, p);
  const separate = slab.index >= rules.firstGapFloor && !previous.milestone;
  const moving = slab.type === 'moving';
  const [minA, maxA] = rules.railAmplitude;
  // Two consecutive moving slabs share the far-gap budget (two rail diameters).
  const railBudget = slab.width + nextWidth + gap <= rules.width ? (reach - gap) / 4 : Infinity;
  const desired = moving ? Math.min(minA + (maxA - minA) * difficulty,
    (rules.width - slab.width) / 2, railBudget) : 0;
  const rangesAt = (a) => placementRanges(previous, slab.width, a, gap, reach, nextWidth, separate, p);
  let amplitude = desired;
  let ranges = rangesAt(amplitude);
  if (!ranges.length && moving && rangesAt(0).length) {
    // A shorter rail can fit near a wall, or next to another moving rail.
    let lo = 0;
    let hi = Math.min(desired, (reach - gap) / 2);
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (rangesAt(mid).length) lo = mid;
      else hi = mid;
    }
    amplitude = lo;
    ranges = rangesAt(amplitude);
  }
  if (!ranges.length) {
    // Extra-wide URL slabs can physically fill the tower. Keep their requested
    // widths and put them against a wall when a separated pair cannot fit.
    const room = rules.width - slab.width - 2 * amplitude;
    const prior = platformRange(previous);
    const priorTravel = 2 * (previous.amplitude ?? 0);
    const towardRight = previous.x + previous.width / 2 < rules.width / 2;
    const x = clamp(towardRight ? prior.right - priorTravel - 2 * amplitude + reach
      : prior.left + priorTravel - slab.width - reach, 0, room);
    ranges = [[x, x]];
  }
  if (slab.index === rules.firstGapFloor - 1 && ranges.length > 1) {
    const midpoint = previous.x + previous.width / 2;
    ranges = [midpoint < rules.width / 2 ? ranges[0] : ranges.at(-1)];
  }
  const [lo, hi] = ranges[Math.floor(roll() * ranges.length)];
  slab.x = lo + (hi - lo) * roll() + amplitude;
  if (moving) {
    const [slow, fast] = rules.railPeriod;
    slab.amplitude = amplitude;
    slab.period = Math.max(slow + (fast - slow) * difficulty,
      2 * Math.PI * amplitude / (rules.railSpeedFraction * p.maxSpeed));
    slab.phase = roll() * 2 * Math.PI;
  }
}

function makeSide(backbone, width, type, roll, phase, p) {
  const { left, right } = platformRange(backbone);
  const { sideGap, sideMinWidth } = p.rules;
  const leftRoom = left - sideGap;
  const rightRoom = p.rules.width - right - sideGap;
  const canUseLeft = leftRoom >= sideMinWidth - 1e-9;
  const canUseRight = rightRoom >= sideMinWidth - 1e-9;
  if (!canUseLeft && !canUseRight) return null;

  const useLeft = canUseLeft && (!canUseRight || roll < 0.5);
  width = Math.min(width, useLeft ? leftRoom : rightRoom);
  const slack = (useLeft ? leftRoom : rightRoom) - width;
  const x = (useLeft ? 0 : right + sideGap) + phase * slack;
  const side = { type, x, width, index: backbone.index, y: backbone.y, backbone: false };
  if (type === 'vanishing') side.phase = phase * VANISH_CYCLE;
  return side;
}

function placeItems(platform, hasCoin, hasBoost, p) {
  const { width, y } = platform;
  const { coinHeight, coinSize, boostHeight, boostSize } = p.rules;
  if (hasCoin) platform.coin = { offset: width * (hasBoost ? 0.25 : 0.5), y: y - coinHeight, size: coinSize };
  if (hasBoost) platform.pickup = { offset: width * (hasCoin ? 0.75 : 0.5), y: y - boostHeight, size: boostSize };
}

export function generateFloor(previous, generation, travel, p) {
  let { rng, nextPickup, lastSpring } = generation;
  function roll() {
    const next = nextRandom(rng);
    rng = next.state;
    return next.value;
  }

  const index = previous.index + 1;
  const { rules } = p;
  const milestone = index % rules.milestoneEvery === 0;
  const peak = rules.difficultyPeak;
  const difficulty = clamp((index - rules.movingFirst) / (peak - rules.movingFirst), 0, 1);
  const type = chooseBackbone(index, previous, lastSpring, roll(), roll(), difficulty, rules);
  const width = backboneWidth(index, p);
  const introduction = index === rules.crumblingFirst || index === rules.vanishingFirst;
  const backbone = { type, x: 0, y: -index * p.floorGap, width, index, milestone, backbone: true };
  if (milestone) {
    backbone.width = rules.width;
  } else {
    if (type === 'moving') backbone.width *= rules.movingWidth;
    if (introduction) backbone.width = Math.min(width, rules.width - rules.sideGap - rules.sideMinWidth);
    placeBackbone(backbone, previous, travel, difficulty, roll, p);
  }

  let side = null;
  const chance = rules.sideShare * clamp((index - rules.crumblingFirst) / (peak - rules.crumblingFirst), 0, 1);
  if (introduction || (!milestone && roll() < chance)) {
    const sideType = index === rules.vanishingFirst || (index > rules.vanishingFirst && roll() < 0.5)
      ? 'vanishing' : 'crumbling';
    side = makeSide(backbone, width, sideType, roll(), roll(), p);
    if (side) placeItems(side, true, false, p);
  }

  const hasBoost = index === nextPickup;
  placeItems(backbone, roll() < p.coinChance, hasBoost, p);
  if (hasBoost) {
    const scheduled = schedulePickup(rng, index, p);
    rng = scheduled.rng;
    nextPickup = scheduled.index;
  }
  if (type === 'spring') lastSpring = index;
  return { backbone, side, generation: { rng, nextPickup, lastSpring } };
}
