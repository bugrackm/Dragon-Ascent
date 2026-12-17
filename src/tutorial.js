const lessons = [
    { name: 'run' },
    { name: 'jump', hints: ['hint.jump'] },
    { name: 'leap' },
    { name: 'boost', pickup: 'boost', event: 'boost' },
    { name: 'magnet', pickup: 'magnet', event: 'magnet' },
    { name: 'wings', pickup: 'wings', hints: ['hint.use'] },
    { name: 'fire', pickup: 'fire', hints: ['hint.select', 'hint.use'] },
    { name: 'dash', pickup: 'dash', hints: ['hint.dash'], event: 'dash' },
];

// Give the player time to see the result before Zeryn pauses play.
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
    if (kind)
        actions.push({ type: 'spawnPickup', kind, floorsAhead: 3 });
    lesson = {
        ...lesson, beat: 'practice', start: game.tick, pickup: kind, praiseTick: null,
    };
    if (lesson.step === 'leap')
    {
        lesson.bigJump = false;
        lesson.kicks = 0;
    }
    if (kind === 'fire')
        lesson.remaining = 2;
    return ({ lesson, actions });
}

function reachedGoal(lesson, game, events)
{
    let event;

    if (lesson.step === 'run')
        return (game.grounded && Math.abs(game.player.vx) >= 0.6 * game.params.maxSpeed);
    if (lesson.step === 'jump')
        return (game.firstJumpTick === game.tick);
    for (event of events)
    {
        if (lesson.step === 'leap')
        {
            if (event.type === 'jump_big')
                lesson.bigJump = true;
            if (event.type === 'wall_kick')
                lesson.kicks++;
        }
        if (lesson.step === 'fire' && event.type === 'enemy_burned')
            lesson.remaining--;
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
    if (lesson.step === 'fire')
        return (lesson.remaining <= 0);
    return (lesson.step === 'leap' && lesson.bigJump && lesson.kicks >= 2);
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
    let delay;

    lesson = { ...lesson };
    if (lesson.praiseTick == null && reachedGoal(lesson, game, events))
    {
        delay = PRAISE_DELAY;
        if (lesson.step === 'fire')
            delay = 2;
        lesson.praiseTick = game.tick + Math.round(delay / game.params.rules.step);
    }
    if (lesson.praiseTick != null)
    {
        if (game.tick >= lesson.praiseTick)
            return (praise(lesson, true));
        return ({ lesson, actions: [] });
    }
    if ((game.tick - lesson.start) * game.params.rules.step >= 40)
        return (praise(lesson, false));
    return ({ lesson, actions: [] });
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
