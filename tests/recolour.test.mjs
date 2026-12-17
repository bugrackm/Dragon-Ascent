import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recolourPixels, loadDragon } from '../src/render/recolour.js';
import { SPECIES } from '../src/species.js';

test('Orhun keeps the frame geometry and recolours greens and golds at their original lightness', () =>
{
    let art;
    let pixels;
    let stage;

    for (stage = 0; stage < 4; stage++)
    {
        art = SPECIES.orhun.stages[stage];
        assert.equal(art.frames, SPECIES.zeryn.stages[stage].frames);
        assert.equal(art.foot_span, SPECIES.zeryn.stages[stage].foot_span);
        assert.equal(art.draw_scale, SPECIES.zeryn.stages[stage].draw_scale);
        assert.equal(SPECIES.zeryn.stages[stage].palette, undefined);
    }
    pixels = new Uint8ClampedArray([
        27, 200, 34, 155, 215, 111, 20, 255, 240, 201, 42, 255,
        3, 22, 5, 255, 0, 255, 0, 0, 5, 4, 190, 255, 210, 255, 210, 128,
    ]);
    recolourPixels(pixels, art.palette);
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
