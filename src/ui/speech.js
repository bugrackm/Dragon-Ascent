import { createDialogue, queueLine, skipDialogue, stepDialogue } from '../dialogue.js';
import { setPortrait } from '../render/recolour.js';
import { translate } from '../i18n.js';
import { SPECIES } from '../species.js';
import { createZeryn, speakerKey, stepZeryn, variantChooser } from '../zeryn.js';

const DOUBLE_TAP_MS = 350;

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
            setPortrait(portrait, line.species ?? 'zeryn', line.portrait);
            announcement.textContent = translate(lang, SPECIES[line.species ?? 'zeryn'].nameKey) + '. ' + line.text;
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
    let paused;
    let disabled;
    let first_press;

    function skip()
    {
        if (dialogue.current?.hold)
            return;
        dialogue = skipDialogue(dialogue);
        render(dialogue, lang, false);
    }

    function press(time, kind)
    {
        let line;

        line = dialogue.current;
        if (paused || !line?.hold || dialogue.visible === line.text.length)
            return (false);
        if (first_press?.line === line && first_press.kind === kind && time - first_press.time <= DOUBLE_TAP_MS)
        {
            first_press = null;
            dialogue = skipDialogue(dialogue);
            render(dialogue, lang, disabled);
            return (true);
        }
        first_press = { line, time, kind };
        return (false);
    }

    function fightLine(game, events, portrait)
    {
        let base;
        let event;

        base = 'zeryn.boss.' + game.id;
        if (game.tick === 0 && previous_state !== 'running')
            update.say(base + '.start', portrait, game.params.species);
        for (event of events)
        {
            if (event.type === 'boss_phase')
                update.say(base + '.phase', portrait, game.params.species);
            if (event.type === 'victory')
                update.say(base + '.win', portrait, game.params.species);
            if (event.type === 'defeat')
                update.say('zeryn.boss.lose', portrait, game.params.species);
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
            if (dialogue.current?.key.includes('.welcome.'))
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
    root.addEventListener('click', (event) =>
    {
        if (event.detail > 0 && press(event.timeStamp, 'click'))
        {
            event.preventDefault();
            event.stopPropagation();
        }
    }, true);

    function update(game, events, dt, is_paused, hint = '', portrait = game.params.dragonStage)
    {
        let next;
        let blip;

        paused = is_paused;
        disabled = paused || game.state === 'running';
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
        else
            first_press = null;
        if (!game.tutorial)
            hint = '';
        render(dialogue, lang, disabled, paused, hint);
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
    update.say = (key, portrait, species = store.current.dragon?.selected) =>
    {
        key = speakerKey(lang, species, key);
        dialogue = queueLine(createDialogue(), localize({ key, portrait, species }));
        if (key === species + '.evolve.3' && SPECIES[species].power)
            dialogue = queueLine(dialogue, localize({ key: species + '.power', portrait, species }));
    };
    update.press = press;
    return (update);
}
