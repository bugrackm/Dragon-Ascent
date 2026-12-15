const lessons = [
    { name: 'run' },
    { name: 'jump', hints: ['hint.jump'] },
    { name: 'speed', event: 'jump_big' },
    { name: 'wall' },
    { name: 'boost', pickup: 'boost', event: 'boost' },
    { name: 'magnet', pickup: 'magnet', event: 'magnet' },
    { name: 'wings', pickup: 'wings', hints: ['hint.use'] },
    { name: 'fire', pickup: 'fire', hints: ['hint.select', 'hint.use'], event: 'enemy_burned' },
    { name: 'dash', pickup: 'dash', hints: ['hint.dash'], event: 'dash' },
    { name: 'ember' },
];

// Seconds of play after a power-up works, so the player sees what it does before Zeryn pauses to praise it.
export const PRAISE_DELAY = 1.5;

export function tutorialPaused(lesson)
{
    return (lesson?.beat === 'explain' || lesson?.beat === 'success');
}

export function practiceHints(lesson, grounded)
{
    if (lesson?.beat !== 'practice' || lesson.praiseTick != null)
        return ([]);
    if (grounded && lesson.step !== 'run')
        return (['hint.jump']);
    return (lessons[lesson.index].hints ?? ['hint.move']);
}

function say(key)
{
    return ({ type: 'say', key });
}

function finish()
{
    return ({ lesson: { step: 'finish' }, actions: [say('tut.done'), { type: 'finish' }] });
}

function explain(index)
{
    let step;

    if (index === lessons.length)
        return (finish());
    step = lessons[index].name;
    return ({ lesson: { index, step, beat: 'explain' }, actions: [say('tut2.' + step)] });
}

function practice(lesson, game)
{
    let actions;
    let kind;

    actions = [];
    kind = lessons[lesson.index].pickup;
    if (kind && !game.inventory.slots.includes(kind))
        actions.push({ type: 'spawnPickup', kind, floorsAhead: 3 });
    if (lesson.step === 'ember')
        actions.push({ type: 'wakeEmber' });
    lesson = {
        ...lesson, beat: 'practice', start: game.tick, floor: game.floor,
        pickup: kind, kicks: 0, collected: false, praiseTick: null,
    };
    return ({ lesson, actions });
}

function reachedGoal(lesson, game, events)
{
    let event;

    if (lesson.step === 'run')
        return (game.grounded && Math.abs(game.player.vx) >= 0.6 * game.params.maxSpeed);
    if (lesson.step === 'jump')
        return (game.firstJumpTick === game.tick);
    if (lesson.step === 'ember')
        return (game.floor >= lesson.floor + 10);
    for (event of events)
    {
        if (lesson.step === 'wall' && event.type === 'wall_kick')
            lesson.kicks++;
        if (lesson.step === 'wings')
        {
            if (event.type === 'pickup' && event.kind === 'wings')
                lesson.collected = true;
            if (event.type === 'wings' && lesson.collected)
                return (true);
        }
        if (event.type && event.type === lessons[lesson.index].event)
            return (true);
    }
    return (lesson.step === 'wall' && lesson.kicks >= 2);
}

function praise(lesson, done)
{
    let actions;

    actions = [];
    if (!done)
        actions.push(say('tut.later'));
    actions.push(say('tut2.' + lesson.step + '_ok'));
    return ({ lesson: { ...lesson, beat: 'success' }, actions });
}

function checkPractice(lesson, game, events)
{
    let actions;

    actions = [];
    lesson = { ...lesson };
    if (lesson.praiseTick == null && reachedGoal(lesson, game, events))
    {
        if (!lessons[lesson.index].pickup)
            return (praise(lesson, true));
        lesson.praiseTick = game.tick + Math.round(PRAISE_DELAY / game.params.rules.step);
    }
    if (lesson.praiseTick != null)
    {
        if (game.tick >= lesson.praiseTick)
            return (praise(lesson, true));
        return ({ lesson, actions });
    }
    if ((game.tick - lesson.start) * game.params.rules.step >= 40)
        return (praise(lesson, false));
    if (lesson.step === 'fire' && game.inventory.slots.includes('fire') && !game.tower.enemies.length)
        actions.push({ type: 'spawnEnemy', kind: 'flyer', floorsAhead: 4 });
    return ({ lesson, actions });
}

export function stepTutorial(lesson, game, events, input = {})
{
    if (lesson?.step === 'finish')
        return ({ lesson, actions: [] });
    if (input.skip)
        return (finish());
    if (!lesson)
        return (explain(0));
    if (lesson.beat === 'practice')
        return (checkPractice(lesson, game, events));
    if (!input.continue || !input.lineReady)
        return ({ lesson, actions: [] });
    if (lesson.beat === 'explain')
        return (practice(lesson, game));
    return (explain(lesson.index + 1));
}
