import { selectedStage } from '../species.js';
import { showFightResult, showWardens } from './wardens.js';
import { menuOptions } from '../app-flow.js';
import { resultShopLabel } from '../evolution.js';
import { translate } from '../i18n.js';
import { applyStaticText } from '../render/text.js';
import { canRetry, deathCause } from '../status.js';
import { showShop } from './shop.js';

function showMain(root, save, lang)
{
    let options;
    let wardens;

    options = menuOptions(save);
    root.querySelector('#intro').hidden = !options.intro;
    wardens = root.querySelector('#wardens');
    wardens.hidden = !options.wardens;
    wardens.disabled = options.locked;
    wardens.querySelector('small').hidden = !options.locked;
    root.querySelector('#best').textContent = translate(lang, 'menu.best', { n: save.stats.bestFloor });
}

function showResult(root, flow)
{
    let game;
    let lang;
    let save;
    let button;
    let label;
    let longest_chain;
    let suffix;
    let best;

    ({ game, lang, save } = flow);
    longest_chain = root.querySelector('#longest-chain');
    best = game.chain?.best ?? 0;
    longest_chain.hidden = !!game.tutorial || best < 2;
    if (!longest_chain.hidden)
    {
        if (best > game.savedBestChain)
            suffix = translate(lang, 'hud.chain_record');
        else
            suffix = translate(lang, 'over.chain_best', { n: game.savedBestChain });
        longest_chain.textContent = translate(lang, 'over.longest_chain', { n: best }) + ' · ' + suffix;
    }
    root.querySelector('#record').hidden = !flow.newBest;
    root.querySelector('#result').textContent = translate(lang, 'over.floor', { n: game.floor });
    root.querySelector('#cause').textContent = deathCause(game, lang);
    root.querySelector('#reward').hidden = !!game.tutorial;
    root.querySelector('#earned').textContent = translate(lang, 'over.earned', { n: game.coins });
    root.querySelector('#total').textContent = translate(lang, 'over.total', { n: save.wallet.scales });
    button = root.querySelector('#over [data-action="dragon"]');
    label = resultShopLabel(save);
    button.hidden = !label;
    if (label)
        button.textContent = translate(lang, label);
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
    for (button of root.querySelectorAll('[data-action="theme"]'))
        button.setAttribute('aria-pressed', String(settings.theme === button.dataset.value));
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

function bindButtons(menus, pause, dispatch)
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
        if (menus.dataset.screen === 'hatch')
            dispatch('skip');
        else if (!button && menus.dataset.screen === 'over')
            dispatch('tap');
        else if (button?.dataset.action)
            dispatch(button.dataset.action, button.dataset.value);
    });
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
    bindButtons(menus, pause, dispatch);
    bindSliders(root, menus, dispatch, audio);
    window.addEventListener('keydown', (event) =>
    {
        menuKey(event, screen, dispatch);
    });

    function open(next)
    {
        let panel;
        let playing;
        let slot;

        screen = next;
        playing = screen === 'play';
        menus.hidden = playing || screen === 'intro';
        hud.hidden = !playing;
        slot = root.querySelector(playing ? '.hud-extra' : '#menu-speech');
        slot.append(speech);
        speech.inert = screen === 'over';
        menus.dataset.screen = screen;
        menus.scrollTop = 0;
        for (panel of menus.querySelectorAll('.panel'))
            panel.hidden = panel.id !== screen;
        if (!menus.hidden)
            root.querySelector('#' + screen).focus({ preventScroll: true });
    }

    return (function update(flow)
    {
        let game;
        let wallet;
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
        if (screen === flow.screen && save === flow.save && lang === flow.lang)
            return;
        changed = screen !== flow.screen;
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
        if (flow.screen === 'boss-result')
            showFightResult(root, flow);
        if (flow.screen === 'main')
            showMain(root, save, lang);
        if (flow.screen === 'dragon')
            showShop(root, save, lang, evolved);
        if (flow.screen === 'settings')
        {
            showSettings(root, save.settings, lang);
            root.querySelector('#replay-tutorial').hidden = flow.from !== 'main';
        }
        if (flow.screen === 'over')
            showResult(root, flow);
        if (changed)
            open(flow.screen);
    });
}
