import { relativeX } from '../physics.js';
import { clamp } from '../params.js';
import { hashString, nextRandom } from '../rng.js';
import { platformRange } from './platforms.js';

function bobberX(lower, upper, roll, rules) {
  const lowerRange = platformRange(lower);
  const upperRange = platformRange(upper);
  const lowerOnLeft = lowerRange.right <= upperRange.left;
  if (!lowerOnLeft && upperRange.right > lowerRange.left) return null;

  const left = lowerOnLeft ? lower : upper;
  const right = lowerOnLeft ? upper : lower;
  // Bound the nearest-edge segment over both rails. Outside this band the
  // bobber keeps its clearance at every phase, even while moving vertically.
  const safeLeft = left.x + left.width - (left.amplitude ?? 0) - rules.bobberClearance;
  const safeRight = right.x + (right.amplitude ?? 0) + rules.bobberClearance;
  const minX = rules.bobberRadius;
  const maxX = rules.width - rules.bobberRadius;
  const leftRoom = Math.max(0, safeLeft - minX);
  const rightRoom = Math.max(0, maxX - safeRight);
  if (leftRoom + rightRoom === 0) return null;
  const distance = (leftRoom + rightRoom) * roll;
  return distance < leftRoom ? minX + distance : safeRight + distance - leftRoom;
}

export function generateEnemy(lower, upper, last_floor, seed, p)
{
  let height;
  let progress;

  const { rules } = p;
  const floor = upper.index;
  height = -upper.y;
  const sinceRest = floor % rules.milestoneEvery;
  if (!p.enemies || height < rules.enemyFirstHeight || (floor - last_floor) * p.floorGap < rules.enemySpacingHeight
      || Math.min(sinceRest, rules.milestoneEvery - sinceRest) <= rules.enemyRestClearance)
    return (null);

  progress = clamp((height - rules.enemyFirstHeight) / (rules.enemyPeakHeight - rules.enemyFirstHeight), 0, 1);
  const spawn = nextRandom(hashString(`${seed}:enemy:${floor}`));
  if (spawn.value >= p.floorGap / rules.enemyRollHeight * progress)
    return (null);

  const kind = nextRandom(spawn.state);
  const position = nextRandom(kind.state);
  const phase = nextRandom(position.state).value;
  const y = (lower.y + upper.y) / 2;
  if (kind.value < 0.5) {
    const x = bobberX(lower, upper, position.value, rules);
    if (x !== null) return { kind: 'bobber', floor, x, y, phase };
  }
  const [minSpeed, maxSpeed] = rules.flyerSpeed;
  return { kind: 'flyer', floor, y, phase, speed: minSpeed + (maxSpeed - minSpeed) * progress };
}

export function enemyPosition(enemy, time, p) {
  const { rules } = p;
  if (enemy.kind === 'bobber') {
    return { x: enemy.x, y: enemy.y + rules.bobberAmplitude
      * Math.sin(2 * Math.PI * (time / rules.bobberPeriod + enemy.phase)) };
  }
  const span = rules.width - rules.flyerWidth;
  const traveled = (enemy.phase * 2 * span + time * enemy.speed) % (2 * span);
  return { x: rules.flyerWidth / 2 + Math.min(traveled, 2 * span - traveled), y: enemy.y };
}

export function enemyOnScreen(y, cameraY, viewHeight, p) {
  const margin = p.rules.bobberRadius;
  return y >= cameraY - margin && y <= cameraY + viewHeight + margin;
}

function burnEnemies(enemies, burns, p) {
  const survivors = enemies.filter((enemy) => !burns(enemy));
  const burned = enemies.length - survivors.length;
  return {
    enemies: burned ? survivors : enemies,
    coins: burned * p.rules.enemyCoins,
    events: Array.from({ length: burned }, () => ({ type: 'enemy_burned' })),
  };
}

export function fireBurst(enemies, cameraY, viewHeight, time, p) {
  return burnEnemies(enemies, (enemy) => enemyOnScreen(enemyPosition(enemy, time, p).y, cameraY, viewHeight, p), p);
}

function overlapsEnemy(enemy, position, x, y, halfWidth, halfHeight, p) {
  const dx = Math.abs(relativeX(position.x, x, p));
  const dy = Math.abs(position.y - y);
  const { flyerWidth, flyerHeight, bobberRadius } = p.rules;
  if (enemy.kind === 'flyer') return dx < halfWidth + flyerWidth / 2 && dy < halfHeight + flyerHeight / 2;
  const edgeX = Math.max(0, dx - halfWidth);
  const edgeY = Math.max(0, dy - halfHeight);
  return edgeX * edgeX + edgeY * edgeY < bobberRadius * bobberRadius;
}

function bumpPlayer(player, x, p)
{
  let knock;

  if (p.power === 'stoneScale')
    return ({ ...player, boostLeft: 0 });
  knock = relativeX(player.x, x, p) < 0 ? -1 : 1;
  return ({ ...player, vx: knock * p.rules.enemyKnockX, vy: p.rules.enemyKnockY, boostLeft: 0 });
}

export function enemyInteractions(enemies, player, fireActive, immuneUntil, tick, dt, p) {
  const { rules } = p;
  const time = tick * dt;
  const halfWidth = rules.playerWidth / 2;
  const halfHeight = rules.playerHeight / 2;
  const y = player.y - halfHeight;
  if (fireActive) {
    const result = burnEnemies(enemies, (enemy) => overlapsEnemy(enemy, enemyPosition(enemy, time, p),
      player.x, y, halfWidth + rules.fireAura, halfHeight + rules.fireAura, p), p);
    return result.events.length ? { ...result, player, immuneUntil } : null;
  }
  if (immuneUntil > tick) return null;
  for (const enemy of enemies) {
    const pos = enemyPosition(enemy, time, p);
    if (overlapsEnemy(enemy, pos, player.x, y, halfWidth, halfHeight, p)) {
      return {
        enemies,
        player: bumpPlayer(player, pos.x, p),
        immuneUntil: tick + Math.ceil(rules.enemyImmunity / dt),
        coins: 0,
        events: [{ type: 'enemy_bump', kind: enemy.kind }],
      };
    }
  }
  return null;
}

export function cullEnemies(enemies, bottom, p) {
  const margin = Math.max(p.rules.flyerHeight / 2, p.rules.bobberAmplitude + p.rules.bobberRadius);
  const first = enemies.findIndex((enemy) => enemy.y - margin <= bottom);
  if (first === 0 || enemies.length === 0) return enemies;
  return first === -1 ? [] : enemies.slice(first);
}
