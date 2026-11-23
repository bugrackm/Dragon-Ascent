import { createGame, stepGame } from '../src/game.js';
import { jumpHeight, jumpSpeed, stepPlayer } from '../src/physics.js';
import { platformX } from '../src/world/platforms.js';

const idle = {};
const left = { left: true };
const right = { right: true };
const directions = [left, right, idle];

function towardNext(game, p) {
  const target = game.tower.platforms.find((f) => f.backbone && f.index === game.takeoff.floor + 1);
  if (!target) return idle;
  const x = platformX(target, game.tick * p.rules.step);
  if (game.player.x < x) return right;
  if (game.player.x > x + target.width) return left;
  return idle;
}

// Consider holding left, holding right or releasing until the next landing.
// Judge only platforms on screen, at their observed positions. Prefer gaining
// height and carrying speed into the following jump. A wall rebound is fine.
function momentumDecision(game, held, delay, p) {
  const dt = p.rules.step;
  const time = game.tick * dt;
  const platforms = game.tower.platforms.filter((f) => f.backbone &&
    f.y >= game.cameraY && f.y <= game.cameraY + game.viewHeight)
    .map((f) => f.type === 'moving' ? { ...f, x: platformX(f, time), type: 'solid' } : f);
  let start = game.player;
  for (let i = 0; i < delay; i++) start = stepPlayer(start, held, platforms, p, dt).player;
  let best = held;
  let high = -Infinity;
  for (const input of directions) {
    let player = start;
    for (let i = 0; i < 3 / dt; i++) {
      const step = stepPlayer(player, input, platforms, p, dt);
      player = step.player;
      if (step.events.landing) {
        const score = step.events.landing.index + jumpHeight(-player.vy, p) / p.floorGap * 0.65;
        if (score > high) {
          high = score;
          best = input;
        }
        break;
      }
      if (player.y > game.cameraY + game.viewHeight + p.rules.playerHeight) break;
    }
  }
  return best;
}

export function runBot(seed, p, mode) {
  const dt = p.rules.step;
  const delay = Math.round(0.15 / dt);
  const pending = Array(delay).fill(idle);
  let game = stepGame(createGame(seed, p), { start: true }, dt);
  // Horizontal motion is independent of landings. Track the end of the input
  // queue so even throttle releases are scheduled a full reaction time ahead.
  let projected = game.player;
  let held = idle;
  let planned = idle;
  let big = false;
  let launches = 0;
  let landedHigher = 0;
  let maxSpeed = 0;
  while (game.state === 'running') {
    if (mode === 'base') {
      const slot = game.tick % delay;
      held = pending[slot];
      const intent = towardNext(game, p);
      const driven = stepPlayer(projected, intent, [], p, dt).player;
      const release = jumpSpeed(driven.vx, p) > p.jumpBase;
      pending[slot] = release ? idle : intent;
      projected = release ? stepPlayer(projected, idle, [], p, dt).player : driven;
    } else if (mode === 'momentum' && game.tick % delay === 0) {
      held = planned;
      planned = momentumDecision(game, held, delay, p);
    }
    const next = stepGame(game, held, dt);
    maxSpeed = Math.max(maxSpeed, Math.abs(next.player.vx));
    if (next.takeoff !== game.takeoff) {
      if (big && next.state === 'running' && next.takeoff.floor > game.takeoff.floor) landedHigher++;
      // Isolate momentum: no spring launches or flights extended by pickups.
      const speed = jumpSpeed(next.player.vx, p);
      big = next.state === 'running' && next.takeoff.speed === speed
        && jumpHeight(speed, p) >= p.rules.bigJumpFloors * p.floorGap;
      if (big) launches++;
    }
    if (big && next.player.boostLeft > 0) {
      big = false;
      launches--;
    }
    game = next;
  }
  return { floor: game.floor, state: game.state, tick: game.tick, launches, landedHigher, maxSpeed };
}
