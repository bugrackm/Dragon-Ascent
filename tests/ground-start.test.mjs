import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, resizeGame, stepGame } from '../src/game.js';
import { DEFAULTS as p, parseParams } from '../src/params.js';
import { jumpHeight, jumpSpeed, stepPlayer } from '../src/physics.js';
import { advance } from '../src/sim.js';
import { boot, menuClick } from './game-entry-fixture.mjs';

const dt = p.rules.step;
const right = { right: true };

function start(params = p)
{
    return (stepGame(createGame('ground', params), { start: true }, dt));
}

test('floor zero holds the dragon and the camera until the first jump, even across a resize', () =>
{
    let game;
    let camera_y;
    let ground;
    let i;

    game = start();
    ground = game.tower.platforms[0];
    assert.equal(ground.index, 0);
    assert.equal(ground.x, 0);
    assert.equal(ground.width, p.rules.width);
    assert.equal(game.player.y, ground.y);
    assert.equal(game.player.vy, 0);
    assert.equal(game.grounded, true);
    assert.deepEqual(game.events, []);
    camera_y = game.cameraY;
    for (i = 0; i < 2 * p.rules.scrollStartTime / dt; i++)
    {
        game = stepGame(game, {}, dt);
        assert.equal(game.state, 'running');
        assert.equal(game.takeoff, null);
        assert.equal(game.floor, 0);
        assert.equal(game.player.y, ground.y);
        assert.equal(game.player.vy, 0);
        assert.equal(game.cameraY, camera_y);
        assert.equal(game.scroll.speed, 0);
        assert.equal(game.scroll.hurryUntil, 0);
        assert.equal(game.danger, 0);
        assert.equal(game.warning, 0);
        assert.deepEqual(game.events, []);
    }
    game = resizeGame(game, 1200);
    assert.equal(game.cameraY, -p.rules.groundScreenFraction * 1200);
    assert.equal(game.danger, 0);
    assert.equal(game.grounded, true);
});

test('ground steering, turns and wall kicks match the airborne horizontal physics', () =>
{
    let game;
    let projected;
    let input;
    let bounced;
    let i;

    game = start();
    bounced = false;
    for (i = 0; i < 160; i++)
    {
        input = right;
        if (i >= 100)
            input = { left: true };
        projected = stepPlayer(game.player, input, [], p, dt);
        game = stepGame(game, input, dt);
        assert.equal(game.player.x, projected.player.x);
        assert.equal(game.player.vx, projected.player.vx);
        assert.equal(game.player.vy, 0);
        assert.equal(game.player.y, 0);
        if (projected.events.wallBounce)
        {
            bounced = true;
            assert.equal(game.events[0].type, 'wall_kick');
        }
    }
    assert.ok(bounced);
    assert.ok(game.player.vx < 0);
    assert.equal(game.takeoff, null);
});

test('a fast first leap uses the launch tick speed and emits both jump cues', () =>
{
    let game;
    let speed;
    let height;
    let fraction;
    let i;

    game = start();
    for (i = 0; i < 40; i++)
        game = stepGame(game, right, dt);
    assert.equal(game.player.vx, 40 * p.accel * dt);
    game = stepGame(game, { right: true, use: true }, dt);
    speed = jumpSpeed(game.player.vx, p);
    fraction = game.player.vx / p.maxSpeed;
    height = jumpHeight(speed, p);
    assert.ok(height >= p.rules.bigJumpHeight);
    assert.equal(game.grounded, false);
    assert.equal(game.player.vy, -speed);
    assert.deepEqual(game.takeoff, { floor: 0, tick: game.tick, speed });
    assert.deepEqual(game.events, [
        { type: 'jump', speed: fraction, floorsGained: height / p.floorGap },
        { type: 'jump_big', speed: fraction, floorsGained: height / p.floorGap },
    ]);
    assert.ok(stepGame(game, {}, dt).player.y < 0);
});

