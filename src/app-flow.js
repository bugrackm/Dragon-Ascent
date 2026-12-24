import { available, selectedStage } from './species.js';
import { createFight } from './boss/fight.js';
import { wardenById, wardenCard } from './boss/wardens.js';
import { buyUpgrade, evolve, resultShopLabel } from './evolution.js';
import { createGame, stepGame } from './game.js';
import { LANGUAGES } from './i18n.js';
import { clamp, parseParams } from './params.js';
import { bankRun, bankVictory, checkpointRun, clearPendingRun, markHatched, pendingHatch, resetProgress } from './save.js';
import { canRetry } from './status.js';
import { MENU_THEMES } from './theme.js';

const features = Object.freeze({ boss: true });

export function menuOptions(save, flags = features)
{
    return ({
        wardens: flags.boss,
        locked: flags.boss && !save.progress.bossUnlocked,
    });
}

export function menuTheme(flow)
{
    let screen;

    screen = flow.screen;
    if (screen === 'settings' || screen === 'confirm' || screen === 'dragon')
        screen = flow.from;
    if (screen === 'main' || screen === 'selection' || screen === 'hatch')
        return (flow.save.settings.theme);
    return (null);
}

function tutorialGame(query, save, seed, params, height)
{
    let flags;
    let game;

    if (params.species === 'zeryn')
        return (createGame(seed, params, height, 'tutorial'));
    flags = new URLSearchParams(query);
    flags.set('soy', 'zeryn');
    game = createGame(seed, parseParams(flags, save), height, 'tutorial');
    game.tutorial.normalParams = params;
    return (game);
}

function withPendingHatch(flow)
{
    let hatch;

    hatch = pendingHatch(flow.save);
    if (!hatch)
        return (flow);
    return ({ ...flow, screen: 'hatch', hatch, afterHatch: flow.screen });
}

export function createFlow(query, save, lang, seed, height)
{
    let params;
    let screen;
    let game;
    let card;

    params = parseParams(query, save);
    if (params.hatch)
    {
        game = createGame(params.seed ?? seed, params, height);
        return ({ query, save, lang, game, screen: 'hatch', hatch: params.hatch, afterHatch: 'selection', replay: true });
    }
    card = wardenById(new URLSearchParams(query).get('bekci'));
    if (features.boss && card?.enabled)
    {
        game = createFight(params.seed ?? seed, params, height, card.id);
        return ({ query, save, lang, game, screen: 'play', replay: false });
    }
    screen = 'main';
    if (params.tutorial || !save.progress.tutorialDone)
    {
        game = tutorialGame(query, save, params.seed ?? seed, params, height);
        screen = 'play';
    }
    else
        game = createGame(params.seed ?? seed, params, height);
    if (params.intro || !save.progress.introSeen)
        screen = 'intro';
    return (withPendingHatch({ query, save, lang, game, screen, replay: false }));
}

function mainMenu(flow, seed)
{
    let game;
    let params;

    params = flow.game.tutorial?.normalParams ?? flow.game.params;
    game = createGame(params.seed ?? seed, params, flow.game.viewHeight);
    return ({ ...flow, game, screen: 'main', replay: false });
}

function fightResult(flow, game)
{
    let save;
    let reward;
    let time;
    let new_time;
    let hatch;

    if (flow.game.state !== 'running')
        return (flow);
    if (game.state === 'running')
        return ({ ...flow, game });
    save = flow.save;
    new_time = false;
    reward = 0;
    if (game.state === 'victory')
    {
        time = game.tick * game.params.rules.step;
        save = bankVictory(save, game.id, time);
        new_time = save !== flow.save && time < (flow.save.progress.wardens?.[game.id]?.bestTime ?? Infinity);
        reward = save.wallet.scales - flow.save.wallet.scales;
        hatch = pendingHatch(save);
    }
    return ({ ...flow, game, save, reward, hatch, newTime: new_time, screen: 'boss-result' });
}

export function afterStep(flow, game)
{
    let save;
    let new_best;

    if (game.mode === 'boss')
        return (fightResult(flow, game));
    if (flow.game.state !== 'dead' && game.state === 'dead')
    {
        save = bankRun(clearPendingRun(flow.save), game);
        new_best = save.stats.bestFloor > flow.save.stats.bestFloor;
        return ({ ...flow, game, save, newBest: new_best, screen: 'over' });
    }
    if (flow.game.tutorial && !game.tutorial)
        game = { ...game, savedBestChain: flow.save.progress.bestChain };
    if (flow.replay && !game.tutorial)
        return (withPendingHatch({ ...flow, game, screen: 'main', replay: false }));
    return ({ ...flow, game });
}

function start(flow, action, seed)
{
    let game;

    game = flow.game;
    if (action === 'tutorial')
        game = tutorialGame(flow.query, flow.save, game.seed, game.params, game.viewHeight);
    game = stepGame(game, { start: true, seed }, game.params.rules.step);
    if (game.mode === 'normal')
        game = { ...game, savedBestChain: flow.save.progress.bestChain };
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
    else if (action === 'theme' && MENU_THEMES.includes(value) && value !== settings.theme)
        settings.theme = value;
    else if ((action === 'music' || action === 'sfx') && Number.isFinite(value))
    {
        settings[action] = clamp(value, 0, 100) / 100;
        if (settings[action] === flow.save.settings[action])
            return (flow);
    }
    else if (action === 'sound')
        settings.muted = !settings.muted;
    else
        return (flow);
    return ({ ...flow, lang, save: { ...flow.save, settings } });
}

