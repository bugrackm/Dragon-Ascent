import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParams } from '../src/params.js';
import { rulerMarks } from '../src/ruler.js';
import { zoneEntryCamera } from '../src/theme.js';

test('the visible world range contains one mark per floor and only tens carry numbers', () =>
{
    let p;
    let marks;
    let floor;
    let mark;

    p = parseParams('?kat=120');
    marks = rulerMarks(-31 * p.floorGap + 1, -8 * p.floorGap - 1, p, 0, 'en');
    assert.equal(marks.length, 22);
    for (floor = 9; floor <= 30; floor++)
    {
        mark = marks[floor - 9];
        assert.equal(mark.floor, floor);
        assert.equal(mark.y, -floor * p.floorGap);
        if (floor % 10 === 0)
            assert.deepEqual([mark.kind, mark.label], ['major', String(floor)]);
        else
            assert.deepEqual([mark.kind, mark.label], ['tick', '']);
    }
    assert.deepEqual(rulerMarks(-31 * p.floorGap + 1, -8 * p.floorGap - 1, p, 0, 'en'), marks);
    assert.deepEqual(rulerMarks(-119, -1, p, 0, 'en'), []);
    assert.deepEqual(rulerMarks(1, p.floorGap, p, 0, 'en'), []);
});

function checkZones(query, last_floor, expected, opening_floors = 0, lang = 'en')
{
    let p;
    let mark;
    let zones;

    p = parseParams(query);
    zones = [];
    for (mark of rulerMarks(-last_floor * p.floorGap, 0, p, -opening_floors * p.floorGap, lang))
    {
        if (mark.kind === 'zone')
            zones.push([mark.floor, mark.label]);
    }
    assert.deepEqual(zones, expected);
    assert.deepEqual(rulerMarks(-last_floor * p.floorGap, -last_floor * p.floorGap, p, -opening_floors * p.floorGap, lang),
        [{ floor: last_floor, y: -last_floor * p.floorGap, kind: 'zone', label: expected.at(-1)[1] }]);
}

test('zone labels replace the regular marks exactly at each zone start', () =>
{
    let p;
    let names;
    let expected;
    let zone;
    let floor;

    p = parseParams();
    names = ['Valley', 'Clouds', 'Sunset', 'Storm', 'Night', 'Aurora', 'Edge of Space', 'Nebula', 'Clouds'];
    expected = [[0, 'Valley 0']];
    for (zone = 1; zone < names.length; zone++)
    {
        floor = -zoneEntryCamera(zone, 0, p) / p.floorGap;
        expected.push([floor, `${names[zone]} ${floor}`]);
    }
    checkZones('', floor, expected, 5.5);
});

test('compressed zones and preview offsets label the first floor in the new zone', () =>
{
    checkZones('?bolgehiz=10', 45, [[0, 'Valley 0'], [10, 'Clouds 10'], [25, 'Sunset 25'], [45, 'Storm 45']]);
    checkZones('?bolge=2&bolgehiz=10', 45, [[0, 'Sunset 0'], [20, 'Storm 20'], [45, 'Night 45']]);
    checkZones('?bolgehiz=8', 13, [[0, 'Valley 0'], [13, 'Clouds 13']]);
    checkZones('?bolgehiz=10', 25, [[0, 'Vadi 0'], [10, 'Bulutlar 10'], [25, 'Gün Batımı 25']], 0, 'tr');
});

test('the opening camera height shifts compressed boundaries to the first floor under the new sky', () =>
{
    checkZones('?bolgehiz=50', 15, [[0, 'Valley 0'], [8, 'Clouds 8'], [11, 'Sunset 11'], [15, 'Storm 15']], 5.5);
    checkZones('?bolge=2&bolgehiz=50', 10, [[0, 'Sunset 0'], [10, 'Storm 10']], 5.5);
});
