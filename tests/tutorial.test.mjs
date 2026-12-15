import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, stepGame } from '../src/game.js';
import { translate } from '../src/i18n.js';
import { DEFAULTS, parseParams } from '../src/params.js';
import { loadSave } from '../src/save.js';
import { advance } from '../src/sim.js';
import { stepTutorial } from '../src/tutorial.js';
import { platformX } from '../src/world/platforms.js';
import { ensureFloors } from '../src/world/tower.js';
import { createZeryn, stepZeryn, variantChooser } from '../src/zeryn.js';

const dt = DEFAULTS.rules.step;
const height = DEFAULTS.rules.minViewHeight;
const initial = createGame('next', DEFAULTS, height, 'tutorial');

function say(name, ...hints)
{
    return ({ type: 'say', key: 'tut.' + name, hints });
}

function pickup(kind, floors_ahead = 3)
{
    return ({ type: 'spawnPickup', kind, floorsAhead: floors_ahead });
}

function lessonAt(name)
{
    let lesson;
    let game;
    let event;
    let events;

    game = initial;
    events = ['jump_big', 'wall_kick', 'boost', 'magnet', 'pickup', 'wings', 'enemy_burned', 'dash'];
    lesson = stepTutorial(null, { ...game, floor: 3 }, []).lesson;
    for (event of events)
    {
        if (lesson.step === name)
            return (lesson);
        if (event === 'pickup')
            game = { ...game, inventory: { slots: ['wings', 'fire'], selected: 0 } };
        lesson = stepTutorial(lesson, game, [{ type: event }]).lesson;
    }
    assert.equal(lesson.step, name);
    return (lesson);
}

test('the complete event stream issues the ordered teaching, spawn, wake and finish actions', () =>
{
    let game;
    let result;
    let save;
    let reaction;

    game = initial;
    function check(step, events, ...actions)
    {
        result = stepTutorial(result?.lesson, game, events);
        assert.equal(result.lesson.step, step);
        assert.deepEqual(result.actions, actions);
    }

    check('run', [], say('run', 'hint.move'));
    game = { ...game, player: { vx: -0.59 * DEFAULTS.maxSpeed } };
    check('run', []);
    game = { ...game, player: { vx: -0.6 * DEFAULTS.maxSpeed } };
    check('speed', [], say('speed', 'hint.jump'));
    check('speed', [{ type: 'jump' }]);
    check('wall', [{ type: 'jump_big' }], say('wings_open'), say('wall'));
    check('boost', [{ type: 'wall_kick' }], pickup('boost'), say('boost'));
    check('boost', [{ type: 'magnet' }]);
    check('magnet', [{ type: 'boost' }], pickup('magnet'), say('magnet'));
    check('claws', [{ type: 'magnet' }], pickup('wings'), pickup('fire', 5), say('claws'));
    game = { ...game, inventory: { slots: ['fire', null], selected: 0 } };
    check('claws', [{ type: 'pickup', kind: 'fire' }]);
    game = { ...game, inventory: { slots: ['fire', 'wings'], selected: 0 } };
    check('use_wings', [], say('use_wings', 'hint.select', 'hint.use'));
    check('use_wings', [{ type: 'jump_big' }]);
    check('fire', [{ type: 'wings' }], { type: 'spawnEnemy', kind: 'flyer', floorsAhead: 4 },
        say('fire', 'hint.select', 'hint.use'));
    check('dash', [{ type: 'enemy_burned' }], pickup('dash'), say('dash', 'hint.dash'));
    check('dash', [{ type: 'pickup', kind: 'dash' }]);
    check('ember', [{ type: 'dash' }], say('ember'), { type: 'wakeEmber' });
    game = { ...game, floor: 9, tick: 8 / dt - 1 };
    check('ember', []);
    game = { ...game, tick: 8 / dt };
    check('finish', [], say('done'), { type: 'finish' });
    save = loadSave(null);
    reaction = stepZeryn(createZeryn(), createGame('next', DEFAULTS), result.actions, save, 'en', variantChooser('next'));
    assert.equal(reaction.save.progress.tutorialDone, true);
    assert.equal(save.progress.tutorialDone, false);
    assert.equal(reaction.lines[0].key, 'tut.done');
    check('finish', []);
});

test('floor alternatives count from entry or fire_start and full claws advance immediately', () =>
{
    let game;
    let result;
    let lesson;

    game = { ...initial, floor: 3 };
    result = stepTutorial(null, game, []);
    assert.equal(result.lesson.step, 'speed');
    lesson = stepTutorial(result.lesson, game, [{ type: 'jump_big' }]).lesson;
    assert.equal(stepTutorial(lesson, { ...game, floor: 10 }, []).lesson.step, 'wall');
    assert.equal(stepTutorial(lesson, { ...game, floor: 11 }, []).lesson.step, 'boost');
    game.inventory = { slots: ['wings', 'fire'], selected: 0 };
    result = stepTutorial(lessonAt('magnet'), game, [{ type: 'magnet' }]);
    assert.equal(result.lesson.step, 'use_wings');
    assert.deepEqual(result.actions, [say('claws'), say('use_wings', 'hint.use')]);
    lesson = lessonAt('fire');
    game.floor = 16;
    assert.equal(stepTutorial(lesson, game, []).lesson.step, 'fire');
    lesson = stepTutorial(lesson, game, [{ type: 'fire_start' }]).lesson;
    assert.equal(stepTutorial(lesson, { ...game, floor: 21 }, []).lesson.step, 'fire');
    assert.equal(stepTutorial(lesson, { ...game, floor: 22 }, []).lesson.step, 'dash');
    assert.equal(stepTutorial(lessonAt('ember'), { ...game, floor: 10 }, []).lesson.step, 'finish');
});

