import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bossDragonPose, FLAP_FRAME_TIME } from '../src/dragon.js';
import { dragonSkin, DRAGON_SKINS, DRAGON_STAGES } from '../src/dragon-skins.js';
import { DEFAULTS, parseParams } from '../src/params.js';
import { createMenuPainter, drawMenuDragon, fitMenuView } from '../src/render/menu.js';
import { createMenuParticles, stepMenuParticles } from '../src/render/menu-particles.js';
import { loadSave, writeSave } from '../src/save.js';
import { resolveMenuTheme } from '../src/theme.js';

test('Auto follows both system preferences and explicit themes override them', () =>
{
    let dark;

    for (dark of [true, false])
    {
        assert.equal(resolveMenuTheme('auto', dark), dark ? 'dark' : 'light');
        assert.equal(resolveMenuTheme('dark', dark), 'dark');
        assert.equal(resolveMenuTheme('light', dark), 'light');
    }
});

test('v1 saves gain Auto while preserving progress and all three choices round trip', () =>
{
    let data;
    let storage;
    let save;
    let theme;

    data = new Map();
    storage = { getItem: data.get.bind(data), setItem: data.set.bind(data) };
    writeSave(storage, { version: 1, settings: { lang: 'tr' }, stats: { bestFloor: 215 }, dragon: { stage: 2 } });
    save = loadSave(storage);
    assert.equal(save.version, 2);
    assert.equal(save.settings.theme, 'auto');
    assert.equal(save.settings.lang, 'tr');
    assert.equal(save.stats.bestFloor, 215);
    assert.equal(save.dragon.stage, 2);
    assert.equal(data.has('dragon-ascent.save.bak'), false);
    for (theme of ['dark', 'light', 'auto'])
    {
        save.settings.theme = theme;
        writeSave(storage, save);
        assert.deepEqual(loadSave(storage), save);
    }
    save.settings.theme = 'purple';
    writeSave(storage, save);
    assert.equal(loadSave(storage).settings.theme, 'auto');
});

test('the full camera cycle covers tall and short stages and keeps the stair in view', () =>
{
    let view;
    let width;
    let height;
    let dark;
    let t;
    let stair;

    view = {};
    for ([width, height] of [[320, 568], [390, 844], [360, 860], [540, 960]])
    {
        for (dark of [false, true])
        {
            for (t = 0; t <= 24; t += 0.25)
            {
                fitMenuView(view, width, height, dark, t);
                assert.ok(view.left <= 0 && view.left + view.w >= width);
                assert.ok(view.top <= 0 && view.top + view.h >= height);
                stair = view.left + view.w * (dark ? 0.66 : 0.54);
                assert.ok(stair > width * 0.25 && stair < width * 0.8);
            }
        }
    }
});

test('particle pools reuse every slot, follow the painted anchors and replay for a seed', () =>
{
    let theme;
    let pool;
    let slots;
    let copy;
    let view;
    let i;
    let t;
    let point;
    let counts;

    view = {};
    for (theme of ['light', 'dark'])
    {
        fitMenuView(view, 390, 844, theme === 'dark', 5);
        pool = createMenuParticles(theme, 'valley');
        slots = pool.slice();
        copy = createMenuParticles(theme, 'valley');
        assert.notDeepEqual(pool, createMenuParticles(theme, 'different'));
        for (t = 0; t < 300; t++)
            stepMenuParticles(pool, view, t);
        stepMenuParticles(copy, view, 299);
        assert.deepEqual(pool, copy);
        counts = { star: 0, ember: 0, mote: 0 };
        for (i = 0; i < pool.length; i++)
        {
            point = pool[i];
            assert.equal(point, slots[i]);
            counts[point.kind]++;
            assert.ok(point.alpha >= 0 && point.alpha <= 1);
            if (point.kind === 'star')
                assert.ok(point.y >= 0 && point.y < view.height / 3);
            else if (point.kind === 'ember')
            {
                assert.ok(Math.abs(point.origin - 0.24) <= 0.03);
                assert.ok(Math.abs(point.start - 0.845) <= 0.018);
                assert.ok(point.y < view.top + point.start * view.h);
            }
            else
            {
                assert.ok(Math.abs(point.origin - 0.46) < 0.23);
                assert.ok(point.start >= 0.32 && point.start < 0.56);
            }
        }
        if (theme === 'dark')
            assert.deepEqual(counts, { star: 16, ember: 32, mote: 0 });
        else
            assert.deepEqual(counts, { star: 0, ember: 0, mote: 20 });
    }
});

test('the menu samples the active atlas at boss hover frame boundaries for every stage', () =>
{
    let game;
    let stage;
    let ctx;
    let drawn;
    let params;
    let skin;
    let expected;
    let frame;
    let i;
    let time;

    game = {
        tick: 0, grounded: false, params: DEFAULTS,
        player: { vx: 0, dashUntil: 0, flap_phase: 0, flap_rate: 1 },
    };
    ctx = {
        save() {}, restore() {}, translate() {},
        drawImage(...args)
        {
            drawn = args;
        },
    };
    for (stage = 0; stage < 4; stage++)
    {
        params = parseParams('?skin=emerald', { ...loadSave(), dragon: { stage } });
        skin = dragonSkin(params);
        expected = stage === 3 ? DRAGON_SKINS.emerald : DRAGON_STAGES[stage];
        assert.equal(skin, expected);
        for (i = 0; i < 16; i++)
        {
            time = i * FLAP_FRAME_TIME / 2;
            drawMenuDragon(ctx, skin, skin.atlas, 390, 844, time);
            frame = expected.frames[bossDragonPose(game, time).frame];
            assert.deepEqual(drawn.slice(0, 5), [expected.atlas, frame.x, frame.y, frame.w, frame.h]);
            assert.ok(drawn[7] >= 390 * 0.27 && drawn[7] < 390 * 0.34);
        }
    }
});

test('a still menu loads on demand, reacts to live system changes and sleeps while hidden', (t) =>
{
    let scheme;
    let loaded;
    let drawn;
    let ctx;
    let paint;
    let skin;

    scheme = { matches: false };
    loaded = [];
    drawn = [];
    globalThis.window = { matchMedia: (query) => query.includes('color-scheme') ? scheme : { matches: true } };
    globalThis.document = { hidden: true };
    globalThis.Image = class
    {
        complete = true;
        naturalWidth = 768;
        set src(path)
        {
            loaded.push(path);
        }
    };
    t.after(() =>
    {
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.Image;
    });
    ctx = {
        canvas: { width: 780, height: 1688 },
        save() {}, restore() {}, setTransform() {}, translate() {},
        drawImage(...args)
        {
            drawn.push(args);
        },
    };
    skin = DRAGON_STAGES[0];
    paint = createMenuPainter(ctx, 'sky');
    paint('auto', skin, skin.atlas, 1, 390, 844);
    assert.equal(loaded.length, 0);
    document.hidden = false;
    paint('auto', skin, skin.atlas, 1, 390, 844);
    paint('auto', skin, skin.atlas, 1, 390, 844);
    assert.deepEqual(loaded, ['assets/menu/light.webp']);
    assert.equal(drawn.length, 2);
    scheme.matches = true;
    paint('auto', skin, skin.atlas, 1, 390, 844);
    assert.deepEqual(loaded, ['assets/menu/light.webp', 'assets/menu/dark.webp']);
    assert.deepEqual(drawn[1], drawn[3]);
    paint(null);
    paint('light', skin, skin.atlas, 1, 390, 844);
    assert.equal(loaded.length, 2);
    assert.deepEqual(drawn[0], drawn[4]);
});
