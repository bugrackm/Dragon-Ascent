import { cullEnemies, generateEnemy } from './enemies.js';
import { baseJumpTravel, generateFloor } from './generator.js';
import { schedulePickup } from './pickups.js';

export function createTower(rng, p) {
  const ground = { type: 'solid', x: 0, y: 0, width: p.rules.width, index: 0, backbone: true };
  const pickup = schedulePickup(rng, 0, p);
  return {
    seed: rng,
    generation: { rng: pickup.rng, nextPickup: pickup.index, lastSpring: -Infinity, deferredPickup: false },
    travel: baseJumpTravel(p),
    highest: ground,
    platforms: [ground],
    enemies: [],
    lastEnemyFloor: -Infinity,
    params: p,
  };
}

export function ensureFloors(tower, upToFloor) {
  let { highest, generation, enemies, lastEnemyFloor } = tower;
  if (highest.index >= upToFloor) return tower;

  const platforms = tower.platforms.slice();
  while (highest.index < upToFloor) {
    const next = generateFloor(highest, generation, tower.travel, tower.params, tower.seed);
    const enemy = generateEnemy(highest, next.backbone, lastEnemyFloor, tower.seed, tower.params);
    if (enemy) {
      if (enemies === tower.enemies) enemies = enemies.slice();
      enemies.push(enemy);
      lastEnemyFloor = enemy.floor;
    }
    ({ backbone: highest, generation } = next);
    platforms.push(highest);
    if (next.side) platforms.push(next.side);
  }
  return { ...tower, highest, generation, platforms, enemies, lastEnemyFloor };
}

export function updateTower(tower, cameraY, viewHeight, p, retain_y = -Infinity)
{
  let first_y;

  first_y = Math.max(retain_y, cameraY + viewHeight + p.rules.floorsBehind * p.floorGap);
  if (tower.platforms[0]?.y > first_y) {
    const first = tower.platforms.findIndex((platform) => platform.y <= first_y);
    tower = { ...tower, platforms: first === -1 ? [] : tower.platforms.slice(first) };
  }
  const lastIndex = Math.ceil(-cameraY / p.floorGap) + p.rules.floorsAhead;
  tower = ensureFloors(tower, lastIndex);
  const enemies = cullEnemies(tower.enemies, first_y, p);
  return enemies === tower.enemies ? tower : { ...tower, enemies };
}
