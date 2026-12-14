import { translate } from './i18n.js';

export function canRetry(game, dt = game.params.rules.step)
{
    return (game.state === 'dead' && game.deadTicks * dt >= game.params.rules.retryDelay);
}

export function deathCause(game, lang)
{
    return (translate(lang, 'death.cause.' + (game.deathCause ?? 'ember')));
}