test('a hint repeats once at 14 seconds of inactivity and progress restarts the timer', () =>
{
    let result;
    let lesson;

    lesson = stepTutorial(null, initial, []).lesson;
    assert.deepEqual(stepTutorial(lesson, { ...initial, tick: 14 / dt - 1 }, []).actions, []);
    result = stepTutorial(lesson, { ...initial, tick: 14 / dt }, []);
    assert.deepEqual(result.actions, [{ type: 'say', key: 'hint.move', hints: ['hint.move'], context: 'tut.run' }]);
    assert.deepEqual(stepTutorial(result.lesson, { ...initial, tick: 80 / dt }, []).actions, []);
    lesson = stepTutorial(lessonAt('claws'), { ...initial, tick: 10 / dt }, [{ type: 'pickup' }]).lesson;
    assert.deepEqual(stepTutorial(lesson, { ...initial, tick: 14 / dt }, []).actions, []);
    assert.deepEqual(stepTutorial(lesson, { ...initial, tick: 24 / dt }, []).actions, [say('claws')]);
});

for (const [step, next, hint, action] of [
    ['use_wings', 'fire', 'hint.use', 'wings'],
    ['fire', 'dash', 'hint.use', 'enemy_burned'],
    ['dash', 'ember', 'hint.dash', 'dash'],
])
{
    test(step + ' repeats once and moves on after 40 seconds without the action', () =>
    {
        let lesson;
        let game;
        let result;

        lesson = { ...lessonAt(step), start: 90, lastProgress: 90 };
        game = { ...initial, tick: lesson.start + 14 / dt };
        result = stepTutorial(lesson, game, []);
        assert.equal(result.actions.length, 1);
        assert.equal(result.actions[0].key, hint);
        lesson = result.lesson;
        game.tick = lesson.start + 40 / dt - 1;
        result = stepTutorial(lesson, game, [{ type: 'pickup', kind: 'wings' }]);
        assert.equal(result.lesson.step, step);
        assert.deepEqual(result.actions, []);
        game.tick++;
        assert.ok(!stepTutorial(result.lesson, game, [{ type: action }]).actions.some(({ key }) => key === 'tut.later'));
        result = stepTutorial(result.lesson, game, []);
        assert.equal(result.lesson.step, next);
        assert.deepEqual(result.actions[0], say('later'));
        assert.equal(translate('tr', 'tut.later'), 'Pekâlâ, sonra denersin. Devam.');
        assert.equal(translate('en', 'tut.later'), "Fine, you'll try it later. Moving on.");
    });
}

test('the fixed tower disables random pickups and enemies even with frequent spawn tuning', () =>
{
    let game;
    let tower;
    let platform;
    let i;

    assert.equal(parseParams('?egitim=1').tutorial, true);
    assert.equal(parseParams('?egitim=0').tutorial, false);
    game = createGame('other', parseParams('?pickup=1&esya=fire&seed=other'), height, 'tutorial');
    assert.equal(game.seed, 'zeryn-tutorial');
    assert.deepEqual(game.inventory.slots, [null, null]);
    tower = ensureFloors(game.tower, 500);
    assert.deepEqual(tower.enemies, []);
    for (platform of tower.platforms)
        assert.equal(platform.pickup, undefined);
    game = stepGame(game, { start: true }, dt);
    for (i = 0; i < 20 / dt; i++)
    {
        game = stepGame(game, {}, dt);
        assert.equal(game.scroll.speed, 0);
        assert.equal(game.warning, 0);
        assert.equal(game.state, 'running');
    }
});

function fall(game)
{
    let player;

    player = { ...game.player, y: game.cameraY + game.viewHeight + 50, vy: 520 };
    return (stepGame({ ...game, player }, {}, dt));
}

test('a fall returns to the last landing, while an awake Ember kills and allows retry', () =>
{
    let game;
    let landing;
    let dead;
    let i;

    game = stepGame(initial, { start: true }, dt);
    game = stepGame(game, { use: true }, dt);
    for (i = 0; i < 1 / dt; i++)
        game = stepGame(game, {}, dt);
    landing = game.tutorial.landing;
    assert.ok(landing.index > 0);
    game = fall(game);
    assert.equal(game.state, 'running');
    assert.equal(game.player.y, landing.y);
    assert.equal(game.player.vx, 0);
    assert.equal(game.player.vy, 0);
    assert.deepEqual(game.events, [{ type: 'tutorial_respawn' }]);
    game = stepGame(game, {}, dt);
    assert.ok(game.player.vy < 0);
    game.tutorial = { ...game.tutorial, awake: true, lesson: lessonAt('ember') };
    dead = fall(game);
    assert.equal(dead.state, 'dead');
    assert.equal(dead.events.at(-1).type, 'death');
    game = stepGame({ ...dead, deadTicks: 120 }, { start: true }, dt);
    assert.equal(game.state, 'running');
    assert.equal(game.tutorial.lesson.step, 'ember');
    assert.equal(game.tutorial.lesson.start, game.tick);
});

