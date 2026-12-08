import { canRetry } from './game.js';

export function statusText(game, paused)
{
    let heading;

    if (paused)
        return ({ heading: 'Tap to continue', subheading: '' });
    if (game.state === 'dead')
    {
        heading = `Floor ${game.floor}`;
        if (canRetry(game))
            heading += ' — tap to retry';
        return ({ heading, subheading: `Best floor ${game.best} this session` });
    }
    return ({ heading: 'Hold left / right side to move', subheading: 'Tap to start' });
}
