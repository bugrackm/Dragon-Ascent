import { STRINGS, translate } from './i18n.js';
import { hashString } from './rng.js';
import { markItemSeen, markZoneSeen } from './save.js';
import { zoneAtCamera, zoneId } from './theme.js';

export function speakerKey(lang, species, key)
{
    let candidate;

    if (!species || species === 'zeryn' || !key.startsWith('zeryn.'))
        return (key);
    candidate = species + key.slice('zeryn'.length);
    if (Object.hasOwn(STRINGS[lang] ?? STRINGS.en, candidate))
        return (candidate);
    return (key);
}

export function variantChooser(seed)
{
    return (function choose(index)
    {
        return (1 + hashString(seed + ':zeryn:' + index) % 3);
    });
}

export function createZeryn()
{
    return ({ welcomed: false, hurry: 'waiting', variant: 0, openingY: null, zone: 0 });
}

function zoneReaction(session, game, save)
{
    let zone;
    let id;
    let key;

    zone = zoneAtCamera(game.cameraY, session.openingY, game.params).zone;
    key = null;
    if (zone !== session.zone)
    {
        id = zoneId(zone);
        if (zoneId(session.zone) === 'nebula' && id === 'clouds' && !save.progress.lapSeen)
        {
            key = 'zeryn.lap';
            save = { ...save, progress: { ...save.progress, lapSeen: true } };
        }
        else if (zone > 0 && !save.progress.seenZones.includes(id))
        {
            key = 'zeryn.zone.' + id;
            save = markZoneSeen(save, id);
        }
        session = { ...session, zone };
    }
    return ({ session, save, key });
}

function runReaction(session, game, events, save)
{
    let event;
    let kind;
    let item;

    for (event of events)
    {
        if (event.type === 'speed_up' && session.hurry === 'waiting')
            session = { ...session, hurry: 'pending' };
        kind = event.type;
        if (event.type === 'pickup')
            kind = event.kind;
        else if (kind !== 'boost' && kind !== 'magnet')
            continue;
        if (!item && Object.hasOwn(STRINGS.en, 'zeryn.item.' + kind) && !save.progress.seenItems.includes(kind))
            item = kind;
    }
    // A pickup is transient. A simultaneous warning or zone can follow next frame.
    if (item)
        return ({ session, save: markItemSeen(save, item), key: 'zeryn.item.' + item });
    if (session.hurry === 'pending')
        return ({ session: { ...session, hurry: 'seen' }, save, key: 'zeryn.hurry' });
    return (zoneReaction(session, game, save));
}

function tutorialReaction(session, events, save, lang, portrait)
{
    let lines;
    let event;
    let key;

    lines = [];
    for (event of events)
    {
        if (event.type === 'say')
        {
            key = event.key;
            lines.push({ key, text: translate(lang, key), tutorial: true, hold: key.startsWith('tut2.'), portrait });
        }
        if (event.type === 'finish')
        {
            session = { ...session, welcomed: true };
            save = { ...save, progress: { ...save.progress, tutorialDone: true } };
        }
    }
    return ({ session, save, lines });
}

export function stepZeryn(session, game, events, save, lang, choose, portrait = game.params.dragonStage)
{
    let key;
    let line;
    let opening_y;
    let species;
    let event;

    if (game.tutorial && game.state === 'running')
        return (tutorialReaction(session, events, save, lang, portrait));
    if (game.state === 'ready')
    {
        for (event of events)
        {
            if (event.type === 'finish')
                return (tutorialReaction(session, events, save, lang, portrait));
        }
    }
    line = null;
    if (game.state === 'ready' && !session.welcomed)
    {
        session = { ...session, welcomed: true };
        key = 'zeryn.welcome.first';
        if (save.progress.tutorialDone && !game.tutorial)
        {
            key = 'zeryn.welcome.again.' + choose(session.variant);
            session = { ...session, variant: session.variant + 1 };
        }
    }
    else if (game.state === 'running')
    {
        if (session.openingY === null)
        {
            opening_y = -game.params.rules.groundScreenFraction * game.viewHeight;
            session = { ...session, openingY: opening_y };
        }
        ({ session, save, key } = runReaction(session, game, events, save));
    }
    else if (game.state === 'dead')
    {
        for (event of events)
        {
            if (event.type === 'death')
            {
                if (event.cause && event.cause !== 'ember')
                    key = 'zeryn.death.' + event.cause;
                else
                {
                    key = 'zeryn.death.' + choose(session.variant);
                    session = { ...session, variant: session.variant + 1 };
                }
                session = { ...session, openingY: null, zone: 0 };
                break;
            }
        }
    }
    if (key)
    {
        species = game.tutorial ? 'zeryn' : game.params.species;
        key = speakerKey(lang, species, key);
        line = { key, text: translate(lang, key), portrait, species };
    }
    if (line && game.tutorial)
        line.tutorial = true;
    return ({ session, save, line });
}
