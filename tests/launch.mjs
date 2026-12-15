import { createGame, stepGame } from '../src/game.js';

export function launch(seed, params, height)
{
    let game;
    let dt;

    dt = params.rules.step;
    game = stepGame(createGame(seed, params, height), { start: true }, dt);
    return (stepGame(game, { use: true }, dt));
}