test('floor zero bounces automatically after takeoff and the scroll timer keeps its original start', () =>
{
    let game;
    let first;
    let delay;
    let i;

    game = start();
    delay = Math.ceil(p.rules.scrollStartTime / dt);
    for (i = 0; i < delay + 10; i++)
        game = stepGame(game, {}, dt);
    game = stepGame(game, { use: true }, dt);
    first = game.takeoff;
    assert.equal(first.speed, p.jumpBase);
    assert.equal(game.scroll.speed, 0);
    game.tower = { ...game.tower, platforms: [game.tower.platforms[0]] };
    for (i = 1; i < delay; i++)
    {
        game = stepGame(game, {}, dt);
        assert.equal(game.grounded, false);
        assert.equal(game.scroll.speed, 0);
        assert.equal(game.scroll.hurryUntil, 0);
    }
    assert.ok(game.takeoff.tick > first.tick);
    assert.equal(game.takeoff.floor, 0);
    assert.equal(game.takeoff.speed, p.jumpBase);
    game = stepGame(game, {}, dt);
    assert.equal(game.tick - first.tick, delay);
    assert.ok(game.scroll.speed > 0);
    assert.ok(game.scroll.hurryUntil > game.tick);
    assert.deepEqual(game.events, [{ type: 'speed_up', stage: 1 }]);
});

for (const kind of ['wings', 'fire', 'dash'])
{
    test('the jump press preserves ' + kind + ' until the next use, even across multiple steps', () =>
    {
        let game;
        let next;

        game = start(parseParams('?esya=' + kind));
        next = advance(game, dt * 4, { use: true });
        assert.equal(next.game.grounded, false);
        assert.equal(next.events.length, 1);
        assert.equal(next.events[0].type, 'jump');
        assert.equal(next.game.inventory.slots[0], kind);
        game = stepGame(next.game, { use: true }, dt);
        assert.equal(game.inventory.slots[0], null);
    });
}

async function climb(t, seed, lang)
{
    let ui;

    ui = await boot(t, '?seed=' + seed + '&dil=' + lang + '&esya=wings', {
        getItem: () => '{"version":1,"progress":{"introSeen":true,"tutorialDone":true}}',
    });
    ui.view.frame(0);
    assert.equal(ui.root.querySelector('#jump-hint').hidden, true);
    menuClick(ui.root, 'climb');
    return (ui);
}

for (const code of ['KeyW', 'ArrowUp', 'Space'])
{
    test(code + ' launches once and clears the keyboard hint', async (t) =>
    {
        let ui;
        let hint;

        ui = await climb(t, code, 'en');
        hint = ui.root.querySelector('#jump-hint');
        assert.equal(hint.hidden, false);
        assert.equal(hint.textContent, 'Run, then W or ↑ to jump');
        ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code }));
        ui.view.frame(50);
        assert.equal(hint.hidden, true);
        assert.ok(ui.view.game.player.y < 0);
        assert.equal(ui.view.game.inventory.slots[0], 'wings');
        ui.events.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat: true }));
        ui.view.frame(100);
        assert.equal(ui.view.game.inventory.slots[0], 'wings');
    });
}

test('holding to run switches the hint to touch and flicking up launches without spending wings', async (t) =>
{
    let ui;
    let stage;
    let hint;

    function touch(type, y, time)
    {
        let event;

        event = Object.assign(new Event(type), {
            pointerType: 'touch', pointerId: 1, button: 0, clientX: 250, clientY: y,
        });
        Object.defineProperty(event, 'timeStamp', { value: time });
        stage.dispatchEvent(event);
    }

    ui = await climb(t, 'flick', 'tr');
    stage = ui.root.querySelector('#stage');
    stage.getBoundingClientRect = () => ({ left: 0, width: 360 });
    stage.setPointerCapture = () => {};
    hint = ui.root.querySelector('#jump-hint');
    assert.equal(hint.textContent, 'Koş, sonra W ya da ↑ ile zıpla');
    touch('pointerdown', 450, 0);
    ui.view.frame(100);
    assert.equal(hint.hidden, false);
    assert.equal(hint.textContent, 'Koş, sonra yukarı kaydırıp zıpla');
    assert.ok(ui.view.game.player.vx > 0);
    assert.equal(ui.view.game.grounded, true);
    touch('pointermove', 390, 125);
    ui.view.frame(150);
    assert.equal(hint.hidden, true);
    assert.ok(ui.view.game.player.y < 0);
    touch('pointerup', 330, 160);
    ui.view.frame(200);
    assert.equal(ui.view.game.inventory.slots[0], 'wings');
});
