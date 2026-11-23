import { baseJumpTravel, generateFloor, schedulePickup } from './generator.js';

export function createTower(rng, p) {
  const ground = { type: 'solid', x: 0, y: 0, width: p.rules.width, index: 0, backbone: true };
  const pickup = schedulePickup(rng, 0, p);
  return {
    generation: { rng: pickup.rng, nextPickup: pickup.index, lastSpring: -Infinity },
    travel: baseJumpTravel(p),
    highest: ground,
    platforms: [ground],
    params: p,
  };
}

export function ensureFloors(tower, upToFloor) {
  let { highest, generation } = tower;
  if (highest.index >= upToFloor) return tower;

  const platforms = tower.platforms.slice();
  while (highest.index < upToFloor) {
    const next = generateFloor(highest, generation, tower.travel, tower.params);
    ({ backbone: highest, generation } = next);
    platforms.push(highest);
    if (next.side) platforms.push(next.side);
  }
  return { ...tower, highest, generation, platforms };
}

export function updateTower(tower, cameraY, viewHeight, p) {
  const firstY = cameraY + viewHeight + p.rules.floorsBehind * p.floorGap;
  if (tower.platforms[0]?.y > firstY) {
    const first = tower.platforms.findIndex((platform) => platform.y <= firstY);
    tower = { ...tower, platforms: first === -1 ? [] : tower.platforms.slice(first) };
  }
  const lastIndex = Math.ceil(-cameraY / p.floorGap) + p.rules.floorsAhead;
  return ensureFloors(tower, lastIndex);
}