function changeDragon(flow, action, id)
{
    let save;
    let params;

    if (action === 'species')
    {
        if (!available(flow.save, id) || flow.save.dragon.selected === id)
            return (flow);
        save = { ...flow.save, dragon: { selected: id } };
    }
    else if (action === 'evolve')
        save = evolve(flow.save);
    else
        save = buyUpgrade(flow.save, id);
    if (save === flow.save)
        return (flow);
    params = parseParams(flow.query, save);
    return ({ ...flow, save, game: { ...flow.game, params } });
}

export function transition(flow, action, value, next_seed)
{
    let next;

    next = handleAction(flow, action, value, next_seed);
    if (next.screen === 'main' && flow.screen !== 'main')
        return (withPendingHatch(next));
    return (next);
}

function handleAction(flow, action, value, next_seed)
{
    let screen;
    let game;
    let save;
    let card;
    let seed;

    ({ screen, game, save } = flow);
    if (action === 'hidden' && game.state === 'running')
    {
        save = checkpointRun(save, game);
        if (screen === 'play')
            return ({ ...flow, save, screen: 'pause' });
        if (save !== flow.save)
            return ({ ...flow, save });
        return (flow);
    }
    if (screen === 'main' && action === 'wardens' && features.boss && save.progress.bossUnlocked)
        return ({ ...flow, screen: 'selection' });
    if (screen === 'selection' && (action === 'back' || action === 'escape'))
        return ({ ...flow, screen: 'main' });
    if (screen === 'selection' && action === 'fight')
    {
        card = wardenCard(save.progress, value, selectedStage(save));
        if (!features.boss || !card?.enabled || !card.unlocked)
            return (flow);
        seed = game.params.seed ?? next_seed?.() ?? game.seed;
        game = createFight(seed, game.params, game.viewHeight, card.id);
        return ({ ...flow, game, screen: 'play' });
    }
    if (screen === 'hatch' && (action === 'skip' || action === 'escape' || action === 'hatchEnd'))
    {
        if (!flow.replay)
            save = markHatched(save, flow.hatch);
        return ({ ...flow, save, screen: flow.afterHatch, hatch: null, afterHatch: null, replay: false });
    }
    if (screen === 'boss-result' && flow.hatch && (action === 'again' || action === 'back' || action === 'escape'))
        return ({ ...mainMenu(flow, game.seed), screen: 'hatch', afterHatch: 'selection' });
    if (screen === 'boss-result' && action === 'again')
    {
        seed = game.params.seed ?? value ?? next_seed?.() ?? game.seed;
        game = createFight(seed, game.params, game.viewHeight, game.id);
        return ({ ...flow, game, screen: 'play' });
    }
    if (screen === 'boss-result' && (action === 'back' || action === 'escape'))
    {
        flow = mainMenu(flow, game.seed);
        if (save.progress.bossUnlocked)
            return ({ ...flow, screen: 'selection' });
        return (flow);
    }
    if (screen === 'intro')
    {
        if (action !== 'introEnd' && action !== 'skip' && action !== 'escape')
            return (flow);
        if (!save.progress.introSeen)
            save = { ...save, progress: { ...save.progress, introSeen: true } };
        screen = 'main';
        if (game.tutorial)
            screen = 'play';
        else if (flow.from === 'main')
            screen = 'settings';
        return ({ ...flow, save, screen });
    }
    if (screen === 'play')
    {
        if (game.state === 'running' && (action === 'pause' || action === 'escape'))
            return ({ ...flow, screen: 'pause' });
        if (game.state === 'ready' && action === 'start')
            return (start(flow, action));
    }
    if (screen === 'main' && action === 'climb')
        return (start(flow, action));
    if (screen === 'settings' && flow.from === 'main' && action === 'tutorial')
        return (start(flow, action));
    if (screen === 'settings' && flow.from === 'main' && action === 'intro')
        return ({ ...flow, screen: 'intro' });
    if (screen === 'pause' && (action === 'escape' || action === 'resume'))
        return ({ ...flow, save: clearPendingRun(save), screen: 'play' });
    if (screen === 'over' && (action === 'again' || action === 'tap') && canRetry(game))
        return (start(flow, action, value));
    if ((screen === 'pause' || screen === 'over') && action === 'menu')
    {
        if (screen === 'pause')
            save = bankRun(clearPendingRun(save), { ...game, state: 'dead' });
        return (mainMenu({ ...flow, save }, value));
    }
    if (action === 'settings' && (screen === 'main' || screen === 'pause'))
        return ({ ...flow, screen: action, from: screen });
    if (action === 'dragon' && (screen === 'main' || (screen === 'over' && resultShopLabel(save))))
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
        if (action === 'species' || action === 'evolve' || action === 'upgrade')
            return (changeDragon(flow, action, value));
    }
    return (flow);
}
