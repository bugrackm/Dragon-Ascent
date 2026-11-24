import { overlapsX } from '../physics.js';
import { hashString, nextRandom } from '../rng.js';
import { isLandable, platformX } from './platforms.js';

export function schedulePickup(rng, after, p) {
  const roll = nextRandom(rng);
  const spread = p.rules.pickupJitter;
  const minInterval = Math.ceil(p.pickupEvery * (1 - spread));
  const maxInterval = Math.floor(p.pickupEvery * (1 + spread));
  const interval = minInterval + Math.floor(roll.value * (maxInterval - minInterval + 1));
  return { index: after + interval, rng: roll.state };
}

export function createPickup(platform, hasCoin, seed, p) {
  const roll = nextRandom(hashString(`${seed}:pickup:${platform.index}`)).value;
  let kind = 'boost';
  if (roll >= 0.5) {
    kind = roll >= 0.8 && platform.index >= p.rules.enemyFirst && p.enemies ? 'fire' : 'wings';
  }
  return {
    kind: p.pickupKind ?? kind,
    offset: platform.width * (hasCoin ? 0.75 : 0.5),
    y: platform.y - p.rules.pickupHeight,
    size: p.rules.boostSize,
  };
}

export function touchesItem(player, item, platform, time, p) {
  const halfSize = item.size / 2;
  return player.y > item.y - halfSize
    && player.y - p.rules.playerHeight < item.y + halfSize
    && isLandable(platform, time)
    && overlapsX(player.x, p.rules.playerWidth / 2, platformX(platform, time) + item.offset - halfSize,
      item.size, p);
}

