import { selectedStage } from '../species.js';
import { showWardens } from './wardens.js';
import { menuOptions } from '../app-flow.js';
import { CHOICES } from '../settings.js';
import { motionSettings } from './motion.js';
import { createPanelMotion } from './panel-motion.js';
import { createResults } from './results.js';
import { translate } from '../i18n.js';
import { applyStaticText } from '../render/text.js';
import { canRetry } from '../status.js';
import { showShop } from './shop.js';

function showMain(root, save, lang)
{
    let options;
    let wardens;

    options = menuOptions(save);
    wardens = root.querySelector('#wardens');
    wardens.hidden = !options.wardens;
    wardens.disabled = options.locked;
    wardens.querySelector('small').hidden = !options.locked;
    root.querySelector('#best').textContent = translate(lang, 'menu.best', { n: save.stats.bestFloor });
}

function showVolume(root, key, volume)
{
    root.querySelector('#' + key).style.setProperty('--volume', volume + '%');
    root.querySelector('#' + key + '-value').textContent = volume + '%';
}

function showSettings(root, settings, lang)
{
    let button;
    let key;
    let volume;

    for (button of root.querySelectorAll('[data-action="language"]'))
        button.setAttribute('aria-pressed', String(lang === button.dataset.value));
    for (key of Object.keys(CHOICES))
    {
        for (button of root.querySelectorAll('[data-action="' + key + '"]'))
            button.setAttribute('aria-pressed', String(settings[key] === button.dataset.value));
    }
    for (key of ['music', 'sfx'])
    {
        volume = Math.round(settings[key] * 100);
        root.querySelector('#' + key).value = volume;
        showVolume(root, key, volume);
    }
    button = root.querySelector('[data-action="sound"]');
    button.setAttribute('aria-checked', String(!settings.muted));
    button.textContent = translate(lang, settings.muted ? 'settings.off' : 'settings.on');
}

const OWN_CUE = new Set(['climb', 'again', 'tutorial', 'fight', 'resume', 'evolve', 'upgrade']);

function bindButtons(menus, pause, dispatch, audio)
{
    pause.addEventListener('pointerdown', (event) =>
    {
        event.stopPropagation();
    });
    pause.addEventListener('keydown', (event) =>
    {
        if (event.code === 'Space' || event.code === 'Enter')
            event.stopPropagation();
    });
    pause.addEventListener('click', () =>
    {
        if (pause.disabled)
            return;
        audio?.play('ui_tap');
        dispatch('pause');
    });
    menus.addEventListener('pointerdown', (event) =>
    {
        event.stopPropagation();
    });
    menus.addEventListener('click', (event) =>
    {
        let button;

        button = event.target.closest('button');
        if (menus.inert || button?.disabled)
            return;
        if (button && !OWN_CUE.has(button.dataset.action))
            audio?.play('ui_tap');
        if (menus.dataset.screen === 'hatch')
            dispatch('skip');
        else if (!button && menus.dataset.screen === 'over')
            dispatch('tap');
        else if (button?.dataset.action)
            dispatch(button.dataset.action, button.dataset.value);
    }, true);
}

function bindSliders(root, menus, dispatch, audio)
{
    menus.addEventListener('input', (event) =>
    {
        let id;
        let volume;

        ({ id, valueAsNumber: volume } = event.target);
        if (menus.dataset.screen !== 'settings' || (id !== 'music' && id !== 'sfx'))
            return;
        audio.previewVolume(id, volume / 100);
        showVolume(root, id, volume);
    });
    menus.addEventListener('change', (event) =>
    {
        let id;
        let volume;

        ({ id, valueAsNumber: volume } = event.target);
        if (menus.dataset.screen !== 'settings' || (id !== 'music' && id !== 'sfx'))
            return;
        dispatch(id, volume);
        if (id === 'sfx')
            audio.play('ui_tap');
    });
}

function menuKey(event, screen, dispatch)
{
    let action;

    if (event.code === 'Escape')
        action = 'escape';
    else if (screen === 'play' && event.code === 'KeyP')
        action = 'pause';
    else if (event.code === 'Space' || event.code === 'Enter')
    {
        if (event.target.closest?.('button, input'))
        {
            if (event.repeat)
                event.preventDefault();
            return;
        }
        if (screen === 'hatch')
            action = 'skip';
        if (screen === 'pause')
            action = 'resume';
        if (screen === 'over' || screen === 'boss-result')
            action = 'again';
        if (screen === 'main')
            action = 'climb';
    }
    if (!action)
        return;
    event.preventDefault();
    if (!event.repeat)
        dispatch(action);
}

