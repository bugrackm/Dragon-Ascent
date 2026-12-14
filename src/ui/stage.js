import { flightInput } from './flight-input.js';
import { createAudioBridge } from '../audio-bridge.js';
import { createInput } from '../input.js';
import { HUD } from '../theme.js';
import { createIntro } from './intro.js';
import { createMenus } from './menus.js';
import { createSpeech } from './speech.js';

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
    let intro;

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
    audio = createAudioBridge(document.querySelector('#mute-sound'), { store });
    speech = createSpeech(document, audio, store, flow.lang, flow.game.tutorial?.normalSeed ?? flow.game.seed);
    climbing = createInput(stage, document.querySelector('#item-slots'), document.querySelector('#skip-tutorial'),
        () => mode() === 'normal' || mode() === 'tutorial');
    input = flightInput(stage, climbing, mode);
    menus = createMenus(document, dispatch, audio);
    intro = createIntro(document, canvas, audio, dispatch, !store.current.progress.introSeen);

    function updateUi(current, dt, events)
    {
        let game;
        let paused;

        if (current.screen === 'intro')
            menus(current);
        if (intro(current, dt))
            return (false);
        game = current.game;
        paused = current.screen === 'pause' || (game.state === 'running' && current.screen !== 'play');
        audio.update(game, events, paused, current.screen === 'settings');
        speech(game, events, dt, paused, input.device(), store.current.dragon.stage);
        current.save = store.current;
        menus(current);
        return (true);
    }

    function fit(rules)
    {
        let width;
        let height;
        let css_width;
        let dpr;

        width = window.visualViewport?.width ?? window.innerWidth;
        height = window.visualViewport?.height ?? window.innerHeight;
        if (!width || !height)
            return;
        css_width = Math.min(width, height * rules.width / rules.minViewHeight);
        dpr = Math.min(window.devicePixelRatio || 1, rules.maxDpr);
        stage.style.width = css_width + 'px';
        stage.style.height = height + 'px';
        canvas.width = Math.max(1, Math.round(css_width * dpr));
        canvas.height = Math.max(1, Math.round(height * dpr));
        return (Math.max(rules.minViewHeight, rules.width * height / css_width));
    }

    return ({ canvas, audio, speech, input, updateUi, fit });
}
