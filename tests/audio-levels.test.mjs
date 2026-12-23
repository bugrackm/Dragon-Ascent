import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG, LEVEL_CLASSES } from '../src/audio/catalog.js';
import { recipe } from '../src/audio/recipes.js';
import { estimate, RATE, renderDry } from './audio-estimate.mjs';
import { readOptions, variantsFor } from '../tools/audio-levels-render.js';

test('audio level debug URLs select catalogue sounds, zero-based layers and the raw chain', () =>
{
    assert.deepEqual(readOptions(''), { sound: null, layer: null, chain: true });
    assert.deepEqual(readOptions('?sound=pickup'), { sound: 'pickup', layer: null, chain: true });
    assert.deepEqual(readOptions('?sound=pickup&layer=0'), { sound: 'pickup', layer: 0, chain: true });
    assert.deepEqual(readOptions('?sound=pickup&layer=3&chain=0'), { sound: 'pickup', layer: 3, chain: false });
    assert.deepEqual(readOptions('?sound=pickup&chain=0'), { sound: 'pickup', layer: null, chain: false });
    assert.deepEqual(readOptions('?sound=pickup&chain=1'), { sound: 'pickup', layer: null, chain: true });
});

test('audio level debug URLs reject unknown sounds and invalid layer or chain selections', () =>
{
    for (const search of [
        '?sound=unknown', '?sound=__proto__', '?layer=0', '?sound=pickup&layer=',
        '?sound=pickup&layer=-1', '?sound=pickup&layer=4', '?sound=pickup&layer=0.5',
        '?sound=pickup&layer=9007199254740992', '?sound=pickup&chain=2',
    ])
        assert.throws(() => readOptions(search), RangeError, search);
});

test('talk blips are short pitched UI sounds with no ducking', () =>
{
    let sound;
    let tone;
    let pitch;

    sound = CATALOG.talk_blip;
    assert.equal(sound.class, 'ui');
    assert.equal(sound.minInterval, 40);
    assert.equal(sound.maxVoices, 2);
    assert.equal(sound.duck, undefined);
    assert.equal(readOptions('?sound=talk_blip&layer=0').sound, 'talk_blip');
    for (pitch of [0.9, 1, 1.12])
    {
        [tone] = recipe('talk_blip', { pitch });
        assert.equal(tone.wave, 'triangle');
        assert.ok(tone.dur >= 0.035 && tone.dur <= 0.055);
        assert.equal(tone.f0, recipe('talk_blip')[0].f0 * pitch);
    }
});

test('level controls select an individual candidate and validate its own layer count', () =>
{
    let options;

    options = readOptions('?sound=jump&variant=C&layer=2');
    assert.deepEqual(variantsFor('jump', options), ['C']);
    assert.deepEqual(variantsFor('jump', readOptions('?sound=jump&layer=0')), ['D']);
    assert.deepEqual(variantsFor('jump', readOptions('')), ['A', 'B', 'C', 'D', 'E', 'F']);
    for (const query of ['?variant=A', '?sound=boost&variant=B', '?sound=jump&variant=B&layer=2'])
        assert.throws(() => readOptions(query), RangeError);
});

function checkDuration(name, variants, limit)
{
    let variant, samples, last, layer;

    for (variant of variants)
    {
        samples = renderDry(name, variant);
        assert.deepEqual(samples, renderDry(name, variant));
        last = samples.length - 1;
        while (last >= 0 && samples[last] === 0)
            last--;
        assert.ok(last >= 0 && last < RATE * limit, name + ' ' + variant);
        for (layer of recipe(name, { variation: 0.999 }, variant))
            assert.ok(layer.start + layer.dur <= limit, name + ' ' + variant);
    }
}

test('big jump D through F render deterministically within 450 ms', () =>
{
    checkDuration('jump_big', 'DEF', 0.45);
});

test('pitched launches render deterministically within 400 ms', () =>
{
    checkDuration('jump_big', 'GHI', 0.4);
});

test('wing summons render deterministically within 700 ms', () =>
{
    checkDuration('wings', 'CDE', 0.7);
});

test('wall hits render deterministically within 250 ms', () =>
{
    checkDuration('wall_kick', 'CDEF', 0.25);
});

test('all browser candidates meet class and peak targets in the Node dry estimate', () =>
{
    let results, reference, target, error, levels, label, options;

    results = [];
    reference = -Infinity;
    options = readOptions('');
    for (const [name, sound] of Object.entries(CATALOG))
    {
        assert.deepEqual(variantsFor(name, options), Object.keys(sound.variants));
        for (const variant of variantsFor(name, options))
        {
            levels = estimate(name, variant);
            if (sound.class === 'reward')
                reference = Math.max(reference, levels.momentaryMaxLufs);
            results.push({ sound, name, variant, levels });
        }
    }
    assert.equal(results.length, 65);
    for (const result of results)
    {
        target = LEVEL_CLASSES[result.sound.class];
        error = result.levels.momentaryMaxLufs - (reference + target.offset);
        label = result.name + ' ' + result.variant;
        assert.ok(Math.abs(error) <= target.tolerance, label + ' off by ' + error + ' LU');
        assert.ok(result.levels.truePeakDbtp <= -1, label + ' above -1 dBTP');
    }
});
