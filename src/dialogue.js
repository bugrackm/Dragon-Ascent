const RATE = 34;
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

function reveal(dialogue, elapsed, blips)
{
    let text;
    let visible;
    let letters;
    let i;
    let pitch;

    text = dialogue.current.text;
    visible = Math.min(text.length, Math.floor(elapsed * RATE + EPSILON));
    letters = dialogue.letters;
    for (i = dialogue.visible; i < visible; i++)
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
    return ({ ...dialogue, elapsed, visible, letters });
}

export function stepDialogue(dialogue, dt)
{
    let blips;
    let length;
    let end;
    let elapsed;

    blips = [];
    while (dialogue.current && dt > 0)
    {
        length = dialogue.current.text.length;
        end = length / RATE + 1.4 + 0.045 * length;
        elapsed = dialogue.elapsed + dt;
        dialogue = reveal(dialogue, elapsed, blips);
        if (elapsed + EPSILON < end)
            break;
        dt = elapsed - end;
        dialogue = nextLine(dialogue);
    }
    return ({ dialogue, blips });
}

export function skipDialogue(dialogue)
{
    let length;

    if (!dialogue.current)
        return (dialogue);
    length = dialogue.current.text.length;
    if (dialogue.visible < length)
        return ({ ...dialogue, visible: length, elapsed: length / RATE });
    return (nextLine(dialogue));
}
