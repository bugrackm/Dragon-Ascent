import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, stepGame } from '../src/game.js';
import { DEFAULTS } from '../src/params.js';
import { PRAISE_DELAY, practiceHints, stepTutorial, tutorialPaused } from '../src/tutorial.js';

const dt = DEFAULTS.rules.step;
const height = DEFAULTS.rules.minViewHeight;
const initial = createGame('next', DEFAULTS, height, 'tutorial');
const proceed = { continue: true, lineReady: true };
const steps = ['run', 'jump', 'leap', 'boost', 'magnet', 'wings', 'fire', 'dash'];
const uses = {
    boost: [{ type: 'boost' }],
    magnet: [{ type: 'magnet' }],
    wings: [{ type: 'wings' }],
    fire: [{ type: 'enemy_burned' }, { type: 'enemy_burned' }],
    dash: [{ type: 'dash' }],
};

function practiceAt(step, game)
{
    let lesson;

    lesson = { index: steps.indexOf(step), step, beat: 'explain' };
    return (stepTutorial(lesson, game, [], proceed).lesson);
}

test('Zeryn waits one to two seconds after a power-up works', () =>
{
    assert.ok(PRAISE_DELAY >= 1 && PRAISE_DELAY <= 2);
});

test('after a power-up works, play goes on without hints until Zeryn pauses to praise it', () =>
{
    let step;
    let game;
    let lesson;
    let result;
    let wait;

    for (step of Object.keys(uses))
    {
        wait = Math.round(PRAISE_DELAY / dt);
        if (step === 'fire')
            wait = Math.round(2 / dt);
        game = { ...initial, tick: 100 };
        lesson = practiceAt(step, game);
        if (step === 'wings')
            lesson = stepTutorial(lesson, game, [{ type: 'pickup', kind: 'wings' }]).lesson;
        result = stepTutorial(lesson, game, uses[step]);
        assert.equal(result.lesson.beat, 'practice', step);
        assert.equal(tutorialPaused(result.lesson), false);
        assert.deepEqual(practiceHints(result.lesson, false), []);
        assert.deepEqual(result.actions, []);
        result = stepTutorial(result.lesson, { ...game, tick: 100 + wait - 1 }, uses[step]);
        assert.equal(result.lesson.beat, 'practice', step);
        assert.deepEqual(result.actions, []);
        result = stepTutorial(result.lesson, { ...game, tick: 100 + wait }, []);
        assert.equal(result.lesson.beat, 'success', step);
        assert.ok(tutorialPaused(result.lesson));
        assert.deepEqual(result.actions, [{ type: 'say', key: 'tut2.' + step + '_ok' }]);
    }
});

function startFire(tick)
{
    let game;
    let lesson;

    game = stepGame(initial, { start: true }, dt);
    lesson = { index: steps.indexOf('fire'), step: 'fire', beat: 'explain' };
    game.tutorial = { ...game.tutorial, lesson };
    return (stepGame({ ...game, tick }, proceed, dt));
}

test('fire starts with two fixed flyers in sight above the Orb before collecting it', () =>
{
    let game;
    let enemy;

    game = startFire(1200);
    assert.equal(game.grounded, true);
    assert.deepEqual(game.inventory, initial.inventory);
    assert.equal(game.tower.enemies.length, 2);
    assert.deepEqual(game.tower.enemies, startFire(0).tower.enemies);
    for (enemy of game.tower.enemies)
    {
        assert.equal(enemy.kind, 'flyer');
        assert.ok(enemy.y < game.tower.platforms[3].pickup.y);
        assert.ok(enemy.y > game.cameraY);
    }
});

test('climbing past a flyer brings the targets back without counting a burn', () =>
{
    let game;
    let enemy;

    game = startFire(300);
    game.inventory = { slots: ['fire', null], selected: 0 };
    game = stepGame(game, { use: true }, dt);
    game.player = { ...game.player, y: -1500 };
    game = stepGame(game, {}, dt);
    assert.equal(game.tutorial.lesson.praiseTick, null);
    assert.equal(game.tower.enemies.length, 2);
    for (enemy of game.tower.enemies)
    {
        assert.ok(enemy.y < game.player.y);
        assert.ok(enemy.y > game.cameraY);
    }
    game = stepGame(game, { use: true }, dt);
    assert.equal(game.tutorial.lesson.praiseTick, game.tick + Math.round(2 / dt));
});

test('using the second claw burns both flyers and play continues for exactly two seconds', () =>
{
    let game;
    let burned;

    game = startFire(300);
    game.inventory = { slots: ['wings', 'fire'], selected: 0 };
    game = stepGame(game, { use: true }, dt);
    game = stepGame(game, { slot: 1, use: true }, dt);
    assert.equal(game.events[0].type, 'enemy_burned');
    assert.equal(game.events[1].type, 'enemy_burned');
    assert.deepEqual(game.inventory.slots, ['wings', null]);
    burned = game.tick;
    while (game.tutorial.lesson.beat === 'practice' && game.tick < burned + 1000)
    {
        assert.deepEqual(game.tower.enemies, []);
        assert.deepEqual(practiceHints(game.tutorial.lesson, false), []);
        game = stepGame(game, {}, dt);
    }
    assert.equal(game.tutorial.lesson.beat, 'success');
    assert.equal(game.tick - burned, Math.round(2 / dt));
    assert.equal(game.events.at(-1).key, 'tut2.fire_ok');
});
