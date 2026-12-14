import { translate } from './i18n.js';

export function canRetry(game, dt = game.params.rules.step)
{
    return (game.state === 'dead' && game.deadTicks * dt >= game.params.rules.retryDelay);
}

export function statusText(game, paused, lang)
{
    let key;

    if (paused)
        return ({ heading: translate(lang, 'status.continue'), subheading: '' });
    if (game.state === 'dead')
    {
        key = 'status.dead_wait';
        if (canRetry(game))
            key = 'status.dead_retry';
        return ({ heading: translate(lang, key, { n: game.floor }),
            cause: translate(lang, 'death.cause.' + (game.deathCause ?? 'ember')),
            subheading: translate(lang, 'status.best', { n: game.best }) });
    }
    return ({ heading: translate(lang, 'status.move'), subheading: translate(lang, 'status.start') });
}
