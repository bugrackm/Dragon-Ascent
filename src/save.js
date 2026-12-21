import { WARDENS, wardenCard } from './boss/wardens.js';
import { STAGES, UPGRADES } from './evolution.js';
import { LANGUAGES } from './i18n.js';
import { MENU_THEMES } from './theme.js';
import { available, selectedStage, SPECIES } from './species.js';

function dragonProgress()
{
    let dragons;
    let id;

    dragons = { zeryn: { stage: 0, hatched: true } };
    for (id of Object.keys(SPECIES))
        if (id !== 'zeryn')
            dragons[id] = { stage: 0, unlocked: false, hatched: false };
    return (dragons);
}

const SAVE_KEY = 'dragon-ascent.save';
const BACKUP_KEY = SAVE_KEY + '.bak';
const LEGACY_MUTE_KEY = 'dj2-muted';
const read_only_storage = new WeakSet();

function defaults()
{
    return ({
        version: 3,
        settings: { lang: null, theme: 'auto', music: 0.5, sfx: 0.5, muted: false },
        wallet: { scales: 0 },
        dragon: { selected: 'zeryn' },
        dragons: dragonProgress(),
        upgrades: { magnetTime: 0, magnetRadius: 0 },
        stats: { bestFloor: 0, runs: 0, scalesEarned: 0 },
        progress: { bestChain: 0, introSeen: false, tutorialDone: false, seenItems: [], seenZones: [], lapSeen: false },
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

function count(value, max = Number.MAX_SAFE_INTEGER)
{
    if (!Number.isFinite(value))
        return (0);
    return (Math.min(max, Math.max(0, Math.floor(value))));
}

function restoreWardens(progress, records)
{
    let id;
    let record;
    let time;

    for ({ id } of WARDENS)
    {
        record = records?.[id];
        if (record?.beaten !== true)
            continue;
        time = record.bestTime;
        if (!Number.isFinite(time) || time <= 0)
            time = null;
        progress.wardens ??= {};
        progress.wardens[id] = { beaten: true, bestTime: time };
    }
}

function restoreDragons(save, data)
{
    let id;
    let dragon;

    for (id of Object.keys(SPECIES))
    {
        dragon = data.dragons?.[id];
        if (id !== 'zeryn' && SPECIES[id].playable)
            save.dragons[id].unlocked = dragon?.unlocked === true
                || save.progress.wardens?.[SPECIES[id].warden]?.beaten === true;
        if (available(save, id))
        {
            save.dragons[id].stage = count(dragon?.stage, STAGES.length - 1);
            save.dragons[id].hatched = id === 'zeryn' || dragon?.hatched === true;
        }
    }
    id = data.dragon?.selected;
    if (typeof id === 'string' && available(save, id))
        save.dragon.selected = id;
}

function restore(save, data)
{
    let settings;
    let progress;
    let key;

    settings = data.settings;
    if (LANGUAGES.includes(settings?.lang))
        save.settings.lang = settings.lang;
    if (MENU_THEMES.includes(settings?.theme))
        save.settings.theme = settings.theme;
    for (key of ['music', 'sfx'])
    {
        if (Number.isFinite(settings?.[key]))
            save.settings[key] = Math.min(1, Math.max(0, settings[key]));
    }
    save.settings.muted = settings?.muted === true;
    save.wallet.scales = count(data.wallet?.scales);
    for (key of Object.keys(UPGRADES))
        save.upgrades[key] = count(data.upgrades?.[key], UPGRADES[key].values.length - 1);
    for (key of Object.keys(save.stats))
        save.stats[key] = count(data.stats?.[key]);
    progress = data.progress;
    save.progress.bestChain = count(progress?.bestChain);
    save.progress.introSeen = progress?.introSeen === true;
    save.progress.tutorialDone = progress?.tutorialDone === true;
    save.progress.lapSeen = progress?.lapSeen === true;
    restoreWardens(save.progress, progress?.wardens);
    restoreDragons(save, data);
    if (progress?.bossUnlocked === true || save.stats.bestFloor >= 200)
        save.progress.bossUnlocked = true;
    save.progress.seenItems = seenIds(progress?.seenItems);
    save.progress.seenZones = seenIds(progress?.seenZones);
    if (Number.isFinite(progress?.pendingRun?.coins) && Number.isFinite(progress.pendingRun.floor))
        save.progress.pendingRun = { coins: count(progress.pendingRun.coins), floor: count(progress.pendingRun.floor) };
}

function migrateMute(storage, save, settings)
{
    let legacy;

    legacy = storage?.getItem(LEGACY_MUTE_KEY);
    if (legacy == null || read_only_storage.has(storage))
        return;
    if (typeof settings?.muted !== 'boolean')
    {
        save.settings.muted = legacy === 'true';
        if (!writeSave(storage, save))
            return;
    }
    storage.removeItem?.(LEGACY_MUTE_KEY);
}

export function loadSave(storage)
{
    let raw;
    let data;
    let save;

    save = defaults();
    try
    {
        raw = storage?.getItem(SAVE_KEY);
        if (raw != null)
            data = JSON.parse(raw);
        if (data?.version === 1 || data?.version === 2)
        {
            data.dragons = { zeryn: { stage: data.dragon?.stage } };
            data.dragon = { selected: 'zeryn' };
            data.version = save.version;
        }
        if (typeof data?.version === 'number' && data.version > save.version)
            read_only_storage.add(storage);
        if (data?.version === save.version)
            restore(save, data);
    }
    catch
    {
        if (raw == null)
            return (save);
    }
    if (typeof raw === 'string' && data?.version !== save.version)
    {
        try
        {
            if (storage.getItem(BACKUP_KEY) == null)
                storage.setItem(BACKUP_KEY, raw);
        }
        catch {}
        return (save);
    }
    try
    {
        migrateMute(storage, save, data?.settings);
    }
    catch {}
    if (save.progress.pendingRun)
    {
        save = settlePendingRun(save);
        writeSave(storage, save);
    }
    return (save);
}

export function writeSave(storage, save)
{
    if (!storage || read_only_storage.has(storage))
        return (false);
    try
    {
        storage.setItem(SAVE_KEY, JSON.stringify(save));
        return (true);
    }
    catch {}
    return (false);
}

export function createSaveStore(storage)
{
    let current;

    current = loadSave(storage);
    return ({
        get current()
        {
            return (current);
        },
        update(next)
        {
            if (current === next)
                return;
            current = next;
            writeSave(storage, current);
        },
    });
}

function runProgress(progress, game)
{
    let best;

    best = count(game.chain?.best);
    if (best > progress.bestChain)
        progress = { ...progress, bestChain: best };
    if (game.floor >= 200 && !progress.bossUnlocked)
        return ({ ...progress, bossUnlocked: true });
    return (progress);
}

export function checkpointRun(save, game)
{
    let pending;
    let coins;
    let floor;
    let progress;

    if (game.mode !== 'normal' || game.state !== 'running')
        return (save);
    ({ coins, floor } = game);
    progress = runProgress(save.progress, game);
    pending = progress.pendingRun;
    if (progress === save.progress && pending?.coins === coins && pending.floor === floor)
        return (save);
    return ({ ...save, progress: { ...progress, pendingRun: { coins, floor } } });
}

export function clearPendingRun(save)
{
    let progress;

    if (!save.progress.pendingRun)
        return (save);
    progress = { ...save.progress };
    delete progress.pendingRun;
    return ({ ...save, progress });
}

function settlePendingRun(save)
{
    if (!save.progress.pendingRun)
        return (save);
    return (addRun(clearPendingRun(save), save.progress.pendingRun));
}

export function bankRun(save, game)
{
    if (game.mode !== 'normal' || game.state !== 'dead')
        return (save);
    return (addRun(settlePendingRun(save), game));
}

function addRun(save, game)
{
    let stats;
    let scales;

    stats = save.stats;
    scales = count(save.wallet.scales + game.coins);
    return ({
        ...save, progress: runProgress(save.progress, game),
        wallet: { ...save.wallet, scales },
        stats: {
            ...stats,
            bestFloor: Math.max(stats.bestFloor, game.floor),
            runs: count(stats.runs + 1),
            scalesEarned: count(stats.scalesEarned + game.coins),
        },
    });
}

export function bankVictory(save, id, time, reward)
{
    let card;
    let records;
    let best;
    let scales;
    let earned;
    let dragons;
    let species;

    card = wardenCard(save.progress, id, selectedStage(save));
    if (!card?.enabled || !card.unlocked)
        return (save);
    dragons = save.dragons;
    for (species of Object.values(SPECIES))
    {
        if (species.playable && species.warden === id && !card.beaten && !available(save, species.id))
            dragons = { ...dragons, [species.id]: { stage: 0, unlocked: true, hatched: false } };
    }
    reward ??= card.reward;
    records = save.progress.wardens;
    best = Math.min(records?.[id]?.bestTime ?? Infinity, time);
    records = { ...records, [id]: { beaten: true, bestTime: best } };
    scales = count(save.wallet.scales + reward);
    earned = count(save.stats.scalesEarned + reward);
    return ({
        ...save, dragons,
        wallet: { ...save.wallet, scales },
        stats: { ...save.stats, scalesEarned: earned },
        progress: { ...save.progress, wardens: records },
    });
}

export function pendingHatch(save)
{
    let id;

    for (id of Object.keys(SPECIES))
        if (save.dragons[id].unlocked && !save.dragons[id].hatched)
            return (id);
    return (null);
}

export function markHatched(save, id)
{
    let dragon;

    dragon = save.dragons[id];
    if (!dragon?.unlocked || dragon.hatched)
        return (save);
    return ({ ...save, dragons: { ...save.dragons, [id]: { ...dragon, hatched: true } } });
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

export function resetProgress(save)
{
    return ({ ...defaults(), settings: save.settings });
}
