import { resizeFight, stepFight } from './boss/fight.js';
import { resizeGame, stepGame } from './game.js';
import { stepMoments } from './moments.js';

export function resize(game, height)
{
  if (game.mode === 'boss')
    return (resizeFight(game, height));
  return (resizeGame(game, height));
}

export function advance(game, frameDt, input, p = game.params, on_step) {
  const dt = p.rules.step;
  const duration = Math.min(Math.max(frameDt, 0), p.rules.maxFrameDt);
  const total = game.accumulator + duration;
  const steps = Math.floor((total + 1e-9) / dt);
  const events = [];

  for (let i = 0; i < steps; i++) {
    // A script can supply input at exact simulation ticks for reproducible tests.
    const current = typeof input === 'function' ? input(game.tick * dt) : input;
    if (game.mode === 'boss')
    {
      if (i && typeof input !== 'function')
        game = stepFight(game, { ...current, dx: 0, dy: 0, dash: false });
      else
        game = stepFight(game, current);
      events.push(...game.events);
      continue;
    }
    if (i && (current.continue || current.start || current.use || current.swipe || current.slot !== undefined))
      game = stepGame(game, { ...current, continue: false, start: false, use: false, swipe: 0, slot: undefined }, dt);
    else
      game = stepGame(game, current, dt);
    game = stepMoments(game);
    events.push(...game.events);
    on_step?.(game);
  }

  const accumulator = Math.max(0, total - steps * dt);
  return { game: { ...game, accumulator }, alpha: accumulator / dt, steps, events };
}
