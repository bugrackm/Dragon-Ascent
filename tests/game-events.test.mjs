import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launch } from './launch.mjs';
import { createGame, stepGame } from '../src/game.js';
import { floorAtHeight } from '../src/height.js';
import { parseParams } from '../src/params.js';
import { jumpHeight, jumpSpeed } from '../src/physics.js';
import { advance } from '../src/sim.js';
import { CRUMBLE_DELAY, VANISH_SOLID } from '../src/world/platforms.js';

const p = parseParams();
const dt = p.rules.step;
const idle = {};
const start = { start: true };
const right = { right: true };
const initial = () => createGame('events', p);
const step = (game, input = idle) => stepGame(game, input, dt);
const types = (game) => game.events.map(({ type }) => type);

function running()
{
  return (launch('events', p));
}

function platform(index, type = 'solid') {
  return { index, type, x: 0, width: p.rules.width, y: -index * p.floorGap };
}

function place(game, platforms, player) {
  return {
    ...game,
    player: { ...game.player, x: p.rules.width / 2, vx: 0, vy: 0, boostLeft: 0, ...player },
    tower: { ...game.tower, platforms },
  };
}

function land(game, floor, vx = 0, input = idle) {
  return step(place({ ...game, cameraY: floor.y - 400 }, [floor], { y: floor.y - 1, vy: 200, vx }), input);
}

test('base and max-speed takeoffs emit the predicted jump height in floors', () => {
  assert.deepEqual(step(initial()).events, []);
  const baseJump = { type: 'jump', speed: 0, floorsGained: jumpHeight(p.jumpBase, p) / p.floorGap };
  assert.deepEqual(running().events, [baseJump]);
  assert.deepEqual(land(running(), platform(1)).events, [baseJump]);
  const floorsGained = jumpHeight(jumpSpeed(p.maxSpeed, p), p) / p.floorGap;
  assert.ok(floorsGained >= 3);
  assert.deepEqual(land(running(), platform(1), p.maxSpeed, right).events, [
    { type: 'jump', speed: 1, floorsGained }, { type: 'jump_big', speed: 1, floorsGained },
  ]);
});

test('wall bounces emit normalized speed and advance keeps every step in order', () => {
  const game = place({ ...running(), tick: 360 }, [], { x: 515, y: -400, vx: p.maxSpeed });
  const wallKick = { type: 'wall_kick', speed: p.wallBounce };
  assert.deepEqual(step(step(game, right), right).events, [wallKick]);
  const next = advance(game, 3 * dt, right);
  assert.equal(next.steps, 3);
  assert.deepEqual(next.events, [{ type: 'speed_up', stage: 1 }, wallKick]);
  assert.deepEqual(next.game.events, []);
  assert.deepEqual(advance(step(step(game, right), right), dt / 2, idle).events, []);
  assert.deepEqual(advance(initial(), 2 * dt, start).events, []);
});

test('coin streaks use simulation time, count through eight and expire after 1.5 seconds', () => {
  const floor = { ...platform(4), coin: { offset: 270, y: -420, size: p.rules.coinSize } };
  const collect = (game, ticks = 1) => step(place({ ...game, tick: game.tick + ticks - 1 }, [floor], { y: -400 }));
  let game = running();
  for (let streak = 1; streak <= 10; streak++) {
    game = collect(game, streak === 2 ? 180 : 1);
    assert.deepEqual(game.events, [{ type: 'coin', streak: Math.min(8, streak) }]);
  }
  assert.deepEqual(collect(game, 181).events.filter(({ type }) => type === 'coin'), [{ type: 'coin', streak: 1 }]);
  assert.equal(step({ ...game, tick: game.tick + 180 }).coinStreak, 0);

  const pickup = { offset: 270, y: -420, size: p.rules.boostSize };
  game = step(place(running(), [{ ...floor, pickup }, { ...floor }], { y: -400 }));
  assert.deepEqual(game.events, [
    { type: 'coin', streak: 1 }, { type: 'boost' }, { type: 'coin', streak: 2 },
  ]);
});

test('spring, crumble and on-screen vanish warning cues fire at their transitions', () => {
  assert.deepEqual(types(land(running(), platform(1, 'spring'))), ['spring', 'jump', 'jump_big']);
  let game = land(running(), platform(2, 'crumbling'));
  assert.deepEqual(types(game), ['jump', 'chain_link']);
  const stepsUntilBreak = Math.ceil(CRUMBLE_DELAY / dt);
  for (let i = 1; i < stepsUntilBreak; i++) {
    game = step(game);
    assert.deepEqual(game.events, []);
  }
  game = step(game);
  assert.deepEqual(types(game), ['crumble']);
  assert.deepEqual(step(game).events, []);

  game = running();
  const phase = VANISH_SOLID - (game.tick + 1.5) * dt;
  const visible = { ...platform(4, 'vanishing'), phase };
  const offscreen = { ...platform(8, 'vanishing'), phase };
  game = step(place(game, [visible, offscreen], { y: -400 }));
  assert.deepEqual(game.events, []);
  game = step(game);
  assert.deepEqual(types(game), ['vanish_warn']);
  assert.deepEqual(step(game).events, []);
});

