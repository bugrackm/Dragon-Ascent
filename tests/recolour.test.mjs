import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recolourPixels, loadDragon, setPortrait } from '../src/render/recolour.js';
import { SPECIES } from '../src/species.js';

test('Orhun has painted stages with the same poses and draw scales as Zeryn', () =>
{
    let art;
    let stage;

    assert.equal(SPECIES.orhun.portrait, './assets/orhun/portrait-');
    for (stage = 0; stage < 4; stage++)
    {
        art = SPECIES.orhun.stages[stage];
        assert.equal(art.atlas, 'assets/dragon/orhun-' + stage + '.png');
        assert.notEqual(art.frames, SPECIES.zeryn.stages[stage].frames);
        assert.deepEqual(Object.keys(art.frames), Object.keys(SPECIES.zeryn.stages[stage].frames));
        assert.ok(art.foot_span > 0);
        assert.equal(art.draw_scale, SPECIES.zeryn.stages[stage].draw_scale);
        assert.equal(art.palette, undefined);
        assert.equal(SPECIES.zeryn.stages[stage].palette, undefined);
    }
});

test('a skin palette recolours greens and golds at their original lightness', () =>
{
    let pixels;
    let palette;

    palette = [
        { from: 65, to: 190, rgb: [95, 113, 132] },
        { from: 12, to: 40, rgb: [184, 115, 51] },
        { from: 40, to: 65, rgb: [217, 164, 65] },
    ];
    pixels = new Uint8ClampedArray([
        27, 200, 34, 155, 215, 111, 20, 255, 240, 201, 42, 255,
        3, 22, 5, 255, 0, 255, 0, 0, 5, 4, 190, 255, 210, 255, 210, 128,
    ]);
    recolourPixels(pixels, palette);
    assert.deepEqual([...pixels.slice(0, 24)], [
        95, 113, 132, 155, 184, 115, 51, 255, 217, 164, 65, 255,
        3, 22, 5, 255, 0, 255, 0, 0, 5, 4, 190, 255,
    ]);
    assert.ok(pixels[24] > 190 && pixels[26] > pixels[24]);
    assert.equal(pixels[27], 128);
});

test('a painted stage bypasses the canvas and decodes only once', async (t) =>
{
    let art;
    let image;

    globalThis.Image = class
    {
        decode() {}
    };
    t.after(() => delete globalThis.Image);
    art = { atlas: 'painted.png' };
    image = await loadDragon(art);
    assert.equal(image.src, art.atlas);
    assert.equal(await loadDragon(art), image);
});

test('cloud and storm stages reuse Zeryn’s poses and shade the body, horns and wings separately', () =>
{
    let id;
    let stage;
    let art;
    let base;
    let pixels;

    for (id of ['sema', 'bora'])
    {
        assert.equal(SPECIES[id].portrait, SPECIES.zeryn.portrait);
        for (stage = 0; stage < 4; stage++)
        {
            base = SPECIES.zeryn.stages[stage];
            art = SPECIES[id].stages[stage];
            assert.deepEqual(art, { ...base, palette: art.palette });
            pixels = new Uint8ClampedArray([25, 151, 27, 255, 232, 185, 56, 255, 232, 185, 56, 255]);
            recolourPixels(pixels, art.palette, [0, 1, 0]);
            if (id === 'sema')
                assert.deepEqual([...pixels.slice(0, 3)], [209, 235, 252]);
            else
                assert.ok(pixels[2] > 2 * pixels[0] && pixels[0] < 60);
            assert.ok(pixels[4] > pixels[5] && pixels[5] > pixels[6]);
            assert.ok(pixels[10] > pixels[9] && pixels[9] > pixels[8]);
        }
    }
});

test('portrait loading keeps the horns warm and recolours the same gold on the belly', async (t) =>
{
    let source;
    let pixels;
    let image;
    let id;

    globalThis.Image = class
    {
        decode()
        {
            source = this.src;
            this.width = 1;
            this.height = 3;
        }
    };
    globalThis.document = { createElement: () => ({
        getContext: () => ({
            drawImage() {},
            getImageData: () => ({ data: new Uint8ClampedArray([232, 185, 56, 255, 0, 0, 0, 0, 232, 185, 56, 255]) }),
            putImageData(result)
            {
                pixels = result.data;
            },
        }),
        toDataURL: () => 'data:' + pixels.join(','),
    }) };
    t.after(() =>
    {
        delete globalThis.Image;
        delete globalThis.document;
    });
    image = {};
    for (id of ['sema', 'bora'])
    {
        await setPortrait(image, id, 3);
        assert.equal(source, './assets/zeryn/portrait-3.webp');
        assert.equal(image.src, 'data:' + pixels.join(','));
        assert.ok(pixels[0] > pixels[2]);
        assert.ok(pixels[8] < pixels[10]);
    }
});
