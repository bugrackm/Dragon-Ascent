import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParams, tuningEntries } from '../src/params.js';
import { farGeometry, zoneAtCamera, zoneAtFloor, zonePalette } from '../src/theme.js';

test('zone boundaries grow by fifty floors and blend over the final twelve', () =>
{
    let p;
    let zone;
    let end;
    let ends;

    p = parseParams();
    ends = [150, 350, 600, 900, 1250, 1650, 2100, 2600, 3150, 3750];
    assert.deepEqual(zoneAtFloor(0, p), { zone: 0, blend: 0 });
    for (zone = 0; zone < ends.length; zone++)
    {
        end = ends[zone];
        assert.deepEqual(zoneAtFloor(end - 12, p), { zone, blend: 0 });
        assert.deepEqual(zoneAtFloor(end - 6, p), { zone, blend: 0.5 });
        assert.equal(zoneAtFloor(end - 0.1, p).zone, zone);
        assert.ok(Math.abs(zoneAtFloor(end - 0.1, p).blend - (1 - 0.1 / 12)) < 1e-12);
        assert.deepEqual(zoneAtFloor(end, p), { zone: zone + 1, blend: 0 });
    }
});

test('camera height uses the configured floor gap and reverses through the same fade', () =>
{
    let gap;
    let p;
    let opening_y;

    opening_y = -800;
    for (gap of [120, 150])
    {
        p = parseParams(`?kat=${gap}`);
        assert.deepEqual(zoneAtCamera(-144 * gap, opening_y, p), { zone: 0, blend: 0.5 });
        assert.deepEqual(zoneAtCamera(-150 * gap, opening_y, p), { zone: 1, blend: 0 });
        assert.deepEqual(zoneAtCamera(-141 * gap, opening_y, p), { zone: 0, blend: 0.25 });
        p = parseParams(`?kat=${gap}&bolgehiz=50`);
        assert.deepEqual(zoneAtCamera(opening_y, opening_y, p), { zone: 0, blend: 0 });
        assert.deepEqual(zoneAtCamera(opening_y - 3 * gap, opening_y, p), { zone: 1, blend: 0 });
    }
});

test('sky laps repeat Clouds through Nebula and rotate the entire palette', () =>
{
    let names;
    let zone;
    let original;
    let rotated;

    names = ['Valley', 'Clouds', 'Sunset', 'Storm', 'Night', 'Aurora', 'Edge of Space', 'Nebula'];
    assert.equal(zonePalette(0).name, names[0]);
    for (zone = 1; zone <= 7; zone++)
    {
        original = zonePalette(zone);
        rotated = zonePalette(zone + 7);
        assert.equal(original.name, names[zone]);
        assert.equal(rotated.name, original.name);
        assert.equal(rotated.rotation, 45);
        assert.notDeepEqual(rotated.sky, original.sky);
        assert.notEqual(rotated.platform, original.platform);
        assert.equal(zonePalette(zone + 14).rotation, 90);
        assert.deepEqual(zonePalette(zone + 56), original);
    }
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
    assert.deepEqual(zoneAtFloor(29.4, p), { zone: 3, blend: 0.5 });
    assert.deepEqual(zoneAtFloor(30, p), { zone: 4, blend: 0 });
    entries = {};
    for (entry of tuningEntries(p))
        entries[entry.key] = entry;
    assert.deepEqual(entries.bolge, { key: 'bolge', value: '3', changed: true });
    assert.deepEqual(entries.bolgehiz, { key: 'bolgehiz', value: '10', changed: true });
    p = parseParams('?bolgehiz=10');
    assert.deepEqual(zoneAtFloor(14.4, p), { zone: 0, blend: 0.5 });
    assert.deepEqual(zoneAtFloor(15, p), { zone: 1, blend: 0 });
    assert.deepEqual(zoneAtFloor(35, p), { zone: 2, blend: 0 });
    assert.deepEqual(zoneAtFloor(60, p), { zone: 3, blend: 0 });
    p = parseParams('?bolge=19&bolgehiz=100');
    assert.equal(p.zoneOffset, 15);
    assert.equal(p.zoneSpeed, 50);
    assert.equal(zoneAtFloor(18, p).zone, 16);
    p = parseParams('?bolge=-2&bolgehiz=-4');
    assert.equal(p.zoneOffset, 0);
    assert.equal(p.zoneSpeed, 1);
    assert.deepEqual(parseParams('?bolge=no&bolgehiz='), parseParams());
});

function luminance(color)
{
    let weights;
    let result;
    let value;
    let i;

    weights = [0.2126, 0.7152, 0.0722];
    result = 0;
    for (i = 0; i < 3; i++)
    {
        value = parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
        if (value <= 0.04045)
            value /= 12.92;
        else
            value = ((value + 0.055) / 1.055) ** 2.4;
        result += weights[i] * value;
    }
    return (result);
}

test('platform and outline reach 3:1 against every sky stop in every hue lap', () =>
{
    let zone;
    let art;
    let stop;
    let color;
    let a;
    let b;

    for (zone = 0; zone <= 56; zone++)
    {
        art = zonePalette(zone);
        for (stop of art.sky)
        {
            a = luminance(stop);
            for (color of [art.platform, art.ink])
            {
                b = luminance(color);
                assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 3,
                    `${art.name} +${art.rotation}: ${color} on ${stop}`);
            }
        }
    }
});

test('far scenery is deterministic and specific to its seed and zone', () =>
{
    let points;

    points = farGeometry('tower', 2);
    assert.deepEqual(points, farGeometry('tower', 2));
    assert.notDeepEqual(points, farGeometry('other tower', 2));
    assert.notDeepEqual(points, farGeometry('tower', 3));
});
