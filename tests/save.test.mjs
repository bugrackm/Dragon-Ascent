import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParams } from '../src/params.js';
import {
    bankRun, bankVictory, checkpointRun, clearSave, loadSave, markHatched, markItemSeen, markZoneSeen,
    pendingHatch, writeSave,
} from '../src/save.js';

const KEY = 'dragon-ascent.save';
const EMPTY = {
    version: 3,
    settings: { lang: null, theme: 'auto', flight: 'stick', music: 0.5, sfx: 0.5, muted: false },
    wallet: { scales: 0 },
    dragon: { selected: 'zeryn' },
    dragons: {
        zeryn: { stage: 0, hatched: true },
        orhun: { stage: 0, unlocked: false, hatched: false },
        sema: { stage: 0, unlocked: false, hatched: false },
        bora: { stage: 0, unlocked: false, hatched: false },
    },
    upgrades: { magnetTime: 0, magnetRadius: 0 },
    stats: { bestFloor: 0, runs: 0, scalesEarned: 0 },
    progress: { bestChain: 0, introSeen: false, tutorialDone: false, seenItems: [], seenZones: [], lapSeen: false },
};

function fakeStorage()
{
    let data;

    data = new Map();
    return ({
        getItem: data.get.bind(data),
        setItem: data.set.bind(data),
        removeItem: data.delete.bind(data),
    });
}

test('empty storage gives independent defaults and a complete save round trips', () =>
{
    let storage;
    let save;

    storage = fakeStorage();
    save = loadSave(storage);
    assert.deepEqual(save, EMPTY);
    save.settings.lang = 'tr';
    save.progress.introSeen = true;
    save.progress.tutorialDone = true;
    save.progress.seenItems.push('wings');
    save.progress.seenZones.push('night');
    save.progress.lapSeen = true;
    assert.deepEqual(loadSave(storage), EMPTY);
    writeSave(storage, save);
    assert.deepEqual(JSON.parse(storage.getItem(KEY)), save);
    assert.deepEqual(loadSave(storage), save);
});

test('Zeryn is always hatched and only a true flag completes an unlocked hatch', () =>
{
    let storage;
    let save;
    let next;

    storage = fakeStorage();
    save = loadSave(storage);
    assert.equal(pendingHatch(save), null);
    assert.equal(markHatched(save, 'orhun'), save);
    save.dragons.zeryn.hatched = false;
    save.dragons.orhun = { unlocked: true, stage: 2, hatched: 'true' };
    writeSave(storage, save);
    save = loadSave(storage);
    assert.equal(save.dragons.zeryn.hatched, true);
    assert.equal(markHatched(save, 'zeryn'), save);
    assert.equal(pendingHatch(save), 'orhun');
    next = markHatched(save, 'orhun');
    assert.equal(save.dragons.orhun.hatched, false);
    assert.deepEqual(next.dragons.orhun, { unlocked: true, stage: 2, hatched: true });
    assert.equal(markHatched(next, 'orhun'), next);
    assert.equal(pendingHatch(next), null);
});

test('each missing or malformed field falls back independently', () =>
{
    let storage;

    storage = fakeStorage();
    writeSave(storage, { version: 1, settings: null, progress: { tutorialDone: true }, future: 1 });
    assert.deepEqual(loadSave(storage), { ...EMPTY, progress: { ...EMPTY.progress, tutorialDone: true } });
    writeSave(storage, {
        version: 1, settings: { lang: 'de' },
        progress: { tutorialDone: 1, seenItems: 'fire', seenZones: [null, 'storm', 5, 'storm'], lapSeen: 'true' },
    });
    assert.deepEqual(loadSave(storage), { ...EMPTY, progress: { ...EMPTY.progress, seenZones: ['storm'] } });
    assert.equal(storage.getItem(KEY + '.bak'), undefined);
});

test('the first bad save is backed up verbatim and later bad loads keep that copy', () =>
{
    let storage;
    let raw;

    for (raw of ['{oops', '', 'null', '{}', '  {"version":0} '])
    {
        storage = fakeStorage();
        storage.setItem(KEY, raw);
        assert.deepEqual(loadSave(storage), EMPTY);
        assert.equal(storage.getItem(KEY + '.bak'), raw);
        storage.setItem(KEY, '{other bad save');
        assert.deepEqual(loadSave(storage), EMPTY);
        assert.equal(storage.getItem(KEY + '.bak'), raw);
    }
});

test('a newer save loads defaults and ignores writes for the session', () =>
{
    let storage;
    let raw;
    let save;

    storage = fakeStorage();
    raw = '  {"version":4,"settings":{"lang":"tr"},"future":"keep me"} ';
    storage.setItem(KEY, raw);
    save = loadSave(storage);
    assert.deepEqual(save, EMPTY);
    writeSave(storage, markItemSeen(save, 'fire'));
    writeSave(storage, { ...save, progress: { ...save.progress, tutorialDone: true } });
    assert.equal(storage.getItem(KEY), raw);
});

