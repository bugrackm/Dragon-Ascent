import { flightInput } from './flight-input.js';
import { createAudioBridge } from '../audio-bridge.js';
import { createInput } from '../input.js';
import { HUD } from '../theme.js';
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

export function createStage(store, dispatch, current)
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

    function mode()
    {
        let active;

        active = current();
        if (active.screen === 'play')
            return (active.game.mode);
        return (null);
    }

    flow = current();
    for ([name, color] of Object.entries(HUD))
        document.documentElement.style.setProperty('--' + name, color);
    stage = document.querySelector('#stage');
    canvas = document.querySelector('#world');
    audio = createAudioBridge(document.querySelector('#mute-sound'), { store });
    speech = createSpeech(document, audio, store, flow.lang, flow.game.tutorial?.normalSeed ?? flow.game.seed);
    climbing = createInput(stage, document.querySelector('#item-slots'), document.querySelector('#skip-tutorial'),
        () => mode() === 'normal' || mode() === 'tutorial');
    input = flightInput(stage, climbing, mode);
    menus = createMenus(document, dispatch);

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

    return ({ canvas, audio, speech, input, menus, fit });
}
