import { clamp } from './params.js';
import { jumpSpeed, stepPlayer } from './physics.js';
import { nextRandom } from './rng.js';

export function createTower(rng, p) {
  const ground = { x: 0, y: 0, width: p.rules.width, index: 0 };
  const pickup = schedulePickup(rng, 0, p);
  return { rng: pickup.rng, nextPickup: pickup.index, floors: [ground], params: p };
}

function schedulePickup(rng, after, p) {
  const roll = nextRandom(rng);
  const spread = p.rules.pickupJitter;
  const minInterval = Math.ceil(p.pickupEvery * (1 - spread));
  const maxInterval = Math.floor(p.pickupEvery * (1 + spread));
  const interval = minInterval + Math.floor(roll.value * (maxInterval - minInterval + 1));
  return { index: after + interval, rng: roll.state };
}

function reachable(from, to, p) {
  const halfWidth = p.rules.playerWidth / 2;
  const center = to.x + to.width / 2;
  const nearest = clamp(center, from.x, from.x + from.width);
  const x = p.walls ? clamp(nearest, halfWidth, p.rules.width - halfWidth) : nearest;
  const input = { left: center < x, right: center > x };
  let player = { x, y: from.y, vx: 0, vy: -jumpSpeed(0, p), boostLeft: 0 };
  const platforms = [from, to];
  let bounced = false;

  for (;;) {
    const step = stepPlayer(player, input, platforms, p, p.rules.step);
    player = step.player;
    if (step.events.landing === to) return true;
    if (step.events.landing === from) {
      if (bounced) return false;
      bounced = true;
    }
    if (player.y > from.y) return false;
  }
}

export function ensureFloors(tower, upToFloor) {
  let previous = tower.floors.at(-1);
  if (previous.index >= upToFloor) return tower;

  const p = tower.params;
  const rules = p.rules;
  const floors = tower.floors.slice();
  let { rng, nextPickup } = tower;
  while (previous.index < upToFloor) {
    const index = previous.index + 1;
    const milestone = index % rules.milestoneEvery === 0;
    const width = milestone ? rules.width
      : p.startWidth + (p.endWidth - p.startWidth) * Math.min(index / rules.widthEndFloor, 1);
    const floor = { x: 0, y: -index * p.floorGap, width, index, milestone };

    if (!milestone) {
      const first = nextRandom(rng);
      const second = nextRandom(first.state);
      rng = second.state;
      const range = rules.width - width;
      const aligned = clamp(previous.x + (previous.width - width) / 2, 0, range);
      const a = first.value * range;
      const b = second.value * range;
      const far = Math.abs(a - aligned) >= Math.abs(b - aligned) ? a : b;
      const near = far === a ? b : a;

      // Prefer a larger shift, with an aligned jump as the final fallback.
      for (const x of [far, near, (far + aligned) / 2]) {
        floor.x = x;
        if (reachable(previous, floor, p)) break;
        floor.x = aligned;
      }
    }

    const coin = nextRandom(rng);
    rng = coin.state;
    const hasBoost = index === nextPickup;
    const hasCoin = coin.value < p.coinChance;
    if (hasCoin) {
      floor.coin = {
        x: floor.x + width * (hasBoost ? 0.25 : 0.5),
        y: floor.y - rules.coinHeight,
        size: rules.coinSize,
      };
    }
    if (hasBoost) {
      floor.pickup = {
        x: floor.x + width * (hasCoin ? 0.75 : 0.5),
        y: floor.y - rules.boostHeight,
        size: rules.boostSize,
      };
      const scheduled = schedulePickup(rng, index, p);
      rng = scheduled.rng;
      nextPickup = scheduled.index;
    }

    floors.push(floor);
    previous = floor;
  }
  return { ...tower, rng, nextPickup, floors };
}
