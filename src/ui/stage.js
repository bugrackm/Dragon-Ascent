import { showKeys } from './key-hint.js';
import { flightInput } from './flight-input.js';
import { createAudioBridge } from '../audio-bridge.js';
import { translate } from '../i18n.js';
import { createInput } from '../input.js';
import { practiceHints, tutorialPaused } from '../tutorial.js';
import { HUD } from '../theme.js';
import { createHatch } from './hatch.js';
import { createIntro } from './intro.js';
import { createMenus } from './menus.js';
import { createSpeech } from './speech.js';
import { guardTouches } from './touch-guard.js';

export function browserStorage()
{
    try
    {
        return (window.localStorage);
    }
    catch
    {
        return (null);
    }
}

export function createStage(store, dispatch, get_flow)
{
    let flow;
    let name;
    let color;
    let stage;
    let canvas;
    let audio;
    let speech;
    let input;
    let menus;
    let climbing;
    let hatch;
    let intro;
    let jump_hint;

    function mode()
    {
        let active;

        active = get_flow();
        if (active.screen === 'play')
            return (active.game.mode);
        return (null);
    }

    flow = get_flow();
    for ([name, color] of Object.entries(HUD))
        document.documentElement.style.setProperty('--' + name, color);
    stage = document.querySelector('#stage');
    canvas = document.querySelector('#world');
    jump_hint = document.querySelector('#jump-hint');
    audio = createAudioBridge(document.querySelector('#mute-sound'), { store });
    speech = createSpeech(document, audio, store, flow.lang, flow.game.tutorial?.normalSeed ?? flow.game.seed);
    climbing = createInput(stage, document.querySelector('#item-slots'), document.querySelector('#skip-tutorial'),
        () => mode() === 'normal' || mode() === 'tutorial', document.querySelector('#continue-tutorial'), speech.press);
    input = flightInput(stage, climbing, mode, () => get_flow().save.settings.flight,
        document.querySelector('#flight-stick'), canvas);
    guardTouches(stage, () => mode() !== null);
    menus = createMenus(document, dispatch, audio);
    hatch = createHatch(document, dispatch);
    intro = createIntro(document, canvas, audio, dispatch, !store.current.progress.introSeen);

    function showHint(game, lang, paused)
    {
        let device;
        let hint;
        let hidden;
        let hints;
        let key;

        device = input.device();
        hints = practiceHints(game.tutorial?.lesson, game.grounded);
        if (game.mode === 'normal' && game.grounded)
            hints = ['hint.jump'];
        hidden = paused || game.state !== 'running' || !hints.length;
        if (jump_hint.hidden !== hidden)
            jump_hint.hidden = hidden;
        if (hidden)
            return ('');
        hint = '';
        for (key of hints)
        {
            if (hint)
                hint += ' · ';
            hint += translate(lang, key + '.' + device);
        }
        if (jump_hint.dataset.text !== hint)
        {
            jump_hint.dataset.text = hint;
            showKeys(jump_hint, hint);
        }
        return (hint);
    }

    function updateUi(current, dt, events)
    {
        let game;
        let paused;
        let hint;

        if (current.screen === 'intro')
            menus(current, dt);
        if (intro(current, dt))
            return (false);
        if (hatch(current, dt))
            return (false);
        if (current.screen === 'hatch')
        {
            menus(current, dt);
            return (true);
        }
        game = current.game;
        paused = current.screen === 'pause' || (game.state === 'running' && current.screen !== 'play');
        audio.update(game, events, paused || tutorialPaused(game.tutorial?.lesson), current.screen === 'settings');
        hint = showHint(game, current.lang, paused);
        speech(game, events, dt, paused, hint);
        current.save = store.current;
        menus(current, dt);
        input.show();
        return (true);
    }

    function fit(rules)
    {
        let width;
        let height;
        let css_width;
        let pixel_height;
        let dpr;

        width = window.visualViewport?.width ?? window.innerWidth;
        height = window.visualViewport?.height ?? window.innerHeight;
        if (!width || !height)
            return;
        css_width = Math.min(width, height * rules.width / rules.minViewHeight);
        dpr = Math.min(window.devicePixelRatio || 1, rules.maxDpr);
        stage.style.width = css_width + 'px';
        stage.style.height = height + 'px';
        width = Math.max(1, Math.round(css_width * dpr));
        pixel_height = Math.max(1, Math.round(height * dpr));
        if (canvas.width !== width)
            canvas.width = width;
        if (canvas.height !== pixel_height)
            canvas.height = pixel_height;
        return (Math.max(rules.minViewHeight, rules.width * height / css_width));
    }

    return ({ canvas, audio, speech, input, updateUi, fit });
}
