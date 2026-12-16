import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, stepGame } from '../src/game.js';
import { DEFAULTS, parseParams } from '../src/params.js';
import { advance } from '../src/sim.js';
import { PRAISE_DELAY, practiceHints, stepTutorial, tutorialPaused } from '../src/tutorial.js';
import { ensureFloors } from '../src/world/tower.js';

const dt = DEFAULTS.rules.step;
const height = DEFAULTS.rules.minViewHeight;
const initial = createGame('next', DEFAULTS, height, 'tutorial');

const proceed = { continue: true, lineReady: true };
const steps = ['run', 'jump', 'speed', 'wall', 'boost', 'magnet', 'wings', 'fire', 'dash', 'ember'];

function say(key)
{
    return ({ type: 'say', key });
}

function advanceLesson(lesson, game = initial)
{
    return (stepTutorial(lesson, game, [], proceed).lesson);
}

function practiceAt(step)
{
    let index;

    index = steps.indexOf(step);
    return (advanceLesson({ index, step, beat: 'explain' }));
}

function goal(lesson, game)
{
    let result;
    let step;
    let type;

    step = lesson.step;
    if (step === 'run')
    {
        game = { ...game, player: { vx: -0.6 * DEFAULTS.maxSpeed } };
        assert.equal(stepTutorial(lesson, { ...game, grounded: false }, []).lesson.praiseTick, null);
        return (stepTutorial(lesson, game, []));
    }
    if (step === 'jump')
    {
        assert.equal(stepTutorial(lesson, game, [{ type: 'jump' }]).lesson.praiseTick, null);
        return (stepTutorial(lesson, { ...game, firstJumpTick: game.tick }, [{ type: 'jump' }]));
    }
    if (step === 'wall')
    {
        result = stepTutorial(lesson, game, [{ type: 'wall_kick' }]);
        assert.equal(result.lesson.praiseTick, null);
        assert.equal(lesson.kicks, 0);
        return (stepTutorial(result.lesson, game, [{ type: 'wall_kick' }]));
    }
    if (step === 'wings')
    {
        assert.equal(stepTutorial(lesson, game, [{ type: 'wings' }]).lesson.beat, 'practice');
        result = stepTutorial(lesson, game, [{ type: 'pickup', kind: 'wings' }]);
        assert.equal(result.lesson.beat, 'practice');
        return (stepTutorial(result.lesson, game, [{ type: 'wings' }]));
    }
    if (step === 'fire')
    {
        game = { ...game, inventory: { slots: ['wings', 'fire'], selected: 0 } };
        result = stepTutorial(lesson, game, [{ type: 'pickup', kind: 'fire' }]);
        assert.deepEqual(result.actions, [{ type: 'spawnEnemy', kind: 'flyer', floorsAhead: 4 }]);
        assert.equal(result.lesson.beat, 'practice');
        result = stepTutorial(result.lesson, game, [{ type: 'wings' }, { type: 'fire_start' }]);
        assert.equal(result.lesson.beat, 'practice');
        return (stepTutorial(result.lesson, game, [{ type: 'enemy_burned' }]));
    }
    if (step === 'ember')
        return (stepTutorial(lesson, { ...game, floor: lesson.floor + 10 }, []));
    type = step;
    if (step === 'speed')
        type = 'jump_big';
    return (stepTutorial(lesson, game, [{ type }]));
}

function checkPause(lesson, game)
{
    let input;

    assert.ok(tutorialPaused(lesson));
    assert.deepEqual(practiceHints(lesson, true), []);
    for (input of [{}, { continue: true }, { lineReady: true }])
        assert.deepEqual(stepTutorial(lesson, game, [{ type: 'jump_big' }], input), { lesson, actions: [] });
}

