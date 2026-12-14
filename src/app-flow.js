import { buyUpgrade, canEvolve, evolve } from './evolution.js';
import { createGame, stepGame } from './game.js';
import { LANGUAGES } from './i18n.js';
import { clamp, parseParams } from './params.js';
import { bankRun, resetProgress } from './save.js';
import { canRetry } from './status.js';

const features = Object.freeze({ intro: true, boss: false });

export function menuOptions(save, flags = features)
{
    return ({
        intro: flags.intro, wardens: flags.boss,
        locked: flags.boss && !save.progress.bossUnlocked,
    });
}

export function createFlow(query, save, lang, seed, height)
{
    let params;
    let mode;
    let screen;
    let game;

    params = parseParams(query, save);
    mode = 'normal';
    screen = 'main';
    if (params.tutorial || !save.progress.tutorialDone)
    {
        mode = 'tutorial';
        screen = 'play';
    }
    game = createGame(params.seed ?? seed, params, height, mode);
    if (params.intro || !save.progress.introSeen)
        screen = 'intro';
    return ({ query, save, lang, game, screen, replay: false });
}

function mainMenu(flow, seed)
{
    let game;
    let params;

    params = flow.game.params;
    game = createGame(params.seed ?? seed, params, flow.game.viewHeight);
    return ({ ...flow, game, screen: 'main', replay: false });
}

export function afterStep(flow, game)
{
    let save;
    let new_best;

    if (flow.game.state !== 'dead' && game.state === 'dead')
    {
        save = bankRun(flow.save, game);
        new_best = save.stats.bestFloor > flow.save.stats.bestFloor;
        return ({ ...flow, game, save, newBest: new_best, screen: 'over' });
    }
    if (flow.replay && !game.tutorial)
        return ({ ...flow, game, screen: 'main', replay: false });
    return ({ ...flow, game });
}

function start(flow, action, seed)
{
    let game;

    game = flow.game;
    if (action === 'tutorial')
        game = createGame(game.seed, game.params, game.viewHeight, 'tutorial');
    game = stepGame(game, { start: true, seed }, game.params.rules.step);
    return ({ ...flow, game, screen: 'play', replay: flow.replay || action === 'tutorial' });
}

function changeSetting(flow, action, value)
{
    let settings;
    let lang;

    lang = flow.lang;
    settings = { ...flow.save.settings };
    if (action === 'language' && LANGUAGES.includes(value))
    {
        lang = value;
        settings.lang = value;
    }
    else if ((action === 'music' || action === 'sfx') && Number.isFinite(value))
        settings[action] = clamp(value, 0, 100) / 100;
    else if (action === 'sound')
        settings.muted = !settings.muted;
    else
        return (flow);
    return ({ ...flow, lang, save: { ...flow.save, settings } });
}

function purchase(flow, action, id)
{
    let save;
    let params;

    if (action === 'evolve')
        save = evolve(flow.save);
    else
        save = buyUpgrade(flow.save, id);
    if (save === flow.save)
        return (flow);
    params = parseParams(flow.query, save);
    return ({ ...flow, save, game: { ...flow.game, params } });
}

export function transition(flow, action, value)
{
    let screen;
    let game;
    let save;

    ({ screen, game, save } = flow);
    if (screen === 'main' && action === 'intro' && features.intro)
        return ({ ...flow, screen: 'intro' });
    if (screen === 'intro')
    {
        if (action !== 'introEnd' && action !== 'skip' && action !== 'escape')
            return (flow);
        if (!save.progress.introSeen)
            save = { ...save, progress: { ...save.progress, introSeen: true } };
        return ({ ...flow, save, screen: game.tutorial ? 'play' : 'main' });
    }
    if (screen === 'play')
    {
        if (game.state === 'running' && (action === 'pause' || action === 'hidden' || action === 'escape'))
            return ({ ...flow, screen: 'pause' });
        if (game.state === 'ready' && action === 'start')
            return (start(flow, action));
    }
    if (screen === 'main' && (action === 'climb' || action === 'tutorial'))
        return (start(flow, action));
    if (screen === 'pause' && (action === 'escape' || action === 'resume'))
        return ({ ...flow, screen: 'play' });
    if (screen === 'over' && (action === 'again' || action === 'tap') && canRetry(game))
        return (start(flow, action, value));
    if ((screen === 'pause' || screen === 'over') && action === 'menu')
    {
        if (screen === 'pause')
            save = bankRun(save, { ...game, state: 'dead' });
        return (mainMenu({ ...flow, save }, value));
    }
    if (action === 'settings' && (screen === 'main' || screen === 'pause'))
        return ({ ...flow, screen: action, from: screen });
    if (action === 'dragon' && (screen === 'main' || (screen === 'over' && canEvolve(save))))
        return ({ ...flow, screen: action, from: screen });
    if (screen === 'confirm')
    {
        if (action === 'confirm')
            return (createFlow(flow.query, resetProgress(save), flow.lang, value, game.viewHeight));
        if (action === 'cancel' || action === 'escape')
            return ({ ...flow, screen: 'settings' });
    }
    if (screen === 'settings' || screen === 'dragon')
    {
        if (action === 'back' || action === 'escape')
            return ({ ...flow, screen: flow.from });
        if (screen === 'settings' && action === 'reset')
            return ({ ...flow, screen: 'confirm' });
        if (screen === 'settings')
            return (changeSetting(flow, action, value));
        if (action === 'evolve' || action === 'upgrade')
            return (purchase(flow, action, value));
    }
    return (flow);
}
