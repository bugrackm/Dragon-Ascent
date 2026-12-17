import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('panel art keeps alpha and six equal settings sprite cells', async () =>
{
    let name;
    let width;
    let height;
    let image;

    for ([name, width, height] of [['plaque', 760, 233], ['settings-icons', 6 * 112, 96]])
    {
        image = await readFile(new URL('../assets/hud/' + name + '.webp', import.meta.url));
        assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8X');
        assert.ok(image[20] & 0x10, name + ' alpha flag');
        assert.equal(image.readUIntLE(24, 3) + 1, width);
        assert.equal(image.readUIntLE(27, 3) + 1, height);
    }
});
