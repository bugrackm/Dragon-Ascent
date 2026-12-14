import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('intro scenes are resized WebP paintings within the shared size budget', async () =>
{
    let index;
    let image;
    let total;

    total = 0;
    for (index = 1; index <= 5; index++)
    {
        image = await readFile(new URL(`../assets/intro/scene-${index}.webp`, import.meta.url));
        assert.equal(image.toString('ascii', 0, 4), 'RIFF');
        assert.equal(image.toString('ascii', 8, 12), 'WEBP');
        assert.equal(image.toString('ascii', 12, 16), 'VP8 ');
        assert.equal(image.readUInt16LE(26) & 0x3fff, 768);
        assert.equal(image.readUInt16LE(28) & 0x3fff, 1152);
        total += image.length;
    }
    assert.ok(total <= 600 * 1024, `total WebP size ${total} exceeds 600 KB`);
});
