import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParams } from '../src/params.js';
import { SPECIES } from '../src/species.js';
import { atlasScale, atlasScaleSteps, createDragonAtlasCache, crispPixels, scaledFrameRect } from '../src/render/dragon-atlas.js';

test('Orhun stage one atlas scale follows the canvas backing width', () =>
{
    let p;
    let skin;

    p = parseParams();
    skin = SPECIES.orhun.stages[1];
    assert.ok(Math.abs(atlasScale(p, skin, 450) - 0.34) < 0.005);
    assert.ok(Math.abs(atlasScale(p, skin, 900) - 0.67) < 0.005);
    assert.equal(atlasScale(p, skin, 540, 40), 40 / 84);
    assert.equal(atlasScale(p, skin, 1800), 1);
});

test('atlas scale plan halves until the final pass is within twofold', () =>
{
    assert.deepEqual(atlasScaleSteps(0.371), [0.5, 0.742]);
    assert.deepEqual(atlasScaleSteps(0.12), [0.5, 0.5, 0.5, 0.96]);
    assert.deepEqual(atlasScaleSteps(0.25), [0.5, 0.5]);
    assert.deepEqual(atlasScaleSteps(0.74), [0.74]);
    assert.deepEqual(atlasScaleSteps(1), []);
});

test('scaled frame edges round independently and preserve the Orhun gutter', () =>
{
    let frames;
    let stand;
    let wings;

    frames = SPECIES.orhun.stages[1].frames;
    stand = scaledFrameRect(frames.stand, 0.371);
    wings = scaledFrameRect(frames.stand_wings, 0.371);
    assert.deepEqual(stand, { x: 1, y: 1, w: 51, h: 35 });
    assert.equal(wings.x - (stand.x + stand.w), 1);
    assert.deepEqual(scaledFrameRect({ x: 1, y: 1, w: 1, h: 1 }, 0.1), { x: 0, y: 0, w: 1, h: 1 });
});

test('atlas cache reuses its copy and releases it on scale or source changes', (t) =>
{
    let draws;
    let context;
    let atlas;
    let other;
    let frames;
    let get_atlas;
    let first;
    let resized;
    let changed;

    draws = [];
    context = {
        drawImage(image, x, y, width, height)
        {
            draws.push([width, height, this.imageSmoothingQuality]);
        },
        getImageData(x, y, width, height)
        {
            return ({ data: new Uint8ClampedArray(width * height * 4) });
        },
        putImageData() {},
    };
    globalThis.document = {
        createElement()
        {
            return ({ getContext: () => context });
        },
    };
    t.after(() =>
    {
        delete globalThis.document;
    });
    atlas = { width: 101, height: 41 };
    other = { width: 121, height: 51 };
    frames = { stand: { x: 2, y: 2, w: 17, h: 13 } };
    get_atlas = createDragonAtlasCache();

    first = get_atlas(atlas, frames, 0.3125);
    assert.deepEqual(draws, [[50.5, 20.5, 'low'], [35.0625, 14.4375, 'high']]);
    assert.equal(get_atlas(atlas, frames, 0.3125), first);
    assert.equal(draws.length, 2);
    resized = get_atlas(atlas, frames, 0.625);
    assert.equal(first.image.width, 0);
    assert.equal(draws.length, 3);
    changed = get_atlas(other, frames, 0.625);
    assert.equal(resized.image.width, 0);
    assert.equal(draws.length, 4);
    assert.equal(get_atlas(other, frames, 0.95).image, other);
    assert.equal(changed.image.width, 0);
    assert.equal(draws.length, 4);
    assert.equal(atlas.width, 101);
});

test('the crisp pass inks the silhouette edge, keeps flat interiors and leaves clear pixels alone', () =>
{
    let data;
    let x;
    let y;
    let at;

    data = new Uint8ClampedArray(7 * 7 * 4);
    for (y = 1; y < 6; y++)
    {
        for (x = 1; x < 6; x++)
        {
            at = (y * 7 + x) * 4;
            data[at] = 160;
            data[at + 1] = 160;
            data[at + 2] = 160;
            data[at + 3] = 255;
        }
    }
    crispPixels(data, 7, 7);
    at = (1 * 7 + 3) * 4;
    assert.ok(data[at] < 90, 'edge pixel is inked');
    at = (3 * 7 + 3) * 4;
    assert.deepEqual([...data.slice(at, at + 4)], [160, 160, 160, 255]);
    assert.deepEqual([...data.slice(0, 4)], [0, 0, 0, 0]);
});

test('the crisp pass restores contrast of a lone detail pixel inside the body', () =>
{
    let data;
    let index;
    let at;

    data = new Uint8ClampedArray(5 * 5 * 4).fill(255);
    for (index = 0; index < 25; index++)
    {
        data[index * 4] = 120;
        data[index * 4 + 1] = 120;
        data[index * 4 + 2] = 120;
    }
    at = (2 * 5 + 2) * 4;
    data[at] = 180;
    crispPixels(data, 5, 5);
    assert.ok(data[at] > 180);
});
