import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParams } from '../src/params.js';
import { clearSave, loadSave, markItemSeen, markZoneSeen, writeSave } from '../src/save.js';

const KEY = 'dragon-ascent.save';
const EMPTY = {
    version: 1,
    settings: { lang: null },
    progress: { tutorialDone: false, seenItems: [], seenZones: [], lapSeen: false },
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
    save.progress.tutorialDone = true;
    save.progress.seenItems.push('wings');
    save.progress.seenZones.push('night');
    save.progress.lapSeen = true;
    assert.deepEqual(loadSave(storage), EMPTY);
    writeSave(storage, save);
    assert.deepEqual(JSON.parse(storage.getItem(KEY)), save);
    assert.deepEqual(loadSave(storage), save);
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

test('broken JSON and unsupported versions preserve the exact raw value', () =>
{
    let storage;
    let raw;

    storage = fakeStorage();
    for (raw of ['{oops', '', 'null', '{}', '  {"version":2} '])
    {
        storage.setItem(KEY, raw);
        assert.deepEqual(loadSave(storage), EMPTY);
        assert.equal(storage.getItem(KEY + '.bak'), raw);
    }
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
    assert.equal(loadSave(storage).settings.music, undefined);
});