test('every lesson waits for each line, checks its own goal and spawns only in practice', () =>
{
    let result;
    let step;
    let game;
    let actions;
    let lesson;

    result = stepTutorial(null, initial, []);
    for (step of steps)
    {
        game = { ...initial, floor: 12, tick: 90, player: { vx: -0.59 * DEFAULTS.maxSpeed } };
        assert.equal(result.lesson.step, step);
        assert.equal(result.lesson.beat, 'explain');
        assert.deepEqual(result.actions, [say('tut2.' + step)]);
        checkPause(result.lesson, game);
        result = stepTutorial(result.lesson, game, [], proceed);
        lesson = result.lesson;
        assert.equal(lesson.beat, 'practice');
        assert.equal(tutorialPaused(lesson), false);
        actions = [];
        if (['boost', 'magnet', 'wings', 'fire', 'dash'].includes(step))
            actions.push({ type: 'spawnPickup', kind: step, floorsAhead: 3 });
        if (step === 'ember')
            actions.push({ type: 'wakeEmber' });
        assert.deepEqual(result.actions, actions);
        game = { ...game, tick: 90 + 10 / dt, floor: 21 };
        result = stepTutorial(lesson, game, [{ type: 'pickup', kind: 'dash' }], proceed);
        assert.deepEqual(result, { lesson, actions: [] });
        result = goal(lesson, game);
        assert.equal(result.lesson.step, step);
        assert.equal(result.lesson.praiseTick, game.tick + Math.round(PRAISE_DELAY / dt));
        assert.equal(tutorialPaused(result.lesson), false);
        assert.deepEqual(practiceHints(result.lesson, true), []);
        assert.deepEqual(practiceHints(result.lesson, false), []);
        assert.deepEqual(result.actions, []);
        result = stepTutorial(result.lesson, { ...game, tick: result.lesson.praiseTick - 1 }, []);
        assert.equal(result.lesson.beat, 'practice');
        assert.equal(tutorialPaused(result.lesson), false);
        assert.deepEqual(practiceHints(result.lesson, true), []);
        assert.deepEqual(result.actions, []);
        result = stepTutorial(result.lesson, { ...game, tick: result.lesson.praiseTick }, []);
        assert.equal(result.lesson.beat, 'success');
        assert.deepEqual(result.actions, [say('tut2.' + step + '_ok')]);
        checkPause(result.lesson, game);
        result = stepTutorial(result.lesson, game, [], proceed);
    }
    assert.equal(result.lesson.step, 'finish');
    assert.deepEqual(result.actions, [say('tut.done'), { type: 'finish' }]);
    assert.deepEqual(stepTutorial(result.lesson, game, [], proceed).actions, []);
});

test('all goals have 40 seconds of practice, then later and praise wait for Continue', () =>
{
    let lesson;
    let game;
    let result;
    let step;

    for (step of steps)
    {
        lesson = practiceAt(step);
        game = { ...initial, tick: 40 / dt - 1 };
        assert.equal(stepTutorial(lesson, game, []).lesson.beat, 'practice');
        game.tick++;
        result = stepTutorial(lesson, game, []);
        assert.equal(result.lesson.beat, 'success');
        assert.deepEqual(result.actions, [say('tut.later'), say('tut2.' + step + '_ok')]);
        checkPause(result.lesson, game);
        if (step === 'speed')
        {
            result = goal(lesson, game);
            assert.deepEqual(result.actions, []);
            assert.equal(result.lesson.praiseTick, game.tick + Math.round(PRAISE_DELAY / dt));
        }
    }
});

test('skip from every beat produces the same finish', () =>
{
    let beat;
    let result;

    for (beat of ['explain', 'practice', 'success'])
    {
        result = stepTutorial({ ...practiceAt('run'), beat }, initial, [], { skip: true });
        assert.equal(result.lesson.step, 'finish');
        assert.deepEqual(result.actions, [say('tut.done'), { type: 'finish' }]);
    }
});

test('practice controls follow the current mechanic, including a missed first jump', () =>
{
    let step;
    let hints;

    for ([step, hints] of [
        ['run', ['hint.move']], ['jump', ['hint.jump']], ['speed', ['hint.move']],
        ['wings', ['hint.use']], ['fire', ['hint.select', 'hint.use']], ['dash', ['hint.dash']],
    ])
        assert.deepEqual(practiceHints(practiceAt(step), step === 'run' || step === 'jump'), hints);
    assert.deepEqual(practiceHints(practiceAt('speed'), true), ['hint.jump']);
});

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
    game.tutorial = { ...game.tutorial, lesson: practiceAt('speed') };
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
    game.tutorial = { ...game.tutorial, awake: true, lesson: practiceAt('ember') };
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
    assert.deepEqual(frame.events, [say('tut.done'), { type: 'finish' }]);
    assert.deepEqual(frame.game, createGame('next', DEFAULTS));
    assert.equal(stepGame(frame.game, { start: true }, dt).state, 'running');
});

