import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

async function pngSize(path)
{
    let png;

    png = await readFile(new URL('../' + path, import.meta.url));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', path);
    return ([png.readUInt32BE(16), png.readUInt32BE(20)]);
}

test('the web manifest installs Dragon Ascent with icons that exist at their stated sizes', async () =>
{
    let manifest;
    let icon;
    let size;
    let purposes;

    manifest = JSON.parse(await readFile(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
    assert.equal(manifest.name, 'Dragon Ascent');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, './');
    purposes = new Set();
    for (icon of manifest.icons)
    {
        size = await pngSize(icon.src);
        assert.equal(size[0] + 'x' + size[1], icon.sizes);
        purposes.add(icon.purpose ?? 'any');
    }
    assert.ok(purposes.has('any'));
    assert.ok(purposes.has('maskable'));
});

test('the page links the manifest, the iOS home-screen icon and the favicon', async () =>
{
    let html;

    html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
    assert.match(html, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
    assert.match(html, /<link rel="apple-touch-icon" href="\.\/assets\/icon\/apple-touch-icon\.png">/);
    assert.match(html, /<link rel="icon" type="image\/png" href="\.\/assets\/icon\/favicon-32\.png">/);
    assert.match(html, /<meta name="theme-color" content="#[0-9a-f]{6}">/);
    assert.deepEqual(await pngSize('assets/icon/apple-touch-icon.png'), [180, 180]);
});