export function createMenus(root, dispatch, audio)
{
    let menus;
    let motion;
    let panels;
    let results;
    let pause;
    let hud;
    let speech;
    let again;
    let skip;
    let screen;
    let lang;
    let save;

    menus = root.querySelector('#menus');
    pause = root.querySelector('#pause-run');
    hud = root.querySelector('#hud');
    speech = root.querySelector('#speech');
    skip = root.querySelector('#skip-tutorial');
    again = root.querySelector('#over [data-action="again"]');
    motion = motionSettings(root);
    panels = createPanelMotion(menus, hud, motion);
    results = createResults(root, motion, audio);
    bindButtons(menus, pause, dispatch, audio);
    bindSliders(root, menus, dispatch, audio);
    window.addEventListener('keydown', (event) =>
    {
        menuKey(event, screen, dispatch);
    });

    function reveal(flow, previous)
    {
        let panel;

        if (screen === 'over' || screen === 'boss-result')
            results.show(flow, previous === 'dragon');
        panel = root.querySelector('#' + screen);
        panel.hidden = false;
        panels.enter(panel, previous);
        panel.focus({ preventScroll: true });
    }

    function open(flow)
    {
        let panel;
        let playing;
        let slot;
        let previous;

        previous = screen;
        screen = flow.screen;
        playing = screen === 'play';
        hud.hidden = !playing;
        slot = root.querySelector(playing ? '.hud-extra' : '#menu-speech');
        slot.append(speech);
        speech.inert = screen === 'over';
        menus.dataset.screen = screen;
        delete menus.dataset.falling;
        results.cancel();
        if (playing && panels.leave(previous))
            return;
        panels.cancel();
        menus.hidden = playing || screen === 'intro';
        menus.scrollTop = 0;
        for (panel of menus.querySelectorAll('.panel'))
            panel.hidden = true;
        if (menus.hidden)
            return;
        if (screen === 'over' && previous === 'play' && results.waiting(flow.game))
        {
            menus.dataset.falling = 'true';
            return;
        }
        reveal(flow, previous);
    }

    return (function update(flow, dt = 0)
    {
        let game;
        let wallet;
        let row;
        let changed;
        let evolved;
        let hidden;
        let disabled;

        game = flow.game;
        hidden = flow.screen !== 'play' || game.state !== 'running';
        if (pause.hidden !== hidden)
            pause.hidden = hidden;
        hidden = hidden || !game.tutorial;
        if (skip.hidden !== hidden)
            skip.hidden = hidden;
        if (flow.screen === 'over')
        {
            disabled = !canRetry(game);
            if (again.disabled !== disabled)
                again.disabled = disabled;
        }
        changed = screen !== flow.screen;
        if (!changed)
        {
            if (screen === 'over' && menus.dataset.falling && !results.waiting(game))
            {
                delete menus.dataset.falling;
                reveal(flow, 'play');
            }
            else if (screen === 'over' || screen === 'boss-result')
                results.advance(flow, dt);
            if (save === flow.save && lang === flow.lang)
                return;
        }
        evolved = !changed && screen === 'dragon' && save.dragon.selected === flow.save.dragon.selected
            && selectedStage(save) !== selectedStage(flow.save);
        save = flow.save;
        if (lang !== flow.lang)
        {
            lang = flow.lang;
            root.documentElement.lang = lang;
            applyStaticText(root, lang);
        }
        for (wallet of root.querySelectorAll('.wallet span'))
            wallet.textContent = translate(lang, 'menu.scales', { n: save.wallet.scales });
        hud.dataset.mode = game.mode;
        root.querySelector('#boss-health').hidden = game.mode !== 'boss';
        root.querySelector('#pause small').hidden = game.mode === 'boss';
        if (flow.screen === 'selection')
            showWardens(root, save, lang);
        if (flow.screen === 'main')
            showMain(root, save, lang);
        if (flow.screen === 'dragon')
            showShop(root, save, lang, evolved);
        if (flow.screen === 'settings')
        {
            showSettings(root, save.settings, lang);
            for (row of ['#replay-tutorial', '#replay-intro'])
                root.querySelector(row).hidden = flow.from !== 'main';
        }
        if (changed)
            open(flow);
        else if (!menus.dataset.falling && (screen === 'over' || screen === 'boss-result'))
            results.show(flow, false);
    });
}