test('paused frames never simulate or repeat speech and a premature jump cannot bypass running', () =>
{
    let game;
    let frame;
    let input;
    let praise_tick;

    game = stepGame(initial, { start: true }, dt);
    input = { right: true, use: true, continue: true, lineReady: false };
    frame = advance(game, 10 * dt, input);
    assert.deepEqual(frame.events, []);
    assert.equal(frame.game.tick, 0);
    assert.equal(frame.game.player, game.player);
    game = advance(frame.game, 4 * dt, proceed).game;
    assert.equal(game.tick, 3);
    while (game.tutorial.lesson.praiseTick == null && game.tick < 100)
        game = stepGame(game, input, dt);
    praise_tick = game.tutorial.lesson.praiseTick;
    assert.equal(praise_tick, game.tick + Math.round(PRAISE_DELAY / dt));
    while (game.tick < praise_tick)
    {
        assert.equal(game.tutorial.lesson.beat, 'practice');
        assert.equal(game.grounded, true);
        assert.equal(game.firstJumpTick, null);
        game = stepGame(game, input, dt);
    }
    assert.equal(game.tutorial.lesson.beat, 'success');
    frame = advance(game, 10 * dt, input);
    assert.equal(frame.game.tick, game.tick);
    assert.equal(frame.game.player, game.player);
    assert.deepEqual(frame.events, []);
    frame = advance(frame.game, 10 * dt, proceed);
    assert.equal(frame.game.tutorial.lesson.beat, 'explain');
    assert.deepEqual(frame.events, [say('tut2.jump')]);
    game = stepGame(frame.game, proceed, dt);
    game = stepGame(game, { use: true }, dt);
    assert.equal(game.firstJumpTick, game.tick);
    assert.equal(game.tutorial.lesson.praiseTick, game.tick + Math.round(PRAISE_DELAY / dt));
});

test('the Fire Orb in the second claw needs selection, and only a burn succeeds', () =>
{
    let game;

    game = stepGame(initial, { start: true }, dt);
    game.tutorial = { ...game.tutorial, lesson: practiceAt('fire') };
    game.inventory = { slots: ['wings', 'fire'], selected: 0 };
    game = stepGame(game, { use: true }, dt);
    assert.equal(game.tower.enemies.length, 1);
    assert.equal(game.tower.enemies[0].floor, 4);
    game = stepGame(game, { slot: 1, use: true }, dt);
    assert.equal(game.events[0].type, 'enemy_burned');
    assert.equal(game.tutorial.lesson.beat, 'practice');
    assert.equal(game.tutorial.lesson.praiseTick, game.tick + Math.round(PRAISE_DELAY / dt));
    assert.deepEqual(game.inventory.slots, ['wings', null]);
});

test('timing out while still grounded clears the missed item and keeps jump available', () =>
{
    let game;
    let platform;
    let items;

    game = stepGame(initial, { start: true }, dt);
    game.tutorial = { ...game.tutorial, lesson: practiceAt('boost') };
    game = stepGame(game, {}, dt);
    assert.equal(game.tower.platforms[3].pickup.kind, 'boost');
    game = stepGame({ ...game, tick: 40 / dt - 1 }, {}, dt);
    assert.equal(game.tutorial.lesson.beat, 'success');
    game = stepGame(game, proceed, dt);
    game = stepGame(game, proceed, dt);
    items = [];
    for (platform of game.tower.platforms)
    {
        if (platform.pickup)
            items.push(platform.pickup.kind);
    }
    assert.deepEqual(items, ['magnet']);
    assert.deepEqual(practiceHints(game.tutorial.lesson, game.grounded), ['hint.jump']);
    game = stepGame(game, { use: true }, dt);
    assert.equal(game.grounded, false);
    assert.deepEqual(practiceHints(game.tutorial.lesson, game.grounded), ['hint.move']);
});