test('a big jump onto a milestone keeps the floor pop and shows a separate two-scale bonus', () =>
{
  let game;

  game = running();
  game = land({ ...game, takeoff: { ...game.takeoff, floor: 46 } }, platform(50));
  assert.deepEqual(game.pop, { gained: 4, tick: game.tick });
  assert.deepEqual(game.bonusPop, { amount: 2, tick: game.tick });
  assert.equal(game.coins, 2);
  game = step({ ...game, tick: game.tick + Math.ceil(p.rules.popTime / dt) });
  assert.equal(game.pop, null);
  assert.equal(game.bonusPop, null);
});

test('milestones award two scales with a pop and cue once per landed floor and reset on retry', () =>
{
  let game;
  let retry;
  const cues = (game) => game.events.filter(({ type }) => type === 'milestone');

  game = land({ ...running(), floor: 51 }, platform(50));
  assert.deepEqual(cues(game), [{ type: 'milestone', floor: 50 }]);
  assert.deepEqual(game.bonusPop, { amount: 2, tick: game.tick });
  assert.equal(game.coins, 2);
  game = land(game, platform(50));
  assert.deepEqual(cues(game), []);
  assert.equal(game.coins, 2);
  game = land(game, platform(100));
  assert.deepEqual(cues(game), [{ type: 'milestone', floor: 100 }]);
  assert.deepEqual(game.bonusPop, { amount: 2, tick: game.tick });
  assert.equal(game.coins, 4);
  game = land(game, platform(100));
  assert.deepEqual(cues(game), []);
  assert.equal(game.coins, 4);
  retry = step({ ...game, state: 'dead', deadTicks: p.rules.retryDelay / dt }, start);
  assert.deepEqual(retry.events, []);
  assert.equal(retry.grounded, true);
  assert.equal(retry.coins, 0);
  assert.equal(retry.bonusPop, null);
  game = land(step(retry, { use: true }), platform(50));
  assert.deepEqual(cues(game), [{ type: 'milestone', floor: 50 }]);
  assert.equal(game.coins, 2);
});

test('each scroll speed increase emits its stage at the start of the hurry flash', () => {
  let game = running();
  for (const [index, height] of [p.rules.scrollStartHeight, ...p.rules.scrollHeights].entries())
  {
    game = step(place({ ...game, floor: floorAtHeight(height, p.floorGap) }, [], { y: -400 }));
    assert.deepEqual(game.events, [{ type: 'speed_up', stage: index + 1 }]);
    assert.equal(game.scroll.hurryUntil, game.tick + Math.round(p.rules.hurryTime / dt));
    game = step(game);
    assert.deepEqual(game.events, []);
  }
});

test('danger ramps from halfway up the view to the death line, and death emits once', () => {
  const game = { ...running(), floor: 0 };
  const bottom = game.cameraY + game.viewHeight;
  const at = (top) => step(place(game, [], { y: top + p.rules.playerHeight, vy: -p.gravity * dt }));
  assert.equal(at(bottom - game.viewHeight / 2 - 1).danger, 0);
  assert.equal(at(bottom - game.viewHeight / 4).danger, 0.5);
  assert.equal(at(bottom).danger, 1);
  assert.equal(at(bottom).state, 'running');
  const dead = at(bottom + 1);
  assert.equal(dead.state, 'dead');
  assert.deepEqual(dead.events, [{ type: 'death', floor: 0, cause: 'ember' }]);
  assert.deepEqual(step(dead, start).events, []);
  assert.deepEqual(advance(dead, 3 * dt, idle).events, []);
});

test('seeded runs produce the same event stream across frame rates', () => {
  function run(frameSteps) {
    let game = step(initial(), start);
    const events = [];
    for (let i = 0; i < 720; i += frameSteps) {
      const next = advance(game, frameSteps * dt, (time) => ({ use: time === 0, right: time < 2 }));
      game = next.game;
      events.push(...next.events);
    }
    return events;
  }
  const events = run(1);
  assert.ok(events.length > 5);
  assert.deepEqual(run(4), events);
  assert.deepEqual(run(1), events);
});
