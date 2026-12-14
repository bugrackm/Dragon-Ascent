import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backdropLayout } from '../src/render/backdrop-layout.js';
import { SLABS } from '../src/world-frames.js';
import { slabContrast } from './contrast.mjs';
import { parseParams, tuningEntries } from '../src/params.js';
import { farGeometry, zoneAtCamera, zoneAtFloor, zoneEntryCamera, zoneName, zonePalette } from '../src/theme.js';

test('zones start at the new boundaries and blend over the final twelve floors', () =>
{
    let p;
    let zone;
    let end;
    let ends;

    p = parseParams();
    ends = [100, 250, 450, 700, 1000, 1350, 1750, 2200, 2700, 3250];
    assert.deepEqual(zoneAtFloor(0, p), { zone: 0, blend: 0 });
    for (zone = 0; zone < ends.length; zone++)
    {
        end = ends[zone];
        assert.deepEqual(zoneAtFloor(end - 12, p), { zone, blend: 0 });
        assert.deepEqual(zoneAtFloor(end - 6, p), { zone, blend: 0.5 });
        assert.equal(zoneAtFloor(end - 0.1, p).zone, zone);
        assert.ok(Math.abs(zoneAtFloor(end - 0.1, p).blend - (1 - 0.1 / 12)) < 1e-12);
        assert.deepEqual(zoneAtFloor(end, p), { zone: zone + 1, blend: 0 });
        assert.equal(zoneEntryCamera(zone + 1, 0, p), -end * p.floorGap);
    }
});

test('camera height uses the configured floor gap and reverses through the same fade', () =>
{
    let gap;
    let p;
    let opening_y;
    let entry_y;

    opening_y = -800;
    for (gap of [120, 150])
    {
        p = parseParams(`?kat=${gap}`);
        entry_y = zoneEntryCamera(1, opening_y, p);
        assert.deepEqual(zoneAtCamera(entry_y + 6 * gap, opening_y, p), { zone: 0, blend: 0.5 });
        assert.deepEqual(zoneAtCamera(entry_y, opening_y, p), { zone: 1, blend: 0 });
        assert.deepEqual(zoneAtCamera(entry_y + 9 * gap, opening_y, p), { zone: 0, blend: 0.25 });
        p = parseParams(`?kat=${gap}&bolgehiz=50`);
        assert.deepEqual(zoneAtCamera(opening_y, opening_y, p), { zone: 0, blend: 0 });
        assert.deepEqual(zoneAtCamera(zoneEntryCamera(1, opening_y, p), opening_y, p), { zone: 1, blend: 0 });
    }
});

test('sky laps repeat Clouds through Nebula and rotate the entire palette', () =>
{
    let ids;
    let zone;
    let original;
    let rotated;

    ids = ['valley', 'clouds', 'sunset', 'storm', 'night', 'aurora', 'space', 'nebula'];
    assert.equal(zonePalette(0).id, ids[0]);
    for (zone = 1; zone <= 7; zone++)
    {
        original = zonePalette(zone);
        rotated = zonePalette(zone + 7);
        assert.equal(original.id, ids[zone]);
        assert.equal(rotated.id, original.id);
        assert.equal(rotated.rotation, 45);
        assert.notDeepEqual(rotated.sky, original.sky);
        assert.notEqual(rotated.ink, original.ink);
        assert.equal(zonePalette(zone + 14).rotation, 90);
        assert.deepEqual(zonePalette(zone + 56), original);
    }
    assert.equal(zoneName(6, 'en'), 'Edge of Space');
    assert.equal(zoneName(13, 'tr'), 'Uzayın Kıyısı');
});

test('preview parameters clamp, appear in tuning, and scale zone lengths and fades together', () =>
{
    let p;
    let entries;
    let entry;

    p = parseParams('?bolge=2.6&bolgehiz=10');
    assert.equal(p.zoneOffset, 3);
    assert.equal(p.zoneSpeed, 10);
    assert.deepEqual(zoneAtFloor(0, p), { zone: 3, blend: 0 });
    assert.deepEqual(zoneAtFloor(24.4, p), { zone: 3, blend: 0.5 });
    assert.deepEqual(zoneAtFloor(25, p), { zone: 4, blend: 0 });
    entries = {};
    for (entry of tuningEntries(p))
        entries[entry.key] = entry;
    assert.deepEqual(entries.bolge, { key: 'bolge', value: '3', changed: true });
    assert.deepEqual(entries.bolgehiz, { key: 'bolgehiz', value: '10', changed: true });
    p = parseParams('?bolgehiz=10');
    assert.deepEqual(zoneAtFloor(9.4, p), { zone: 0, blend: 0.5 });
    assert.deepEqual(zoneAtFloor(10, p), { zone: 1, blend: 0 });
    assert.deepEqual(zoneAtFloor(25, p), { zone: 2, blend: 0 });
    assert.deepEqual(zoneAtFloor(45, p), { zone: 3, blend: 0 });
    p = parseParams('?bolge=19&bolgehiz=100');
    assert.equal(p.zoneOffset, 15);
    assert.equal(p.zoneSpeed, 50);
    assert.equal(zoneAtFloor(17, p).zone, 16);
    p = parseParams('?bolge=-2&bolgehiz=-4');
    assert.equal(p.zoneOffset, 0);
    assert.equal(p.zoneSpeed, 1);
    assert.deepEqual(parseParams('?bolge=no&bolgehiz='), parseParams());
});

test('each slab has a visible edge against every sky stop in every hue lap', () =>
{
    let zone;
    let art;
    let stop;
    let name;
    let ratio;

    for (zone = 0; zone <= 56; zone++)
    {
        art = zonePalette(zone);
        for (stop of art.sky)
        {
            for (name of Object.keys(SLABS))
            {
                ratio = slabContrast(SLABS[name], stop);
                assert.ok(ratio >= 3, `${name} on ${art.id} +${art.rotation} ${stop}: ${ratio}:1`);
            }
        }
    }
});

test('far scenery is deterministic and specific to its seed and zone', () =>
{
    let items;

    items = backdropLayout('clouds', farGeometry('tower', 1));
    assert.deepEqual(items, backdropLayout('clouds', farGeometry('tower', 1)));
    assert.notDeepEqual(items, backdropLayout('clouds', farGeometry('other tower', 1)));
    assert.notDeepEqual(items, backdropLayout('clouds', farGeometry('tower', 8)));
});
