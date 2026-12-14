import { LANGUAGES } from './i18n.js';

const SAVE_KEY = 'dragon-ascent.save';
const BACKUP_KEY = SAVE_KEY + '.bak';
const read_only_storage = new WeakSet();

function defaults()
{
    return ({
        version: 1,
        settings: { lang: null },
        progress: { tutorialDone: false, seenItems: [], seenZones: [], lapSeen: false },
    });
}

function seenIds(values)
{
    let ids;
    let value;

    ids = new Set();
    if (Array.isArray(values))
    {
        for (value of values)
        {
            if (typeof value === 'string' && value.length)
                ids.add(value);
        }
    }
    return ([...ids]);
}

export function loadSave(storage)
{
    let raw;
    let data;
    let save;
    let progress;

    save = defaults();
    try
    {
        raw = storage?.getItem(SAVE_KEY);
        if (raw == null)
            return (save);
        data = JSON.parse(raw);
        if (typeof data?.version === 'number' && data.version > save.version)
            read_only_storage.add(storage);
        if (data?.version === save.version)
        {
            progress = data.progress;
            if (LANGUAGES.includes(data.settings?.lang))
                save.settings.lang = data.settings.lang;
            if (Number.isFinite(data.settings?.music))
                save.settings.music = Math.min(1, Math.max(0, data.settings.music));
            save.progress.tutorialDone = progress?.tutorialDone === true;
            save.progress.lapSeen = progress?.lapSeen === true;
            save.progress.seenItems = seenIds(progress?.seenItems);
            save.progress.seenZones = seenIds(progress?.seenZones);
            return (save);
        }
    }
    catch {}
    if (typeof raw === 'string')
    {
        try
        {
            if (storage.getItem(BACKUP_KEY) == null)
                storage.setItem(BACKUP_KEY, raw);
        }
        catch {}
    }
    return (save);
}

export function writeSave(storage, save)
{
    if (read_only_storage.has(storage))
        return;
    try
    {
        storage?.setItem(SAVE_KEY, JSON.stringify(save));
    }
    catch {}
}

export function clearSave(storage)
{
    try
    {
        storage?.removeItem(SAVE_KEY);
    }
    catch {}
}

function markSeen(save, field, id)
{
    let progress;
    let ids;

    progress = save.progress;
    ids = progress[field];
    if (ids.includes(id))
        return (save);
    return ({ ...save, progress: { ...progress, [field]: [...ids, id] } });
}

export function markItemSeen(save, kind)
{
    return (markSeen(save, 'seenItems', kind));
}

export function markZoneSeen(save, id)
{
    return (markSeen(save, 'seenZones', id));
}
