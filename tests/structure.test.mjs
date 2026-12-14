import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('source modules stay small and game logic has no browser globals or unseeded RNG', async (t) => {
  const root = new URL('../src/', import.meta.url);
  const files = (await readdir(root, { recursive: true })).filter((name) => name.endsWith('.js'));
  for (const name of files.sort()) {
    const source = await readFile(new URL(name, root), 'utf8');
    const lines = source.replace(/\n$/, '').split('\n').length;
    const limit = name === 'main.js' ? 150 : 400;
    if (lines > 300) t.diagnostic(`Warning: src/${name} is ${lines} lines.`);
    assert.ok(lines <= limit, `src/${name} has ${lines} lines, limit is ${limit}`);

    // Browser layer: may use browser globals and cosmetic Math.random.
    const browserLayer = ['main.js', 'input.js', 'sound-lab.js', 'audio/engine.js', 'audio-bridge.js'];
    if (browserLayer.includes(name) || name.startsWith('render/') || name.startsWith('ui/')) continue;
    assert.doesNotMatch(source, /\b(?:window|document|performance)\b|\bMath\s*\.\s*random\b/, `src/${name}`);
  }
});
