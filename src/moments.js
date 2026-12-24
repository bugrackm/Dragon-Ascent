import { zoneAtCamera } from './theme.js';

// How close the Kor has to get, and how far and how fast the dragon has to leave it, to count as an escape.
const PERIL = 0.8;
const SAFE = 0.45;
const ESCAPE_WINDOW = 1.5;
const ESCAPE_REST = 6;

export const ARRIVAL_TIME = 2.4;
export const ESCAPE_TIME = 0.9;

function createMoments(game)
{
    return ({
        openingY: game.cameraY,
        zone: zoneAtCamera(game.cameraY, game.cameraY, game.params).zone,
        perilTick: null, arrival: null, escape: null,
    });
}

// Watches a run for the beats worth celebrating. It only reads the game, so it can never change how it plays.
export function stepMoments(game)
{
    let moments;
    let events;
    let zone;
    let step;

    if (game.tutorial || game.grounded || game.state !== 'running')
        return (game);
    moments = game.moments ?? createMoments(game);
    step = game.params.rules.step;
    events = [];
    zone = zoneAtCamera(game.cameraY, moments.openingY, game.params).zone;
    if (zone !== moments.zone)
    {
        moments = { ...moments, zone, arrival: { zone, tick: game.tick } };
        events.push({ type: 'zone_enter', zone });
    }
    if (game.danger >= PERIL)
        moments = { ...moments, perilTick: game.tick };
    else if (moments.perilTick !== null && game.danger <= SAFE)
    {
        if ((game.tick - moments.perilTick) * step <= ESCAPE_WINDOW
            && (!moments.escape || (game.tick - moments.escape.tick) * step >= ESCAPE_REST))
        {
            moments = { ...moments, escape: { tick: game.tick, x: game.player.x, y: game.player.y } };
            events.push({ type: 'escape' });
        }
        moments = { ...moments, perilTick: null };
    }
    if (events.length)
        return ({ ...game, moments, events: [...game.events, ...events] });
    if (moments === game.moments)
        return (game);
    return ({ ...game, moments });
}
