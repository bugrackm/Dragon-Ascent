import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFlow, transition } from '../src/app-flow.js';
import { translate } from '../src/i18n.js';
import { advanceIntro, coverRect, INTRO_DURATION, introStateAt, particlesAt, SCENES } from '../src/intro.js';
import { parseParams } from '../src/params.js';
import { createSaveStore, loadSave } from '../src/save.js';

const starts = [0, 6, 12, 18, 23];

test('the five paintings run for 30 seconds and cross-fade for the first 600 ms of each scene', () =>
{
    let i;
    let time;
    let state;

    assert.equal(INTRO_DURATION, 30);
    assert.equal(SCENES.length, 5);
    for (i = 0; i < starts.length; i++)
    {
        time = starts[i];
        state = introStateAt(time);
        assert.equal(state.index, i);
        assert.equal(SCENES[i].image, 'scene-' + (i + 1) + '.webp');
        assert.equal(state.danger, i === 1 || i === 2);
        assert.equal(state.fade, 0);
        if (i === 0)
            assert.equal(state.previous, null);
        else
        {
            assert.equal(state.previous.index, i - 1);
            assert.deepEqual(state.previous.camera, SCENES[i - 1].to);
        }
        assert.equal(introStateAt(time + 0.3).fade, 0.5);
        assert.equal(introStateAt(time + 0.6).fade, 1);
        assert.equal(introStateAt(time + 0.6).previous, null);
    }
    assert.equal(introStateAt(29.99).done, false);
    assert.equal(introStateAt(30).done, true);
    assert.equal(introStateAt(32).done, true);
});

test('camera eases between image rectangles and the cover crop stays within each painting', () =>
{
    let i;
    let scene;
    let rect;
    let aspect;
    let field;

    for (i = 0; i < starts.length; i++)
    {
        scene = SCENES[i];
        assert.deepEqual(introStateAt(starts[i]).camera, scene.from);
        if (!scene.move)
        {
            rect = introStateAt(starts[i] + scene.duration / 2).camera;
            for (field of ['x', 'y', 'w', 'h'])
                assert.equal(rect[field], (scene.from[field] + scene.to[field]) / 2);
        }
    }
    assert.equal(introStateAt(1.5).camera.x, 74.75);
    assert.deepEqual(introStateAt(19).camera, SCENES[3].to);
    assert.deepEqual(introStateAt(30).camera, SCENES[4].to);
    for (i = 0; i <= 900; i++)
    {
        for (aspect of [0.4, 9 / 16, 1.5])
        {
            rect = coverRect(introStateAt(i / 30).camera, aspect);
            assert.ok(Math.abs(rect.w / rect.h - aspect) < 1e-9);
            assert.ok(rect.x >= 0 && rect.y >= 0);
            assert.ok(rect.x + rect.w <= 768.001 && rect.y + rect.h <= 1152.001);
        }
    }
});

test('narration fades silently and only Zeryn types and blips in either language', () =>
{
    let i;
    let lang;
    let start;
    let cue;
    let line;

    for (i = 0; i < starts.length; i++)
    {
        cue = SCENES[i].cue;
        start = starts[i] + cue.start;
        assert.equal(introStateAt(start - 0.01).subtitle, null);
        assert.equal(introStateAt(starts[i] + cue.end).subtitle, null);
        for (lang of ['tr', 'en'])
        {
            line = introStateAt(start + 0.2, lang).subtitle;
            assert.equal(line.text, translate(lang, 'intro.' + (i + 1)));
            if (i === 3)
            {
                assert.equal(line.speaker, 'zeryn');
                assert.equal(line.visible, 6);
                assert.equal(line.blips.length, 1);
                assert.equal(introStateAt(start + 1, lang).subtitle.visible, line.text.length);
            }
            else
            {
                assert.equal(line.speaker, 'narrator');
                assert.equal(line.visible, undefined);
                assert.deepEqual(line.blips, []);
                assert.ok(line.alpha > 0 && line.alpha < 1);
                assert.equal(introStateAt(start + 0.5, lang).subtitle.alpha, 1);
            }
        }
    }
});

