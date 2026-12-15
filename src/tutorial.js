function hasEvent(events, type)
{
    let event;

    for (event of events)
    {
        if (event.type === type)
            return (true);
    }
    return (false);
}

function running(game)
{
    return (Math.abs(game.player.vx) >= 0.6 * game.params.maxSpeed || game.floor >= 3);
}

function bounced(game, lesson, events)
{
    return (hasEvent(events, 'wall_kick') || game.floor >= lesson.floor + 8);
}

function filled(game)
{
    return (!game.inventory.slots.includes(null));
}

function burned(game, lesson, events)
{
    return (hasEvent(events, 'enemy_burned') || (lesson.fireFloor != null && game.floor >= lesson.fireFloor + 6));
}

function escaped(game, lesson)
{
    return (game.floor >= lesson.floor + 10 || (game.tick - lesson.start) * game.params.rules.step >= 8);
}

const steps = [
    { name: 'run', hint: 'hint.move', done: running },
    { name: 'speed', event: 'jump_big' },
    { name: 'wall', done: bounced },
    { name: 'boost', pickup: 'boost', event: 'boost' },
    { name: 'magnet', pickup: 'magnet', event: 'magnet' },
    { name: 'claws', done: filled },
    { name: 'use_wings', hint: 'hint.use', event: 'wings', timeout: 40 },
    { name: 'fire', hint: 'hint.use', done: burned, timeout: 40 },
    { name: 'dash', hint: 'hint.dash', pickup: 'dash', event: 'dash', timeout: 40 },
    { name: 'ember', done: escaped },
    { name: 'finish', key: 'tut.done' },
];

function say(step, game)
{
    let hints;
    let selected;

    hints = [];
    selected = game.inventory.slots[game.inventory.selected];
    if (step.name === 'fire' || (step.name === 'use_wings' && selected !== 'wings'))
        hints.push('hint.select');
    if (step.hint)
        hints.push(step.hint);
    if (step.name === 'speed' && game.grounded)
        hints.push('hint.jump');
    return ({ type: 'say', key: step.key ?? 'tut.' + step.name, hints });
}

function enter(step, game, actions)
{
    let slots;

    slots = game.inventory.slots;
    if (step.pickup && !slots.includes(step.pickup))
        actions.push({ type: 'spawnPickup', kind: step.pickup, floorsAhead: 3 });
    if (step.name === 'claws' && !filled(game))
    {
        if (!slots.includes('wings'))
            actions.push({ type: 'spawnPickup', kind: 'wings', floorsAhead: 3 });
        if (!slots.includes('fire'))
            actions.push({ type: 'spawnPickup', kind: 'fire', floorsAhead: 5 });
    }
    if (step.name === 'fire')
        actions.push({ type: 'spawnEnemy', kind: 'flyer', floorsAhead: 4 });
    actions.push(say(step, game));
    if (step.name === 'ember')
        actions.push({ type: 'wakeEmber' });
    if (step.name === 'finish')
        actions.push({ type: 'finish' });
}

function begin(index, game, actions)
{
    let step;

    step = steps[index];
    enter(step, game, actions);
    return ({
        index, step: step.name, floor: game.floor, start: game.tick,
        lastProgress: game.tick, lastFloor: game.floor, repeated: false, fireFloor: null,
    });
}

function progress(lesson, game, events)
{
    if (lesson.step === 'fire' && hasEvent(events, 'fire_start'))
        return ({ ...lesson, fireFloor: game.floor, lastProgress: game.tick });
    if (hasEvent(events, 'pickup'))
        return ({ ...lesson, lastProgress: game.tick });
    if (lesson.step === 'run' || lesson.step === 'wall' || lesson.fireFloor != null)
    {
        if (game.floor > lesson.lastFloor)
            return ({ ...lesson, lastProgress: game.tick, lastFloor: game.floor });
    }
    return (lesson);
}

export function stepTutorial(lesson, game, events, skip = false)
{
    let actions;
    let step;
    let done;
    let reminder;

    actions = [];
    if (skip)
        lesson = begin(steps.length - 1, game, actions);
    if (!lesson)
        lesson = begin(0, game, actions);
    while (lesson.step !== 'finish')
    {
        step = steps[lesson.index];
        lesson = progress(lesson, game, events);
        if (step.event)
            done = hasEvent(events, step.event);
        else
            done = step.done(game, lesson, events);
        if (!done)
        {
            if (!step.timeout || (game.tick - lesson.start) * game.params.rules.step < step.timeout)
                break;
            actions.push({ type: 'say', key: 'tut.later', hints: [] });
        }
        if (step.name === 'speed')
            actions.push({ type: 'say', key: 'tut.wings_open', hints: [] });
        lesson = begin(lesson.index + 1, game, actions);
    }
    if (lesson.step !== 'finish' && !lesson.repeated && (game.tick - lesson.lastProgress) * game.params.rules.step >= 14)
    {
        reminder = say(step, game);
        if (step.hint)
            reminder = { ...reminder, key: step.hint, context: reminder.key };
        actions.push(reminder);
        lesson = { ...lesson, repeated: true };
    }
    return ({ lesson, actions });
}
