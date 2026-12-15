import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, stepGame } from '../src/game.js';
import { DEFAULTS } from '../src/params.js';
import { PRAISE_DELAY, practiceHints, stepTutorial, tutorialPaused } from '../src/tutorial.js';

const dt = DEFAULTS.rules.step;
const height = DEFAULTS.rules.minViewHeight;
const initial = createGame('next', DEFAULTS, height, 'tutorial');
const proceed = { continue: true, lineReady: true };
const steps = ['run', 'jump', 'speed', 'wall', 'boost', 'magnet', 'wings', 'fire', 'dash', 'ember'];
const uses = {
    boost: [{ type: 'boost' }],
    magnet: [{ type: 'magnet' }],
    wings: [{ type: 'wings' }],
    fire: [{ type: 'enemy_burned' }],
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

    wait = Math.round(PRAISE_DELAY / dt);
    for (step of Object.keys(uses))
    {
        game = { ...initial, tick: 100, floor: 12, inventory: { slots: ['wings', 'fire'], selected: 1 } };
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

test('the game keeps running while the burned enemy and the empty claw are on screen', () =>
{
    let game;
    let burned;

    game = stepGame(initial, { start: true }, dt);
    game.tutorial = { ...game.tutorial, lesson: practiceAt('fire', game) };
    game.inventory = { slots: ['wings', 'fire'], selected: 0 };
    game = stepGame(game, { use: true }, dt);
    game = stepGame(game, { slot: 1, use: true }, dt);
    assert.equal(game.events[0].type, 'enemy_burned');
    burned = game.tick;
    while (game.tutorial.lesson.beat === 'practice' && game.tick < burned + 1000)
        game = stepGame(game, {}, dt);
    assert.equal(game.tutorial.lesson.beat, 'success');
    assert.equal(game.tick - burned, Math.round(PRAISE_DELAY / dt));
});
