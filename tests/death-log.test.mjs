import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame } from '../src/game.js';
import { parseParams } from '../src/params.js';
import { advance } from '../src/sim.js';
import { createDeathLog } from '../src/ui/death-log.js';

class Element extends EventTarget
{
    children = [];

    append(child)
    {
        this.children.push(child);
        child.parent = this;
    }

    remove()
    {
        this.parent.children.splice(this.parent.children.indexOf(this), 1);
    }

    click()
    {
        this.dispatchEvent(new Event('click'));
    }
}

test('the verdict controls export the final eight seconds of a run and isolate retry input', async () =>
{
    let panel;
    let body;
    let root;
    let log;
    let controls;
    let game;
    let next;
    let pointer;
    let key;
    let button;
    let urls;
    let file;
    let frame;
    let p;
    let dt;
    let span;

    p = parseParams('?debug=1&kayma0=81');
    dt = p.rules.step;
    panel = new Element();
    body = new Element();
    urls = [];
    root = {
        body,
        querySelector()
        {
            return (panel);
        },
        createElement(tag)
        {
            let element;

            element = new Element();
            if (tag === 'a')
            {
                element.addEventListener('click', () =>
                {
                    urls.push([element.href, element.download]);
                });
            }
            return (element);
        },
    };
    log = createDeathLog(root, 'tr', dt);
    [controls] = panel.children;
    assert.equal(controls.hidden, true);
    assert.equal(controls.children[0].textContent, 'Benim hatam');
    assert.equal(controls.children[1].textContent, 'Oyunun hatası');

    game = createGame('death-cause', p, 1080);
    next = advance(game, 4 * dt, { start: true }, p, log.record);
    next = advance(next.game, 4 * dt, { use: true }, p, log.record);
    while (next.game.state === 'running' && next.game.tick < 2400)
        next = advance(next.game, 4 * dt, {}, p, log.record);
    game = next.game;
    assert.equal(game.state, 'dead');
    log.show(true);
    assert.equal(controls.hidden, true);
    log.show(false);
    assert.equal(controls.hidden, false);

    pointer = new Event('pointerdown', { bubbles: true });
    controls.dispatchEvent(pointer);
    assert.equal(pointer.cancelBubble, true);
    key = Object.assign(new Event('keydown', { bubbles: true }), { code: 'Enter' });
    controls.dispatchEvent(key);
    assert.equal(key.cancelBubble, true);
    for (button of controls.children)
        button.click();
    assert.equal(body.children.length, 0);
    assert.equal(urls.length, 2);
    assert.equal(urls[0][1], 'dragon-ascent-death-death-cause-3.json');
    assert.equal(urls[1][1], urls[0][1]);
    file = await (await fetch(urls[0][0])).json();
    assert.equal(file.verdict, 'my_fault');
    assert.deepEqual(await (await fetch(urls[1][0])).json(), { ...file, verdict: 'game_fault' });
    assert.equal(file.seed, game.seed);
    assert.equal(file.floor, game.floor);
    assert.equal(file.cause, 'ember');
    assert.equal(file.params.scroll0, 81);
    assert.equal(file.params.step, dt);
    span = (game.tick - file.frames[0].tick) * dt;
    assert.ok(span <= 8 && span > 8 - 6 * dt);
    assert.equal(file.frames.length, 161);
    for (frame of file.frames.slice(0, -1))
        assert.equal(frame.tick % 6, 0);
    assert.equal(file.frames.at(-1).tick, game.tick);
    assert.notEqual(game.tick % 6, 0);
    assert.ok(file.frames.at(-1).events.includes('death'));

    game = { ...game, deadTicks: Math.ceil(p.rules.retryDelay / dt) };
    next = advance(game, 4 * dt, { start: true }, p, log.record);
    assert.equal(next.game.state, 'running');
    log.show(false);
    assert.equal(controls.hidden, true);
});
