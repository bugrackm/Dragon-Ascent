import { clamp } from './params.js';
import { hashString, nextRandom } from './rng.js';

const FIRST_LENGTH = 150;
const GROWTH = 50;
const FADE = 12;

export const PLAYFIELD_EDGE = Object.freeze({ light: '#EDF7E8', dark: '#142C33' });
export const DANGER = '#F2613E';
// HUD speed bar above the wing threshold.
export const SPEED = '#6DE2ED';
export const ATLAS = Object.freeze({
    rule: PLAYFIELD_EDGE.light + '59',
    mono: 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace',
});

function linearChannel(color, start)
{
    let value;

    value = parseInt(color.slice(start, start + 2), 16) / 255;
    if (value <= 0.04045)
        return (value / 12.92);
    return (((value + 0.055) / 1.055) ** 2.4);
}

function relativeLuminance(color)
{
    return (0.2126 * linearChannel(color, 1) + 0.7152 * linearChannel(color, 3)
        + 0.0722 * linearChannel(color, 5));
}

// Both contrast ratios are equal at this luminance.
const INK_CROSSOVER = Math.sqrt((relativeLuminance(PLAYFIELD_EDGE.dark) + 0.05)
    * (relativeLuminance(PLAYFIELD_EDGE.light) + 0.05)) - 0.05;
const DARK_LABEL = Object.freeze({ text: PLAYFIELD_EDGE.dark, halo: PLAYFIELD_EDGE.light });
const LIGHT_LABEL = Object.freeze({ text: PLAYFIELD_EDGE.light, halo: PLAYFIELD_EDGE.dark });

export function rulerColors(middle_stop)
{
    if (relativeLuminance(middle_stop) > INK_CROSSOVER)
        return (DARK_LABEL);
    return (LIGHT_LABEL);
}

// HSL swatches keep the lightness of each material stable across sky laps.
const ZONES = [
    {
        name: 'Valley', sky: [[202, 63, 71], [176, 46, 86], [48, 83, 89]],
        far: [167, 22, 55], near: [156, 26, 39], glow: [50, 93, 94],
        platform: [160, 29, 22], ink: [177, 44, 13], wall: [158, 18, 40],
    },
    {
        name: 'Clouds', sky: [[208, 79, 70], [197, 79, 83], [43, 72, 95]],
        far: [209, 39, 76], near: [208, 55, 89], glow: [44, 75, 98],
        platform: [214, 44, 27], ink: [228, 38, 15], wall: [211, 30, 52],
    },
    {
        name: 'Sunset', sky: [[266, 36, 69], [345, 73, 76], [29, 95, 72]],
        far: [313, 29, 53], near: [283, 25, 38], glow: [44, 100, 86],
        platform: [332, 38, 22], ink: [301, 38, 13], wall: [323, 24, 39],
    },
    {
        name: 'Storm', sky: [[237, 23, 19], [254, 22, 30], [220, 20, 37]],
        far: [241, 21, 24], near: [239, 24, 18], glow: [257, 51, 79],
        platform: [216, 39, 81], ink: [255, 56, 95], wall: [229, 22, 46],
    },
    {
        name: 'Night', sky: [[232, 49, 10], [224, 52, 17], [211, 44, 28]],
        far: [220, 36, 35], near: [215, 47, 68], glow: [47, 68, 88],
        platform: [212, 47, 76], ink: [46, 56, 94], wall: [219, 24, 39],
    },
    {
        name: 'Aurora', sky: [[224, 48, 10], [200, 49, 15], [182, 43, 23]],
        far: [157, 72, 65], near: [268, 66, 71], glow: [158, 90, 86],
        platform: [164, 46, 75], ink: [166, 72, 93], wall: [183, 29, 36],
    },
    {
        name: 'Edge of Space', sky: [[256, 48, 6], [254, 48, 12], [254, 36, 20]],
        far: [250, 39, 27], near: [233, 45, 56], glow: [202, 86, 83],
        platform: [229, 52, 78], ink: [212, 72, 95], wall: [248, 27, 36],
    },
    {
        name: 'Nebula', sky: [[251, 48, 10], [284, 43, 16], [241, 42, 21]],
        far: [318, 66, 58], near: [195, 66, 60], glow: [37, 94, 82],
        platform: [292, 48, 79], ink: [38, 73, 94], wall: [279, 27, 39],
    },
];

