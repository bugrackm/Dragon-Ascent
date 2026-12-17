import { clamp } from './params.js';
import { isLandable, landingSpeed, platformX } from './world/platforms.js';

export function jumpSpeed(vx, p) {
  return clamp(p.k * Math.abs(vx), p.jumpBase, p.jumpMax);
}

export function jumpHeight(speed, p) {
  const dt = p.rules.step;
  const steps = Math.floor(speed / (p.gravity * dt));
  return steps * dt * (speed - p.gravity * dt * (steps + 1) / 2);
}

export function wrapX(x, width) {
  if (x >= 0 && x < width) return x;
  return ((x % width) + width) % width;
}

export function relativeX(x, center, p)
{
  let dx;

  dx = x - center;
  if (!p.walls)
    dx -= Math.round(dx / p.rules.width) * p.rules.width;
  return (dx);
}

export function moveDirection(input)
{
  return (Number(Boolean(input.right)) - Number(Boolean(input.left)));
}

export function overlapsX(x, halfWidth, left, width, p) {
  const distance = Math.abs(relativeX(x, left + width / 2, p));
  return distance < halfWidth + width / 2;
}

export function stepPlayer(player, input, platforms, p, dt, time = 0, dash_direction = 0, grounded = false)
{
  let acceleration;
  let gravity;
  let direction = moveDirection(input);
  const halfWidth = p.rules.playerWidth / 2;
  const worldWidth = p.rules.width;
  let { vx, vy } = player;
  let wallLock = Math.max(0, (player.wallLock ?? 0) - dt);
  let wallSide = wallLock > 0 ? (player.wallSide ?? 0) : 0;

  // Right after a wall bounce, input toward that wall is ignored and the player
  // coasts, so a thumb that is still down does not eat the bounce.
  const coasting = wallSide !== 0 && direction === wallSide;
  if (coasting) direction = 0;

  if (dash_direction)
    vx = dash_direction * p.dashSpeed;
  else if (coasting) {
    // keep vx
  } else if (direction) {
    acceleration = p.accel * p.accelFactor;
    if (direction * vx < 0)
      acceleration += p.turnBoost;
    vx = clamp(vx + direction * acceleration * dt, -p.maxSpeed, p.maxSpeed);
  } else {
    const braking = p.decel * dt;
    vx -= clamp(vx, -braking, braking);
  }

  const dx = vx * dt;
  let x = player.x + dx;
  let bounced = 0;
  if (p.walls) {
    if ((x <= halfWidth && vx < 0) || (x >= worldWidth - halfWidth && vx > 0)) {
      bounced = Math.sign(vx);
      vx = p.wallBounce === 0 ? 0 : -vx * p.wallBounce;
      if (p.wallBounce > 0 && p.wallLock > 0) {
        wallSide = bounced;
        wallLock = p.wallLock;
      }
    }
    x = clamp(x, halfWidth, worldWidth - halfWidth);
  } else {
    x = wrapX(x, worldWidth);
  }

  if (grounded || dash_direction)
  {
    return ({
      player: { ...player, x, vx, vy: 0, wallLock, wallSide },
      events: { landing: null, landingX: null, wallBounce: bounced },
    });
  }

  const boostRemaining = player.boostLeft ?? 0;
  const boostDt = Math.min(dt, boostRemaining);
  const normalDt = dt - boostDt;
  const boostLeft = Math.max(0, boostRemaining - dt);
  let startY = player.y;
  if (boostDt > 0) {
    vy = -p.boost[0];
    startY += vy * boostDt;
  }

  gravity = p.gravity;
  if (vy > 0)
    gravity *= p.fallGravityFactor;
  vy = clamp(vy + gravity * normalDt, -p.rules.maxVerticalSpeed, p.rules.maxVerticalSpeed);
  let y = startY + vy * normalDt;
  let landing = null;
  let landingX = null;

  if (normalDt > 0 && vy > 0) {
    for (const floor of platforms) {
      if (startY > floor.y || y < floor.y || !isLandable(floor, time)) continue;

      // Check horizontal overlap when the feet cross this floor, including at a seam.
      const fraction = (boostDt + (floor.y - startY) / vy) / dt;
      const crossingX = player.x + dx * clamp(fraction, 0, 1);
      const floorX = p.walls
        ? clamp(crossingX, halfWidth, worldWidth - halfWidth)
        : wrapX(crossingX, worldWidth);
      if (overlapsX(floorX, halfWidth, platformX(floor, time), floor.width, p)) {
        landing = floor;
        landingX = floorX;
        y = floor.y;
      }
    }
    if (landing) vy = -landingSpeed(landing, jumpSpeed(vx, p), p.jumpBase);
  }

  return { player: { x, y, vx, vy, boostLeft, wallLock, wallSide }, events: { landing, landingX, wallBounce: bounced } };
}
