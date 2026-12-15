const RATE = 34;
const TUTORIAL_RATE = 20;
const EPSILON = 1e-9;

export function createDialogue()
{
    return ({ current: null, waiting: [], elapsed: 0, visible: 0, letters: 0 });
}

export function queueLine(dialogue, line, limit = 2)
{
    let waiting;
    let other;

    waiting = dialogue.waiting;
    if (!dialogue.current)
        return ({ ...dialogue, current: line });
    if (waiting.length >= limit || dialogue.current.key === line.key)
        return (dialogue);
    for (other of waiting)
    {
        if (other.key === line.key)
            return (dialogue);
    }
    return ({ ...dialogue, waiting: [...waiting, line] });
}

function nextLine(dialogue)
{
    let next;

    next = createDialogue();
    if (dialogue.waiting.length)
    {
        next.current = dialogue.waiting[0];
        next.waiting = dialogue.waiting.slice(1);
    }
    return (next);
}

export function revealText(text, elapsed, blips, start = 0, letters = 0, rate = RATE)
{
    let visible;
    let i;
    let pitch;

    visible = Math.min(text.length, Math.floor(elapsed * rate + EPSILON));
    for (i = start; i < visible; i++)
    {
        if (!/\p{L}/u.test(text[i]))
            continue;
        letters++;
        if (letters % 2 === 0)
        {
            pitch = 0.9 + (text.charCodeAt(i) % 23) / 100;
            blips.push({ pitch });
        }
    }
    return ({ elapsed, visible, letters });
}

export function stepDialogue(dialogue, dt)
{
    let blips;
    let length;
    let end;
    let elapsed;
    let rate;

    blips = [];
    while (dialogue.current && dt > 0)
    {
        length = dialogue.current.text.length;
        rate = dialogue.current.tutorial ? TUTORIAL_RATE : RATE;
        end = length / rate + 1.4 + 0.045 * length;
        elapsed = dialogue.elapsed + dt;
        dialogue = {
            ...dialogue, ...revealText(dialogue.current.text, elapsed, blips, dialogue.visible, dialogue.letters, rate),
        };
        if (dialogue.current.hold || elapsed + EPSILON < end)
            break;
        dt = elapsed - end;
        dialogue = nextLine(dialogue);
    }
    return ({ dialogue, blips });
}

export function skipDialogue(dialogue)
{
    let length;
    let rate;

    if (!dialogue.current)
        return (dialogue);
    length = dialogue.current.text.length;
    rate = dialogue.current.tutorial ? TUTORIAL_RATE : RATE;
    if (dialogue.visible < length)
        return ({ ...dialogue, visible: length, elapsed: length / rate });
    return (nextLine(dialogue));
}
