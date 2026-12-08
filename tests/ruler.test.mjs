import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParams } from '../src/params.js';
import { rulerMarks } from '../src/ruler.js';

test('the visible world range contains one mark per floor and only tens carry numbers', () =>
{
    let p;
    let marks;
    let floor;
    let mark;

    p = parseParams('?kat=120');
    marks = rulerMarks(-31 * p.floorGap + 1, -8 * p.floorGap - 1, p);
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
    assert.deepEqual(rulerMarks(-31 * p.floorGap + 1, -8 * p.floorGap - 1, p), marks);
    assert.deepEqual(rulerMarks(-119, -1, p), []);
    assert.deepEqual(rulerMarks(1, p.floorGap, p), []);
});

function checkZones(query, last_floor, expected, opening_floors = 0)
{
    let p;
    let mark;
    let zones;

    p = parseParams(query);
    zones = [];
    for (mark of rulerMarks(-last_floor * p.floorGap, 0, p, -opening_floors * p.floorGap))
    {
        if (mark.kind === 'zone')
            zones.push([mark.floor, mark.label]);
    }
    assert.deepEqual(zones, expected);
    assert.deepEqual(rulerMarks(-last_floor * p.floorGap, -last_floor * p.floorGap, p, -opening_floors * p.floorGap),
        [{ floor: last_floor, y: -last_floor * p.floorGap, kind: 'zone', label: expected.at(-1)[1] }]);
}

test('zone labels replace the regular marks exactly at each zone start', () =>
{
    checkZones('', 2600, [[0, 'Valley 0'], [150, 'Clouds 150'], [350, 'Sunset 350'],
        [600, 'Storm 600'], [900, 'Night 900'], [1250, 'Aurora 1250'],
        [1650, 'Edge of Space 1650'], [2100, 'Nebula 2100'], [2600, 'Clouds 2600']]);
});

test('compressed zones and preview offsets label the first floor in the new zone', () =>
{
    checkZones('?bolgehiz=10', 60, [[0, 'Valley 0'], [15, 'Clouds 15'], [35, 'Sunset 35'], [60, 'Storm 60']]);
    checkZones('?bolge=2&bolgehiz=10', 55, [[0, 'Sunset 0'], [25, 'Storm 25'], [55, 'Night 55']]);
    checkZones('?bolgehiz=4', 38, [[0, 'Valley 0'], [38, 'Clouds 38']]);
});

test('the opening camera height shifts compressed boundaries to the first floor under the new sky', () =>
{
    checkZones('?bolgehiz=50', 18, [[0, 'Valley 0'], [9, 'Clouds 9'], [13, 'Sunset 13'], [18, 'Storm 18']], 5.5);
    checkZones('?bolge=2&bolgehiz=50', 11, [[0, 'Sunset 0'], [11, 'Storm 11']], 5.5);
    checkZones('', 150, [[0, 'Valley 0'], [150, 'Clouds 150']], 5.5);
});
