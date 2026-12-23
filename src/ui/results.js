import { resultShopLabel } from '../evolution.js';
import { translate } from '../i18n.js';
import { hashString } from '../rng.js';
import { deathCause } from '../status.js';
import { stamp } from './celebrate.js';
import { counter, countUp } from './count-up.js';
import { showFightResult } from './wardens.js';

function showRun(root, flow, motion, rows)
{
    let game;
    let lang;
    let save;
    let button;
    let label;
    let longest_chain;
    let text;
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
        text = translate(lang, 'over.longest_chain', { n: best }) + ' · ' + suffix;
        if (longest_chain.textContent !== text)
            longest_chain.textContent = text;
    }
    root.querySelector('#record').hidden = !flow.newBest;
    root.querySelector('#cause').textContent = deathCause(game, lang);
    root.querySelector('#reward').hidden = !!game.tutorial;
    rows.push(counter(root.querySelector('#result'), lang, 'over.floor', game.floor, motion.count));
    if (!game.tutorial)
    {
        rows.push(counter(root.querySelector('#earned'), lang, 'over.earned', game.coins, motion.earned));
        rows.push(counter(root.querySelector('#total'), lang, 'over.total', save.wallet.scales, motion.total,
            Math.max(0, save.wallet.scales - game.coins)));
    }
    button = root.querySelector('#over [data-action="dragon"]');
    label = resultShopLabel(save);
    button.hidden = !label;
    if (label)
        button.textContent = translate(lang, label);
    if (!longest_chain.hidden && best > game.savedBestChain)
        return (longest_chain);
    return (null);
}

function namePanel(root, flow, rows)
{
    let summary;
    let label;
    let row;
    let chain;
    let panel;

    summary = [];
    if (flow.screen === 'boss-result')
        summary.push(root.querySelector('#verdict').textContent);
    for (row of rows)
        summary.push(row.final);
    chain = root.querySelector('#longest-chain');
    if (flow.screen === 'over' && !chain.hidden)
        summary.push(chain.textContent);
    panel = root.querySelector('#' + flow.screen);
    label = summary.join('. ');
    if (panel.getAttribute?.('aria-label') !== label)
        panel.setAttribute('aria-label', label);
}

export function createResults(root, motion, audio)
{
    let rows;
    let elapsed;
    let done;
    let record;
    let chain;
    let effects;

    effects = [];

    function waiting(game)
    {
        return (!motion.reduced && game.deadTicks * game.params.rules.step * 1000 < motion.fall);
    }

    function stopEffects()
    {
        let stop;

        for (stop of effects)
            stop();
        effects.length = 0;
    }

    function cancel()
    {
        stopEffects();
        rows = null;
    }

    function advance(flow, dt)
    {
        let seed;

        if (!rows || done)
            return;
        elapsed += dt * 1000;
        if (motion.reduced)
            elapsed = Infinity;
        done = countUp(rows, elapsed);
        if (!done || (record.hidden && !chain))
            return;
        record.style.opacity = '';
        if (chain)
            chain.style.opacity = '';
        if (!motion.reduced)
        {
            seed = hashString(flow.game.seed);
            if (!record.hidden)
                effects.push(stamp(root, record, motion, seed));
            if (chain)
                effects.push(stamp(root, chain, motion, seed, true));
        }
        // A Warden victory already rings this bell in the audio bridge.
        if (flow.screen === 'over')
            audio?.play('milestone', { floor: flow.game.floor });
    }

    function show(flow, returning)
    {
        let boss;

        boss = flow.screen === 'boss-result';
        if (!rows)
        {
            done = returning || (boss && !flow.newTime);
            elapsed = 0;
        }
        rows = [];
        chain = null;
        record = root.querySelector(boss ? '#time-record' : '#record');
        if (boss)
            showFightResult(root, flow, motion, rows);
        else
            chain = showRun(root, flow, motion, rows);
        namePanel(root, flow, rows);
        record.style.opacity = done ? '' : '0';
        if (!boss)
            root.querySelector('#longest-chain').style.opacity = chain && !done ? '0' : '';
        if (done)
            countUp(rows, Infinity);
        else
            advance(flow, 0);
    }

    motion.onReduce(stopEffects);
    return ({ waiting, show, advance, cancel });
}
