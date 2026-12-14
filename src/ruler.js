import { zoneAtCamera, zoneName } from './theme.js';

export function rulerMarks(top_y, bottom_y, p, opening_y = 0, lang)
{
    let marks;
    let first;
    let last;
    let floor;
    let y;
    let zone;
    let previous_zone;
    let kind;
    let label;

    marks = [];
    // Check the actual world coordinates at both ends, including fractional floor gaps.
    first = Math.max(0, Math.floor(-bottom_y / p.floorGap));
    last = Math.ceil(-top_y / p.floorGap);
    previous_zone = zoneAtCamera((1 - first) * p.floorGap, opening_y, p).zone;
    for (floor = first; floor <= last; floor++)
    {
        y = 0 - floor * p.floorGap;
        zone = zoneAtCamera(y, opening_y, p).zone;
        if (y >= top_y && y <= bottom_y)
        {
            kind = 'tick';
            label = '';
            if (floor === 0 || zone !== previous_zone)
            {
                kind = 'zone';
                label = zoneName(zone, lang) + ' ' + floor;
            }
            else if (floor % 10 === 0)
            {
                kind = 'major';
                label = String(floor);
            }
            marks.push({ floor, y, kind, label });
        }
        previous_zone = zone;
    }
    return (marks);
}
