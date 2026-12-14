import { showFightResult, showWardens } from './wardens.js';
import { menuOptions } from '../app-flow.js';
import { canEvolve } from '../evolution.js';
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
    root.querySelector('#main .crest img').src = './assets/zeryn/portrait-' + save.dragon.stage + '.webp';
    root.querySelector('#best').textContent = translate(lang, 'menu.best', { n: save.stats.bestFloor });
}

function showResult(root, flow)
{
    let game;
    let lang;
    let save;

    ({ game, lang, save } = flow);
    root.querySelector('#record').hidden = !flow.newBest;
    root.querySelector('#result').textContent = translate(lang, 'over.floor', { n: game.floor });
    root.querySelector('#cause').textContent = deathCause(game, lang);
    root.querySelector('#reward').hidden = !!game.tutorial;
    root.querySelector('#earned').textContent = translate(lang, 'over.earned', { n: game.coins });
    root.querySelector('#total').textContent = translate(lang, 'over.total', { n: save.wallet.scales });
    root.querySelector('#over [data-action="dragon"]').hidden = !canEvolve(save);
}

function showSettings(root, settings, lang)
{
    let button;
    let key;
    let volume;

    for (button of root.querySelectorAll('[data-action="language"]'))
        button.setAttribute('aria-pressed', String(lang === button.dataset.value));
    for (key of ['music', 'sfx'])
    {
        volume = Math.round(settings[key] * 100);
        root.querySelector('#' + key).value = volume;
        root.querySelector('#' + key + '-value').textContent = volume + '%';
    }
    button = root.querySelector('[data-action="sound"]');
    button.setAttribute('aria-pressed', String(!settings.muted));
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
        if (!button && menus.dataset.screen === 'over')
            dispatch('tap');
        else if (button?.dataset.action)
            dispatch(button.dataset.action, button.dataset.value);
    });
    menus.addEventListener('input', (event) =>
    {
        dispatch(event.target.id, event.target.valueAsNumber);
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

export function createMenus(root, dispatch)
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
        menus.hidden = playing;
        hud.hidden = !playing;
        slot = root.querySelector(playing ? '.hud-extra' : '#menu-speech');
        slot.append(speech, root.querySelector('#speech-text'));
        speech.inert = screen === 'over';
        menus.dataset.screen = screen;
        menus.scrollTop = 0;
        for (panel of menus.querySelectorAll('.panel'))
            panel.hidden = panel.id !== screen;
        if (!playing)
            root.querySelector('#' + screen).focus({ preventScroll: true });
    }

    return (function update(flow)
    {
        let game;
        let wallet;
        let changed;
        let evolved;

        game = flow.game;
        pause.hidden = flow.screen !== 'play' || game.state !== 'running';
        skip.hidden = pause.hidden || !game.tutorial;
        if (flow.screen === 'over')
            again.disabled = !canRetry(game);
        if (screen === flow.screen && save === flow.save && lang === flow.lang)
            return;
        changed = screen !== flow.screen;
        evolved = !changed && screen === 'dragon' && save.dragon.stage !== flow.save.dragon.stage;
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
            showSettings(root, save.settings, lang);
        if (flow.screen === 'over')
            showResult(root, flow);
        if (changed)
            open(flow.screen);
    });
}
