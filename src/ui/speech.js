import { createDialogue, queueLine, skipDialogue, stepDialogue } from '../dialogue.js';
import { translate } from '../i18n.js';
import { createZeryn, stepZeryn, variantChooser } from '../zeryn.js';

function createBalloon(root, skip)
{
    let balloon;
    let button;
    let proceed;
    let portrait;
    let spoken;
    let remaining;
    let announcement;
    let current;
    let count;
    let last_hint;

    balloon = root.querySelector('#speech');
    button = balloon.querySelector('.speech-line');
    proceed = root.querySelector('#continue-tutorial');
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
        if (button.disabled)
            return;
        skip();
        if (event.detail > 0)
            button.blur();
    });

    return (function render(dialogue, lang, disabled, paused = false, hint = '')
    {
        let line;
        let ready;

        line = dialogue.current;
        ready = line?.hold && dialogue.visible === line.text.length;
        if (proceed.hidden !== (paused || !ready))
            proceed.hidden = paused || !ready;
        if (button.disabled !== disabled)
            button.disabled = disabled;
        if (current !== line || last_hint !== hint)
        {
            current = line;
            last_hint = hint;
            count = -1;
            balloon.hidden = !line;
            if (!line)
            {
                announcement.textContent = hint;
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

export function createSpeech(root, audio, store, lang, seed)
{
    let session;
    let dialogue;
    let choose;
    let render;
    let previous_state;

    function skip()
    {
        dialogue = skipDialogue(dialogue);
        render(dialogue, lang, false);
    }

    function fightLine(game, events, portrait)
    {
        let base;
        let event;

        base = 'zeryn.boss.' + game.id;
        if (game.tick === 0 && previous_state !== 'running')
            update.say(base + '.start', portrait);
        for (event of events)
        {
            if (event.type === 'boss_phase')
                update.say(base + '.phase', portrait);
            if (event.type === 'victory')
                update.say(base + '.win', portrait);
            if (event.type === 'defeat')
                update.say('zeryn.boss.lose', portrait);
        }
        previous_state = game.state;
    }

    function react(game, events, portrait)
    {
        let reaction;
        let line;

        reaction = stepZeryn(session, game, events, store.current, lang, choose, portrait);
        if (game.state !== previous_state && (game.state === 'dead' || previous_state === 'dead'))
            dialogue = createDialogue();
        if (game.state !== previous_state && dialogue.current?.key === 'tut.done')
            dialogue = createDialogue();
        if (reaction.lines?.length || (dialogue.current?.hold && game.tutorial?.lesson?.beat === 'practice'))
            dialogue = createDialogue();
        previous_state = game.state;
        for (line of reaction.lines ?? [])
            dialogue = queueLine(dialogue, line);
        if (reaction.line)
        {
            if (dialogue.current?.key.startsWith('zeryn.welcome.'))
                dialogue = createDialogue();
            dialogue = queueLine(dialogue, reaction.line);
        }
        session = reaction.session;
        store.update(reaction.save);
    }

    session = createZeryn();
    dialogue = createDialogue();
    choose = variantChooser(seed);
    render = createBalloon(root, skip);

    function update(game, events, dt, paused, hint = '', portrait = 3)
    {
        let next;
        let blip;

        if (!paused)
        {
            if (game.mode === 'boss')
                fightLine(game, events, game.params.dragonStage);
            else
                react(game, events, portrait);
            next = stepDialogue(dialogue, dt);
            dialogue = next.dialogue;
            for (blip of next.blips)
                audio.blip(blip.pitch);
        }
        if (!game.tutorial)
            hint = '';
        render(dialogue, lang, paused || game.state === 'running', paused, hint);
    }

    function localize(line)
    {
        return ({ ...line, text: translate(lang, line.key) });
    }

    update.language = (choice) =>
    {
        let line;
        let current;

        lang = choice;
        current = dialogue.current;
        if (!current)
            return;
        dialogue.current = localize(current);
        if (dialogue.visible === current.text.length)
            dialogue = skipDialogue({ ...dialogue, visible: 0 });
        else
            dialogue.visible = Math.min(dialogue.visible, dialogue.current.text.length);
        for (line of dialogue.waiting)
            line.text = translate(lang, line.key);
    };
    update.clear = (welcome = false) =>
    {
        dialogue = createDialogue();
        if (welcome)
            session = createZeryn();
        else
            session = { ...session, welcomed: true, openingY: null, zone: 0 };
    };
    update.say = (key, portrait) =>
    {
        dialogue = queueLine(createDialogue(), localize({ key, portrait }));
    };
    return (update);
}