test('skip produces one completion in a multi-step frame and leaves a fresh normal ready game', () =>
{
    let game;
    let frame;

    game = stepGame(initial, { start: true }, dt);
    frame = advance(game, 4 * dt, { skip: true });
    assert.deepEqual(frame.events, [say('done'), { type: 'finish' }]);
    assert.deepEqual(frame.game, createGame('next', DEFAULTS));
    assert.equal(stepGame(frame.game, { start: true }, dt).state, 'running');
});

function steer(game)
{
    let platform;
    let pickup;
    let target;
    let vx;
    let distance;

    for (platform of game.tower.platforms)
    {
        if (!pickup && platform.pickup)
            pickup = platform;
        if (platform.backbone && platform.index === game.takeoff.floor + 1)
            target = platform;
    }
    if (pickup && (pickup.index <= game.takeoff.floor + 1 || pickup.y >= game.player.y))
        target = pickup;
    if (!target)
        return ({});
    vx = game.player.vx;
    distance = platformX(target, game.tick * dt) + target.width / 2 - game.player.x;
    distance -= vx * Math.abs(vx) / (2 * DEFAULTS.decel);
    return ({ left: distance < -8, right: distance > 8 });
}

function controls(game)
{
    let step;
    let kind;
    let slot;

    step = game.tutorial.lesson.step;
    if (game.grounded)
        return ({ right: true, use: step === 'speed' });
    kind = step;
    if (step === 'use_wings')
        kind = 'wings';
    slot = game.inventory.slots.indexOf(kind);
    if (slot >= 0)
    {
        if (kind === 'dash')
            return ({ slot, swipe: 1 });
        if (kind === 'wings' || game.tower.enemies[0]?.y >= game.cameraY)
            return ({ slot, use: true });
    }
    if (['run', 'speed', 'wall', 'ember'].includes(step))
        return ({ right: true });
    return (steer(game));
}

test('steering, slot selection, use and swipe finish a real tutorial within a minute', () =>
{
    let game;
    let event;
    let lessons;
    let platform;
    let seen;
    let i;

    game = stepGame(initial, { start: true }, dt);
    assert.equal(game.grounded, true);
    lessons = [];
    seen = new Set();
    for (i = 0; i < 60 / dt && game.tutorial; i++)
    {
        assert.equal(game.state, 'running');
        assert.equal(game.scroll.speed, game.tutorial.awake ? DEFAULTS.scroll0 : 0);
        for (event of game.events)
        {
            if (event.type === 'say' && !lessons.includes(event.key))
                lessons.push(event.key);
        }
        for (platform of game.tower.platforms)
        {
            if (!platform.pickup || seen.has(platform.pickup.kind))
                continue;
            assert.ok(platform.backbone);
            assert.ok(platform.y < game.player.y);
            assert.equal(platform.pickup.y, platform.y - DEFAULTS.rules.pickupHeight);
            seen.add(platform.pickup.kind);
        }
        game = stepGame(game, controls(game), dt);
    }
    assert.deepEqual(lessons, ['tut.run', 'tut.speed', 'tut.wings_open', 'tut.wall', 'tut.boost',
        'tut.magnet', 'tut.claws', 'tut.use_wings', 'tut.fire', 'tut.dash', 'tut.ember']);
    assert.deepEqual([...seen], ['boost', 'magnet', 'wings', 'fire', 'dash']);
    assert.equal(game.mode, 'normal');
    assert.equal(game.state, 'ready');
    assert.equal(game.seed, 'next');
    assert.deepEqual(game.events.slice(-2), [say('done'), { type: 'finish' }]);
});

test('spending a claw relic early replaces it on a reachable platform without duplicating the other relic', () =>
{
    let game;
    let items;
    let platform;

    game = stepGame(initial, { start: true }, dt);
    game = stepGame(game, { use: true }, dt);
    game.tutorial = { ...game.tutorial, lesson: lessonAt('claws') };
    game.inventory = { slots: ['wings', null], selected: 0 };
    game = stepGame(game, { use: true }, dt);
    assert.equal(game.events[0].type, 'wings');
    assert.equal(game.tutorial.lesson.step, 'claws');
    game = stepGame(game, {}, dt);
    items = [];
    for (platform of game.tower.platforms)
    {
        if (platform.pickup)
        {
            assert.ok(platform.backbone && platform.y < game.player.y);
            items.push(platform.pickup.kind);
        }
    }
    assert.deepEqual(items, ['wings', 'fire']);
});
