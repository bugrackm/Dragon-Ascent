import { floorAtHeight, stageAt } from '../height.js';
import { DEFAULTS, clamp } from '../params.js';
import { stepPlayer } from '../physics.js';
import { nextRandom } from '../rng.js';
import { createPickup, schedulePickup } from './pickups.js';
import { platformRange, VANISH_CYCLE } from './platforms.js';

export function nextIntroduction(floor, rules = DEFAULTS.rules) {
  if (floor < rules.movingFirst) return { type: 'moving', floor: rules.movingFirst };
  if (floor < rules.springFirst) return { type: 'spring', floor: rules.springFirst };
  if (floor < rules.crumblingFirst) return { type: 'crumbling', floor: rules.crumblingFirst };
  if (floor < rules.vanishingFirst) return { type: 'vanishing', floor: rules.vanishingFirst };
  return null;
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

export function backboneWidth(index, p)
{
  let height;
  let heights;
  let progress;
  let stage;
  let t;
  let fraction;

  height = index * p.floorGap;
  heights = p.rules.widthHeights;
  progress = p.rules.widthProgress;
  stage = stageAt(height, heights);
  if (stage < 0)
    return (p.startWidth);
  if (stage === heights.length - 1)
    return (p.endWidth);
  t = (height - heights[stage]) / (heights[stage + 1] - heights[stage]);
  fraction = progress[stage] + (progress[stage + 1] - progress[stage]) * t;
  return (p.startWidth + (p.endWidth - p.startWidth) * fraction);
}

function chooseBackbone(index, previous, last_spring, moving_roll, spring_roll, difficulty, p)
{
  let rules;
  let moving_allowed;

  rules = p.rules;
  if (index % rules.milestoneEvery === 0 || index === rules.crumblingFirst || index === rules.vanishingFirst)
    return ('solid');
  if (index === rules.movingFirst)
    return ('moving');
  moving_allowed = index * p.floorGap >= rules.consecutiveMovingHeight || previous.type !== 'moving';
  if (index !== rules.springFirst && moving_allowed && moving_roll < rules.movingShare * difficulty)
    return ('moving');
  if (index >= rules.springFirst && (index - last_spring) * p.floorGap >= rules.springSpacingHeight
      && (index + 1) % rules.milestoneEvery !== 0 && previous.amplitude !== rules.railAmplitude[1]
      && (index === rules.springFirst || spring_roll < rules.springChance))
    return ('spring');
  return ('solid');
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
  // keeps the exits from introductory slabs and rest stops open.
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

function placeBackbone(slab, previous, travel, difficulty, roll, p)
{
  let first_gap_floor;
  let gap;
  let separate;

  const { rules } = p;
  first_gap_floor = floorAtHeight(rules.firstGapHeight, p.floorGap);
  // Lead toward a wall to leave room for the first compulsory crossing.
  if (slab.index < first_gap_floor - 1)
  {
    const center = (rules.width - slab.width) / 2;
    const sign = slab.index === 1 ? (roll() < 0.5 ? -1 : 1)
      : Math.sign(previous.x + previous.width / 2 - rules.width / 2);
    slab.x = center + sign * center * slab.index / (first_gap_floor - 1);
    return;
  }
  const reach = travel * rules.jumpTravelFraction;
  gap = Math.min(rules.playerWidth, reach);
  // On a held base jump the far edge must still overlap the player's feet.
  if (slab.type !== 'moving' && previous.type !== 'moving')
    gap = Math.min(reach, Math.max(gap, travel - slab.width - rules.playerWidth / 2 + 1e-6));
  const nextWidth = backboneWidth(slab.index + 1, p);
  separate = slab.index >= first_gap_floor && !previous.milestone;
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
  if (slab.index === first_gap_floor - 1 && ranges.length > 1)
  {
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

function placeCoin(platform, hasPickup, p) {
  const { width, y } = platform;
  const { coinHeight, coinSize } = p.rules;
  platform.coin = { offset: width * (hasPickup ? 0.25 : 0.5), y: y - coinHeight, size: coinSize };
}

export function generateFloor(previous, generation, travel, p, seed)
{
  let height;
  let peak;
  let difficulty;
  let chance;
  let type;

  let { rng, nextPickup, lastSpring, deferredPickup } = generation;
  function roll() {
    const next = nextRandom(rng);
    rng = next.state;
    return next.value;
  }

  const index = previous.index + 1;
  const { rules } = p;
  const milestone = index % rules.milestoneEvery === 0;
  peak = rules.difficultyPeakHeight;
  height = index * p.floorGap;
  difficulty = clamp((height - rules.movingHeight) / (peak - rules.movingHeight), 0, 1);
  type = chooseBackbone(index, previous, lastSpring, roll(), roll(), difficulty, p);
  const width = backboneWidth(index, p);
  const introduction = index === rules.crumblingFirst || index === rules.vanishingFirst;
  const backbone = { type, x: 0, y: -height, width, index, milestone, backbone: true };
  if (milestone) {
    backbone.width = rules.width;
  } else {
    if (type === 'moving') backbone.width *= rules.movingWidth;
    if (introduction) backbone.width = Math.min(width, rules.width - rules.sideGap - rules.sideMinWidth);
    placeBackbone(backbone, previous, travel, difficulty, roll, p);
  }

  let side = null;
  chance = rules.sideShare * clamp((height - rules.crumblingHeight) / (peak - rules.crumblingHeight), 0, 1);
  if (introduction || (!milestone && roll() < chance)) {
    const sideType = index === rules.vanishingFirst || (index > rules.vanishingFirst && roll() < 0.5)
      ? 'vanishing' : 'crumbling';
    side = makeSide(backbone, width, sideType, roll(), roll(), p);
    if (side) placeCoin(side, false, p);
  }

  const pickupSlot = index === nextPickup;
  const hasPickup = !milestone && (pickupSlot || deferredPickup);
  const hasCoin = roll() < p.coinChance;
  if (hasCoin) placeCoin(backbone, hasPickup, p);
  if (hasPickup) backbone.pickup = createPickup(backbone, hasCoin, seed, p);
  // Defer a milestone pickup by one floor while keeping the tower RNG cadence.
  deferredPickup = milestone && pickupSlot;
  if (pickupSlot) {
    const scheduled = schedulePickup(rng, index, p);
    rng = scheduled.rng;
    nextPickup = scheduled.index;
  }
  if (type === 'spring') lastSpring = index;
  return { backbone, side, generation: { rng, nextPickup, lastSpring, deferredPickup } };
}
