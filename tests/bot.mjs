import { createGame, stepGame } from '../src/game.js';
import { jumpHeight, jumpSpeed, stepPlayer } from '../src/physics.js';
import { enemyInteractions, enemyOnScreen, enemyPosition } from '../src/world/enemies.js';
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

function shouldUseItem(game, p, kind)
{
  let drop;
  let enemy;
  let y;

  if (kind === 'wings')
  {
    drop = game.player.y + game.takeoff.floor * p.floorGap;
    return (game.player.vy > 0 && (game.danger >= 0.55 || drop >= 1.5 * p.floorGap));
  }
  if (kind === 'fire')
  {
    for (enemy of game.tower.enemies)
    {
      y = enemyPosition(enemy, game.tick * p.rules.step, p).y;
      if (Math.abs(y - game.player.y) <= 300 && enemyOnScreen(y, game.cameraY, game.viewHeight, p))
        return (true);
    }
  }
  if (kind === 'dash')
    return (game.player.y !== -game.takeoff.floor * p.floorGap && Math.abs(game.player.vx) < 0.4 * p.maxSpeed);
  return (false);
}

function itemInput(game, p, held)
{
  let slots;
  let selected;
  let slot;
  let i;

  ({ slots, selected } = game.inventory);
  for (i = 0; i < slots.length; i++)
  {
    slot = (selected + i) % slots.length;
    if (shouldUseItem(game, p, slots[slot]))
      return ({ ...held, slot, use: true });
  }
  return (held);
}

// Consider holding left, holding right or releasing until the next landing.
// Use platforms at their observed positions, visible enemies, and the effects
// already active. No candidate path checks for future pickup collections.
function momentumDecision(game, held, delay, p) {
  const dt = p.rules.step;
  const time = game.tick * dt;
  const platforms = game.tower.platforms.filter((f) => f.backbone &&
    f.y >= game.cameraY && f.y <= game.cameraY + game.viewHeight)
    .map((f) => f.type === 'moving' ? { ...f, x: platformX(f, time), type: 'solid' } : f);
  const enemies = game.tower.enemies.filter((enemy) => enemyOnScreen(enemyPosition(enemy, time, p).y,
    game.cameraY, game.viewHeight, p));
  function project(state, input, tick) {
    const step = stepPlayer(state.player, input, platforms, p, dt);
    const encounter = state.enemies.length
      ? enemyInteractions(state.enemies, step.player, game.fireUntil > tick, state.immuneUntil, tick, dt, p) : null;
    return {
      player: encounter?.player ?? step.player,
      enemies: encounter?.enemies ?? state.enemies,
      immuneUntil: encounter?.immuneUntil ?? state.immuneUntil,
      bumps: state.bumps + Number(encounter?.immuneUntil > state.immuneUntil),
      landing: step.events.landing,
    };
  }
  let start = {
    player: game.player, immuneUntil: game.immuneUntil, enemies, bumps: 0,
  };
  for (let i = 1; i <= delay; i++) start = project(start, held, game.tick + i);
  let best = held;
  let high = -Infinity;
  for (const input of directions) {
    let state = start;
    for (let i = 1; i <= 3 / dt; i++) {
      state = project(state, input, game.tick + delay + i);
      if (state.landing) {
        const height = jumpHeight(Math.max(0, -state.player.vy), p) / p.floorGap;
        const score = state.landing.index + height * 0.65 - (state.bumps - start.bumps) * 2;
        if (score > high) {
          high = score;
          best = input;
        }
        break;
      }
      if (state.player.y > game.cameraY + game.viewHeight + p.rules.playerHeight) break;
    }
  }
  return best;
}

function firstJump(game, mode)
{
  let p;

  p = game.params;
  if (mode !== 'momentum')
    return ({ use: true });
  return ({ right: true, use: game.player.vx >= 0.9 * p.maxSpeed || game.tick >= 120 });
}

export function runBot(seed, p, mode)
{
  let input;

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
  let bumps = 0;
  while (game.state === 'running')
  {
    if (game.grounded)
      input = firstJump(game, mode);
    else if (mode === 'base')
    {
      const slot = game.tick % delay;
      held = pending[slot];
      const intent = towardNext(game, p);
      const driven = stepPlayer(projected, intent, [], p, dt).player;
      const release = jumpSpeed(driven.vx, p) > p.jumpBase;
      pending[slot] = release ? idle : intent;
      projected = release ? stepPlayer(projected, idle, [], p, dt).player : driven;
      input = held;
    }
    else if (mode === 'momentum')
    {
      if ((game.tick - game.firstJumpTick) % delay === 0)
      {
        held = planned;
        planned = momentumDecision(game, held, delay, p);
      }
      input = itemInput(game, p, held);
    }
    else
      input = idle;
    const next = stepGame(game, input, dt);
    if (next.events.some(({ type }) => type === 'enemy_bump')) bumps++;
    maxSpeed = Math.max(maxSpeed, Math.abs(next.player.vx));
    const assisted = next.player.boostLeft > 0 || next.flap !== game.flap
      || next.dash || next.events.some(({ type }) => type === 'dash');
    if (big && assisted) {
      big = false;
      launches--;
    }
    if (next.takeoff !== game.takeoff) {
      if (big && next.state === 'running' && next.takeoff.floor > game.takeoff.floor) landedHigher++;
      const speed = jumpSpeed(next.player.vx, p);
      big = !assisted && next.state === 'running' && next.takeoff.speed === speed
        && jumpHeight(speed, p) >= p.rules.bigJumpHeight;
      if (big) launches++;
    }
    game = next;
  }
  return ({ floor: game.floor, coins: game.coins, state: game.state, tick: game.tick, launches, landedHigher, maxSpeed, bumps });
}
