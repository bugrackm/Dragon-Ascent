import { translate } from '../i18n.js';

const SAMPLE_TICKS = 6;
const HISTORY_SECONDS = 8;

function sampleFrame(game)
{
    let events;
    let event;
    let x;
    let y;
    let vx;
    let vy;

    events = [];
    for (event of game.events)
        events.push(event.type);
    ({ x, y, vx, vy } = game.player);
    return ({ tick: game.tick, x, y, vx, vy, floor: game.floor, cameraY: game.cameraY,
        scrollSpeed: game.scroll.speed, danger: game.danger, events });
}

function paramsSummary(game)
{
    let rules;
    let params;

    ({ rules, ...params } = game.params);
    return ({ ...params, step: rules.step, viewHeight: game.viewHeight, mode: game.mode });
}

function downloadReport(root, report, verdict)
{
    let file;
    let url;
    let link;

    file = new Blob([JSON.stringify({ ...report, verdict }, null, 2)], { type: 'application/json' });
    url = URL.createObjectURL(file);
    link = root.createElement('a');
    link.href = url;
    link.download = `dragon-ascent-death-${report.seed}-${report.floor}.json`;
    root.body.append(link);
    link.click();
    link.remove();
    setTimeout(() =>
    {
        URL.revokeObjectURL(url);
    }, 1000);
}

export function createDeathLog(root, lang, dt)
{
    let ring;
    let next;
    let size;
    let report;
    let actions;
    let button;

    function append(game)
    {
        ring[next] = sampleFrame(game);
        next = (next + 1) % ring.length;
        size = Math.min(size + 1, ring.length);
    }

    function finish(game, death)
    {
        let frames;
        let index;
        let i;

        // Keep the terminal step even if it falls between regular samples.
        append(game);
        frames = [];
        index = (next - size + ring.length) % ring.length;
        for (i = 0; i < size; i++)
        {
            if ((game.tick - ring[index].tick) * dt <= HISTORY_SECONDS)
                frames.push(ring[index]);
            index = (index + 1) % ring.length;
        }
        report = { seed: game.seed, floor: death.floor, cause: death.cause, params: paramsSummary(game), frames };
    }

    function record(game)
    {
        let event;

        if (game.state === 'dead')
        {
            for (event of game.events)
            {
                if (event.type === 'death')
                    finish(game, event);
            }
            return;
        }
        if (game.tick === 0 || report)
        {
            next = 0;
            size = 0;
            report = null;
        }
        if (game.state === 'running' && game.tick % SAMPLE_TICKS === 0)
            append(game);
    }

    function show(paused)
    {
        let hidden;

        hidden = !report || paused;
        if (actions.hidden !== hidden)
            actions.hidden = hidden;
    }

    ring = new Array(Math.floor(HISTORY_SECONDS / (dt * SAMPLE_TICKS)) + 1);
    next = 0;
    size = 0;
    report = null;
    actions = root.createElement('div');
    actions.className = 'death-verdicts';
    actions.hidden = true;
    actions.addEventListener('pointerdown', (event) =>
    {
        event.stopPropagation();
    });
    actions.addEventListener('keydown', (event) =>
    {
        if (event.code === 'Enter' || event.code === 'Space')
            event.stopPropagation();
    });
    for (const verdict of ['my_fault', 'game_fault'])
    {
        button = root.createElement('button');
        button.type = 'button';
        button.setAttribute?.('data-i18n', 'debug.' + verdict);
        button.textContent = translate(lang, 'debug.' + verdict);
        button.addEventListener('click', () =>
        {
            if (report)
                downloadReport(root, report, verdict);
        });
        actions.append(button);
    }
    root.querySelector('#over').append(actions);
    return ({ record, show });
}