test('blocked reads, writes and backup failures are safe', () =>
{
    let storage;

    function blocked()
    {
        throw new Error('denied');
    }

    storage = { getItem: blocked, setItem: blocked, removeItem: blocked };
    assert.deepEqual(loadSave(storage), EMPTY);
    assert.doesNotThrow(() => writeSave(storage, EMPTY));
    assert.doesNotThrow(() => clearSave(storage));
    storage.getItem = () => 'bad';
    assert.deepEqual(loadSave(storage), EMPTY);
});

test('seen helpers copy progress only on the first encounter', () =>
{
    let save;
    let item;
    let zone;

    save = loadSave(null);
    item = markItemSeen(save, 'fire');
    zone = markZoneSeen(item, 'clouds');
    assert.deepEqual(save, EMPTY);
    assert.deepEqual(item.progress.seenZones, []);
    assert.deepEqual(zone.progress.seenItems, ['fire']);
    assert.deepEqual(zone.progress.seenZones, ['clouds']);
    assert.equal(markItemSeen(zone, 'fire'), zone);
    assert.equal(markZoneSeen(zone, 'clouds'), zone);
});

test('only sifirla=1 requests reset and clearing the save leaves mute alone', () =>
{
    let storage;

    assert.equal(parseParams('?sifirla=1').resetSave, true);
    assert.equal(parseParams('?sifirla=2').resetSave, false);
    assert.equal(parseParams().resetSave, false);
    storage = fakeStorage();
    storage.setItem('dj2-muted', 'true');
    writeSave(storage, markItemSeen(EMPTY, 'dash'));
    clearSave(storage);
    assert.equal(storage.getItem(KEY), undefined);
    assert.equal(storage.getItem('dj2-muted'), 'true');
});

test('old saves retain both stored volume levels without a rewrite', () =>
{
    let storage;
    let raw;
    let version;

    storage = fakeStorage();
    for (version of [1, 2])
    {
        raw = JSON.stringify({ version, settings: { music: 0.7, sfx: 1 } });
        storage.setItem(KEY, raw);
        assert.deepEqual(loadSave(storage).settings, { ...EMPTY.settings, music: 0.7, sfx: 1 });
        assert.equal(storage.getItem(KEY), raw);
    }
});

test('saved music survives loading and clamps to the volume range', () =>
{
    let storage;

    storage = fakeStorage();
    for (const value of [0, 0.7, 1, -1, 2])
    {
        writeSave(storage, { ...EMPTY, settings: { music: value } });
        assert.equal(loadSave(storage).settings.music, Math.max(0, Math.min(1, value)));
    }
    writeSave(storage, { ...EMPTY, settings: { music: '0.7' } });
    assert.equal(loadSave(storage).settings.music, 0.5);
});

test('v1 progress survives new defaults and economy fields clamp independently', () =>
{
    let storage;
    let save;

    storage = fakeStorage();
    writeSave(storage, { version: 1, settings: { lang: 'tr' }, progress: { tutorialDone: true } });
    assert.deepEqual(loadSave(storage), {
        ...EMPTY,
        settings: { ...EMPTY.settings, lang: 'tr' },
        progress: { ...EMPTY.progress, tutorialDone: true },
    });
    writeSave(storage, {
        version: 1,
        settings: { music: -1, sfx: 4, muted: 'true' },
        wallet: { scales: -8 },
        dragon: { stage: 9 },
        upgrades: { magnetTime: 6, magnetRadius: -1 },
        stats: { runs: 2.9, bestFloor: '70', scalesEarned: 1e30 },
    });
    save = loadSave(storage);
    assert.deepEqual(save.settings, { lang: null, theme: 'auto', flight: 'stick', music: 0, sfx: 1, muted: false });
    assert.equal(save.wallet.scales, 0);
    assert.equal(save.dragons.zeryn.stage, 3);
    assert.deepEqual(save.upgrades, { magnetTime: 5, magnetRadius: 0 });
    assert.deepEqual(save.stats, { runs: 2, bestFloor: 0, scalesEarned: Number.MAX_SAFE_INTEGER });
});

test('legacy mute migrates once, keeping v1 settings and respecting subsequent changes', () =>
{
    let storage;
    let save;

    storage = fakeStorage();
    writeSave(storage, { version: 1, settings: { music: 0.35 }, wallet: { scales: 17 } });
    storage.setItem('dj2-muted', 'true');
    save = loadSave(storage);
    assert.equal(storage.getItem('dj2-muted'), undefined);
    assert.equal(save.settings.muted, true);
    assert.equal(save.settings.music, 0.35);
    assert.equal(save.wallet.scales, 17);
    assert.deepEqual(loadSave(storage), save);
    save.settings.muted = false;
    writeSave(storage, save);
    storage.setItem('dj2-muted', 'true');
    assert.equal(loadSave(storage).settings.muted, false);
    assert.equal(storage.getItem('dj2-muted'), undefined);
});

