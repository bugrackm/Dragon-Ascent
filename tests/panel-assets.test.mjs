import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('panel art keeps alpha and equal icon cells', async () =>
{
    let name;
    let width;
    let height;
    let image;

    for ([name, width, height] of [['plaque', 760, 233], ['settings-icons', 6 * 112, 96],
        ['menu-icons', 7 * 168, 144], ['shop-icons', 5 * 168, 144],
        ['warden-icons', 5 * 112, 96], ['gems', 72, 2 * 84], ['frame', 819, 798]])
    {
        image = await readFile(new URL('../assets/hud/' + name + '.webp', import.meta.url));
        assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8X');
        assert.ok(image[20] & 0x10, name + ' alpha flag');
        assert.equal(image.readUIntLE(24, 3) + 1, width);
        assert.equal(image.readUIntLE(27, 3) + 1, height);
    }
});

test('the menu slab tile is opaque and square so it repeats without gaps', async () =>
{
    let image;

    image = await readFile(new URL('../assets/hud/slab.webp', import.meta.url));
    assert.equal(image.toString('ascii', 12, 16), 'VP8 ');
    assert.equal(image.readUInt16LE(26) & 0x3fff, 1024);
    assert.equal(image.readUInt16LE(28) & 0x3fff, 1024);
});

test('no panel uses the retired speckled stone tile or the riveted low-res frame', async () =>
{
    let name;
    let css;

    for (name of ['style.css', 'menus.css', 'speech.css', 'main-menu.css', 'intro.css'])
    {
        css = await readFile(new URL('../' + name, import.meta.url), 'utf8');
        assert.ok(!css.includes('stone-tile.webp'), name + ' still uses stone-tile.webp');
        assert.ok(!css.includes('hud/panel.webp'), name + ' still uses hud/panel.webp');
    }
});
