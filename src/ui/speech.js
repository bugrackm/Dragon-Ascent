import { createDialogue, queueLine, skipDialogue, stepDialogue } from '../dialogue.js';
import { translate } from '../i18n.js';
import { createZeryn, stepZeryn, variantChooser } from '../zeryn.js';

function hintText(line, lang, device, grounded)
{
    let text;
    let hint;

    text = '';
    for (hint of line.hints ?? [])
    {
        if (hint === 'hint.jump' && !grounded)
            continue;
        if (text)
            text += ' · ';
        text += translate(lang, hint + '.' + device);
    }
    return (text);
}

function createBalloon(root, skip)
{
    let button;
    let portrait;
    let spoken;
    let remaining;
    let announcement;
    let current;
    let count;
    let hint;
    let last_device;
    let last_grounded;

    button = root.querySelector('#speech');
    portrait = button.querySelector('img');
    spoken = button.querySelector('.spoken');
    remaining = button.querySelector('.remaining');
    hint = button.querySelector('.hint');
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

    return (function render(dialogue, lang, disabled, device = last_device, grounded = last_grounded)
    {
        let line;
        let text;

        line = dialogue.current;
        if (button.disabled !== disabled)
            button.disabled = disabled;
        if (current !== line || last_device !== device || last_grounded !== grounded)
        {
            current = line;
            last_device = device;
            last_grounded = grounded;
            count = -1;
            button.hidden = !line;
            if (!line)
            {
                announcement.textContent = '';
                return;
            }
            portrait.src = './assets/zeryn/portrait-' + line.portrait + '.webp';
            text = hintText(line, lang, device, grounded);
            if (hint)
                hint.textContent = text;
            if (text)
                text = ' ' + text;
            announcement.textContent = translate(lang, 'zeryn.name') + '. ' + line.text + text;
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
        previous_state = game.state;
        for (line of reaction.lines ?? [])
        {
            if (line.key === 'tut.done' || dialogue.current?.key.startsWith('zeryn.'))
                dialogue = createDialogue();
            dialogue = queueLine(dialogue, line, Infinity);
            if (line.reminder && dialogue.current === line)
                dialogue = skipDialogue(dialogue);
        }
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

    function update(game, events, dt, paused, device = 'keys', portrait = 3)
    {
        let next;
        let blip;

        if (!paused)
        {
            if (game.mode === 'boss')
                fightLine(game, events, game.params.dragonStage);
            else
                react(game, events, portrait);
            // Early jumps can trigger several lessons before the first line ends.
            if (dialogue.current?.hints && dialogue.waiting.length)
                dt *= 2 + dialogue.waiting.length;
            next = stepDialogue(dialogue, dt);
            dialogue = next.dialogue;
            for (blip of next.blips)
                audio.blip(blip.pitch);
        }
        render(dialogue, lang, paused || game.state === 'running', device, game.grounded);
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
