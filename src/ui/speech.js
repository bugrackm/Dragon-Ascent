import { createDialogue, queueLine, skipDialogue, stepDialogue } from '../dialogue.js';
import { translate } from '../i18n.js';
import { writeSave } from '../save.js';
import { createZeryn, stepZeryn, variantChooser } from '../zeryn.js';

function createBalloon(root, lang, skip)
{
    let button;
    let portrait;
    let spoken;
    let remaining;
    let announcement;
    let current;
    let count;

    button = root.querySelector('#speech');
    portrait = button.querySelector('img');
    spoken = button.querySelector('.spoken');
    remaining = button.querySelector('.remaining');
    announcement = root.querySelector('#speech-text');
    button.addEventListener('pointerdown', (event) =>
    {
        event.stopPropagation();
    });
    button.addEventListener('keydown', (event) =>
    {
        if (event.code === 'Space' || event.code === 'Enter')
            event.stopPropagation();
    });
    button.addEventListener('click', (event) =>
    {
        event.stopPropagation();
        if (!button.disabled)
            skip();
    });

    return (function render(dialogue, disabled)
    {
        let line;

        line = dialogue.current;
        if (button.disabled !== disabled)
            button.disabled = disabled;
        if (current !== line)
        {
            current = line;
            count = -1;
            button.hidden = !line;
            if (!line)
            {
                announcement.textContent = '';
                return;
            }
            portrait.src = './assets/zeryn/portrait-' + line.portrait + '.webp';
            announcement.textContent = translate(lang, 'zeryn.name') + '. ' + line.text;
        }
        if (line && count !== dialogue.visible)
        {
            count = dialogue.visible;
            spoken.textContent = line.text.slice(0, count);
            remaining.textContent = line.text.slice(count);
        }
    });
}

export function createSpeech(root, audio, storage, save, lang, seed)
{
    let session;
    let dialogue;
    let choose;
    let render;
    let previous_state;

    function skip()
    {
        dialogue = skipDialogue(dialogue);
        render(dialogue, false);
    }

    function react(game, events)
    {
        let reaction;
        let queued;

        reaction = stepZeryn(session, game, events, save, lang, choose);
        if (game.state !== previous_state && (game.state === 'dead' || previous_state === 'dead'))
            dialogue = createDialogue();
        previous_state = game.state;
        if (reaction.line)
        {
            if (dialogue.current?.key.startsWith('zeryn.welcome.'))
                dialogue = createDialogue();
            queued = queueLine(dialogue, reaction.line);
            if (queued === dialogue)
                return;
            dialogue = queued;
        }
        session = reaction.session;
        if (save !== reaction.save)
        {
            save = reaction.save;
            writeSave(storage, save);
        }
    }

    session = createZeryn();
    dialogue = createDialogue();
    choose = variantChooser(seed);
    render = createBalloon(root, lang, skip);
    return (function update(game, events, dt, paused)
    {
        let next;
        let blip;

        if (!paused)
        {
            react(game, events);
            next = stepDialogue(dialogue, dt);
            dialogue = next.dialogue;
            for (blip of next.blips)
                audio.blip(blip.pitch);
        }
        render(dialogue, paused || game.state === 'running');
    });
}