export function zoneAtFloor(floor, p)
{
    let zone;
    let length;
    let distance;

    zone = p.zoneOffset;
    length = FIRST_LENGTH + zone * GROWTH;
    distance = Math.max(0, floor) * p.zoneSpeed;
    while (distance >= length)
    {
        distance -= length;
        zone++;
        length += GROWTH;
    }
    return ({ zone, blend: clamp(1 - (length - distance) / FADE, 0, 1) });
}

export function zoneAtCamera(camera_y, opening_y, p)
{
    let height;

    height = -camera_y;
    // Compressed previews need a full first zone even if the opening view spans several floors.
    if (p.zoneSpeed !== 1)
        height = opening_y - camera_y;
    return (zoneAtFloor(height / p.floorGap, p));
}

function hueChannel(light, amplitude, angle)
{
    let wave;
    let channel;

    wave = (angle + 360) % 360 / 30;
    channel = light - amplitude * clamp(Math.min(wave - 3, 9 - wave), -1, 1);
    return (Math.round(channel * 255).toString(16).padStart(2, '0'));
}

function swatch(hsl, rotation)
{
    let hue;
    let light;
    let amplitude;

    hue = hsl[0] + rotation;
    light = hsl[2] / 100;
    amplitude = hsl[1] / 100 * Math.min(light, 1 - light);
    return ('#' + hueChannel(light, amplitude, hue) + hueChannel(light, amplitude, hue + 240)
        + hueChannel(light, amplitude, hue + 120));
}

function zoneIndex(zone)
{
    if (zone <= 0)
        return (0);
    return (1 + (zone - 1) % (ZONES.length - 1));
}

export function zoneName(zone)
{
    return (ZONES[zoneIndex(zone)].name);
}

export function zonePalette(zone)
{
    let rotation;
    let repeat_count;
    let source;
    let palette;
    let key;
    let stop;

    repeat_count = ZONES.length - 1;
    rotation = 0;
    if (zone > 0)
        rotation = Math.floor((zone - 1) / repeat_count) * 45 % 360;
    source = ZONES[zoneIndex(zone)];
    palette = { name: source.name, rotation, sky: [] };
    for (stop of source.sky)
        palette.sky.push(swatch(stop, rotation));
    for (key of ['far', 'near', 'glow', 'platform', 'ink', 'wall'])
        palette[key] = swatch(source[key], rotation);
    return (palette);
}

export function mixColor(from, to, blend)
{
    let color;
    let first;
    let second;
    let i;

    color = '#';
    for (i = 1; i < 7; i += 2)
    {
        first = parseInt(from.slice(i, i + 2), 16);
        second = parseInt(to.slice(i, i + 2), 16);
        color += Math.round(first + (second - first) * blend).toString(16).padStart(2, '0');
    }
    return (color);
}

export function foregroundOf(palette)
{
    return ({ platform: palette.platform, ink: palette.ink, wall: palette.wall, detail: palette.sky[1] });
}

export function blendForeground(from, to, blend)
{
    let foreground;
    let target;
    let lead;
    let lag;

    foreground = foregroundOf(from);
    target = foregroundOf(to);
    lead = 1 - (1 - blend) ** 3;
    lag = blend ** 3;
    foreground.platform = mixColor(foreground.platform, target.platform, lag);
    foreground.ink = mixColor(foreground.ink, target.ink, lead);
    foreground.wall = mixColor(foreground.wall, target.wall, blend);
    foreground.detail = mixColor(foreground.detail, target.detail, lag);
    return (foreground);
}

export function farGeometry(seed, zone)
{
    let state;
    let points;
    let i;

    function roll()
    {
        let next;

        next = nextRandom(state);
        state = next.state;
        return (next.value);
    }

    state = hashString(`${seed}:sky:${zone}`);
    points = [];
    for (i = 0; i < 35; i++)
        points.push({ x: roll(), y: roll(), size: roll(), phase: roll() });
    return (points);
}