test('a blocked migration keeps legacy mute for the next load', () =>
{
    let storage;

    storage = fakeStorage();
    storage.setItem('dj2-muted', 'true');
    storage.setItem = () =>
    {
        throw new Error('denied');
    };
    assert.equal(loadSave(storage).settings.muted, true);
    assert.equal(storage.getItem('dj2-muted'), 'true');
});

test('only normal deaths bank final scales and run floors, separate from session best', () =>
{
    let game;
    let save;
    let next;

    game = { mode: 'normal', state: 'dead', floor: 90, best: 105, coins: 12 };
    save = loadSave(null);
    assert.equal(bankRun(save, { ...game, mode: 'tutorial' }), save);
    assert.equal(bankRun(save, { ...game, state: 'running' }), save);
    next = bankRun(save, game);
    assert.deepEqual(save, EMPTY);
    assert.equal(next.wallet.scales, 12);
    assert.deepEqual(next.stats, { bestFloor: 90, runs: 1, scalesEarned: 12 });
    next = bankRun({ ...next, wallet: { scales: 2 } }, { ...game, floor: 40, coins: 5 });
    assert.equal(next.wallet.scales, 7);
    assert.deepEqual(next.stats, { bestFloor: 90, runs: 2, scalesEarned: 17 });
});

test('v3 saves preserve existing data and normalise the new chain record', () =>
{
    let storage;
    let save;
    let value;
    let expected;

    storage = fakeStorage();
    save = loadSave();
    save.wallet.scales = 78;
    save.stats.bestFloor = 123;
    save.progress.seenItems = ['fire'];
    delete save.progress.bestChain;
    writeSave(storage, save);
    assert.deepEqual(loadSave(storage), { ...save, progress: { ...save.progress, bestChain: 0 } });
    for ([value, expected] of [[-1, 0], ['7', 0], [null, 0], [7.8, 7], [1e30, Number.MAX_SAFE_INTEGER]])
    {
        save.progress.bestChain = value;
        writeSave(storage, save);
        assert.equal(loadSave(storage).progress.bestChain, expected);
    }
});

test('checkpointing a longer chain at the same floor preserves it across reload', () =>
{
    let storage;
    let game;
    let save;

    storage = fakeStorage();
    game = { mode: 'normal', state: 'running', coins: 2, floor: 30, chain: { best: 4 } };
    save = checkpointRun(loadSave(), game);
    game.chain.best = 7;
    save = checkpointRun(save, game);
    assert.equal(checkpointRun(save, game), save);
    writeSave(storage, save);
    assert.equal(loadSave(storage).progress.bestChain, 7);
});

test('loading a pending run settles wallet and statistics exactly once', () =>
{
    let storage;
    let save;
    let restored;

    storage = fakeStorage();
    save = loadSave();
    save.progress.pendingRun = { coins: 9, floor: 205 };
    writeSave(storage, save);
    restored = loadSave(storage);
    assert.equal(restored.wallet.scales, 9);
    assert.deepEqual(restored.stats, { bestFloor: 205, runs: 1, scalesEarned: 9 });
    assert.equal(restored.progress.bossUnlocked, true);
    assert.equal(restored.progress.pendingRun, undefined);
    assert.deepEqual(loadSave(storage), restored);
    assert.deepEqual(JSON.parse(storage.getItem(KEY)), restored);
});

test('banking a new run also collects an older pending run', () =>
{
    let save;
    let banked;

    save = loadSave();
    save.progress.pendingRun = { coins: 9, floor: 205 };
    banked = bankRun(save, { mode: 'normal', state: 'dead', coins: 4, floor: 18 });
    assert.equal(banked.wallet.scales, 13);
    assert.deepEqual(banked.stats, { bestFloor: 205, runs: 2, scalesEarned: 13 });
    assert.equal(banked.progress.pendingRun, undefined);
});

test('bankVictory ignores a locked Warden', () =>
{
    let save;

    save = loadSave();
    assert.equal(bankVictory(save, 'meander', 50, 150), save);
    save.progress.bossUnlocked = true;
    assert.equal(bankVictory(save, 'thunderanvil', 70, 400), save);
});

test('a repeated floor 200 snapshot also repairs a missing unlock', () =>
{
    let save;
    let game;

    save = loadSave();
    save.progress.pendingRun = { coins: 9, floor: 200 };
    game = { mode: 'normal', state: 'running', coins: 9, floor: 200 };
    assert.equal(checkpointRun(save, game).progress.bossUnlocked, true);
});
