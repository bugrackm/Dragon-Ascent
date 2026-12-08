import { DEFAULTS } from '../params.js';
import { overlapsX } from '../physics.js';
import { hashString, nextRandom } from '../rng.js';
import { isLandable, platformX } from './platforms.js';

export function schedulePickup(rng, after, p)
{
  let roll;
  let spread;
  let floors;
  let min_interval;
  let max_interval;
  let interval;

  roll = nextRandom(rng);
  spread = p.rules.pickupJitter;
  floors = p.pickupEvery * DEFAULTS.floorGap / p.floorGap;
  min_interval = Math.max(1, Math.ceil(floors * (1 - spread)));
  max_interval = Math.max(min_interval, Math.floor(floors * (1 + spread)));
  interval = min_interval + Math.floor(roll.value * (max_interval - min_interval + 1));
  return ({ index: after + interval, rng: roll.state });
}

export function createPickup(platform, has_coin, seed, p)
{
  let roll;
  let kind;

  roll = nextRandom(hashString(`${seed}:pickup:${platform.index}`)).value;
  if (roll < 0.35)
    kind = 'boost';
  else if (roll < 0.50)
    kind = 'magnet';
  else if (roll < 0.70)
    kind = 'wings';
  else if (roll < 0.85)
    kind = 'dash';
  else if (-platform.y >= p.rules.enemyFirstHeight && p.enemies)
    kind = 'fire';
  else
    kind = 'wings';
  return ({
    kind: p.pickupKind ?? kind,
    offset: platform.width * (has_coin ? 0.75 : 0.5),
    y: platform.y - p.rules.pickupHeight,
    size: p.rules.boostSize,
  });
}

export function touchesItem(player, item, platform, time, p) {
  const halfSize = item.size / 2;
  return player.y > item.y - halfSize
    && player.y - p.rules.playerHeight < item.y + halfSize
    && isLandable(platform, time)
    && overlapsX(player.x, p.rules.playerWidth / 2, platformX(platform, time) + item.offset - halfSize,
      item.size, p);
}