test('advance reveals the current cue without a blip burst, then moves to the next painting or ends', () =>
{
    let time;
    let state;
    let next;

    for (time of [0, 0.7, 18.1, 19.2])
    {
        state = introStateAt(time);
        next = advanceIntro(state);
        assert.deepEqual(next, { time, revealed: true });
        state = introStateAt(next.time, 'en', next.revealed);
        assert.equal(state.subtitle.complete, true);
        assert.deepEqual(state.subtitle.blips, []);
        assert.equal(advanceIntro(state).time, starts[state.index + 1]);
        assert.equal(advanceIntro(state, true).time, 30);
    }
    assert.equal(advanceIntro(introStateAt(11.95)).time, 12);
    assert.equal(advanceIntro(introStateAt(25)).time, 30);
});

test('particles, shake, spark and title are seekable and camera motion can be reduced', () =>
{
    let preset;
    let state;

    for (preset of ['dust', 'embers', 'stars'])
    {
        assert.deepEqual(particlesAt(preset, 2), particlesAt(preset, 2));
        assert.notDeepEqual(particlesAt(preset, 2), particlesAt(preset, 3));
    }
    assert.deepEqual(particlesAt('none', 2), []);
    assert.notEqual(introStateAt(14).glow, introStateAt(15).glow);
    assert.equal(introStateAt(25).title, 0);
    assert.equal(introStateAt(29).title, 1);
    state = introStateAt(18.34);
    assert.deepEqual(state, introStateAt(18.34));
    assert.deepEqual(introStateAt(18.34, 'en', false, true).camera, introStateAt(21, 'en', false, true).camera);
});

test('finish, Skip and Escape persist the first viewing without starting the tutorial', () =>
{
    let action;
    let storage;
    let store;
    let flow;
    let saved;

    for (action of ['introEnd', 'skip', 'escape'])
    {
        storage = new Map();
        storage.getItem = storage.get.bind(storage);
        storage.setItem = storage.set.bind(storage);
        store = createSaveStore(storage);
        flow = createFlow('', store.current, 'tr', 'first');
        assert.equal(flow.screen, 'intro');
        assert.equal(transition(flow, 'start'), flow);
        assert.equal(transition(flow, 'hidden'), flow);
        flow = transition(flow, action);
        assert.equal(flow.screen, 'play');
        assert.equal(flow.game.state, 'ready');
        assert.equal(flow.game.mode, 'tutorial');
        assert.equal(store.current.progress.introSeen, false);
        store.update(flow.save);
        saved = loadSave(storage);
        assert.equal(saved.progress.introSeen, true);
        assert.equal(saved.progress.tutorialDone, false);
        assert.equal(createFlow('', saved, 'en', 'again').screen, 'play');
    }
});

test('the replay in Settings returns there, giris=1 opens the menu afterwards', () =>
{
    let save;
    let menu;
    let settings;
    let intro;
    let action;

    save = loadSave();
    save.progress.introSeen = true;
    save.progress.tutorialDone = true;
    assert.equal(parseParams('?giris=1').intro, true);
    assert.equal(parseParams('?giris=2').intro, false);
    menu = createFlow('', save, 'en', 'menu');
    settings = transition(menu, 'settings');
    assert.equal(transition(menu, 'intro'), menu);
    for (intro of [transition(settings, 'intro'), createFlow('?giris=1', save, 'en', 'forced')])
    {
        assert.equal(intro.screen, 'intro');
        for (action of ['introEnd', 'skip', 'escape'])
        {
            assert.equal(transition(intro, action).screen, intro.from ? 'settings' : 'main');
            assert.equal(transition(intro, action).save, save);
        }
    }
    assert.equal(transition(transition(transition(settings, 'intro'), 'skip'), 'back').screen, 'main');
});
