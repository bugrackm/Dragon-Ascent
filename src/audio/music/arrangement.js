import { bossArrangement } from './boss.js';
import { TOWER_BPM } from './score.js';

export const ZONES = {
    valley: { pad: 'strings', bass: 'whole', arp: null, melody: 'flute', drums: null, warm: true },
    clouds: { pad: 'pad', bass: 'fifths', arp: 'celesta', melody: 'celesta', drums: null },
    sunset: { pad: 'strings', bass: 'fifths', arp: 'pluck', melody: 'horn', drums: null, warm: true },
    storm: { pad: 'pad', bass: 'drive', arp: 'metal', melody: 'horn', drums: 'both' },
    night: { pad: 'pad', bass: 'fifths', arp: 'piano', melody: 'bell', drums: 'hat' },
    aurora: { pad: 'choir', bass: 'fifths', arp: 'glass', melody: 'flute', drums: null },
    space: { pad: 'pad', bass: 'whole', arp: 'glass', melody: 'glass', drums: null },
    nebula: { pad: 'choir', bass: 'drive', arp: 'celesta', melody: 'celesta', drums: 'both' },
};

function quiet(state)
{
    return (state === 'ready' || state === 'menu' || state === 'tutorial');
}

export function inRun(state)
{
    return (!quiet(state.state) && !quiet(state.mode) && state.state !== 'dead');
}

export function arrangement(state)
{
    let zone, parts, counter, calm, running;

    if (state.mode === 'boss')
        return (bossArrangement(state));
    calm = quiet(state.state) || quiet(state.mode);
    zone = state.zone;
    if (calm || !Object.hasOwn(ZONES, zone))
        zone = 'valley';
    parts = ZONES[zone];
    counter = null;
    if (!calm && state.lap >= 2)
        counter = parts.warm ? 'horn' : 'choir';
    running = inRun(state);
    return ({
        ...parts, zone, counter, bpm: TOWER_BPM, step: 0.5,
        danger: running && state.danger >= 0.72,
        fill: running && Boolean(state.fill),
    });
}

export function createDangerGate()
{
    let active, below_since;

    active = false;
    below_since = null;
    return (function update(value, seconds)
    {
        if (value === null)
        {
            active = false;
            below_since = null;
            return (false);
        }
        if (value >= 0.72)
            active = true;
        if (!active || value > 0.48)
            below_since = null;
        else
        {
            below_since ??= seconds;
            if (seconds >= below_since + 1.5)
                active = false;
        }
        return (active);
    });
}
