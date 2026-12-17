import { hatchParticles, hatchStateAt } from '../hatch.js';
import { translate } from '../i18n.js';
import { EMBER_LIGHT, SPECIES } from '../species.js';
import { loadDragon } from '../render/recolour.js';
import { drawHatch, sizeHatch } from '../render/hatch.js';
import { loadAtlas } from '../render/sprites.js';

async function loadHatch(species, reduced)
{
    let egg;
    let hatched;
    let layer;
    let stage;

    if (species.hatch)
    {
        try
        {
            if (reduced)
                return ({ hatched: await loadAtlas(species.hatch.hatched), light: species.hatch.light });
            [egg, hatched] = await Promise.all([loadAtlas(species.hatch.egg), loadAtlas(species.hatch.hatched)]);
            layer = document.createElement('canvas');
            layer.width = egg.width;
            layer.height = egg.height;
            return ({ egg, hatched, layer, particles: hatchParticles(species.id), light: species.hatch.light });
        }
        catch
        {
            // The playable atlas can still introduce the dragon if the painting fails to load.
        }
    }
    stage = species.stages[0];
    return ({ hatched: await loadDragon(stage), frame: stage.frames.stand, light: EMBER_LIGHT });
}

export function createHatch(root, dispatch)
{
    let panel;
    let canvas;
    let announcement;
    let scene;

    panel = root.querySelector('#hatch');
    canvas = panel.querySelector('canvas');
    announcement = root.querySelector('#speech-text');

    async function start(id)
    {
        let current;

        current = {
            species: SPECIES[id], time: 0, revealed: false,
            reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        };
        scene = current;
        setButton('tut.skip', null);
        panel.querySelector('div').style.visibility = 'hidden';
        canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
        try
        {
            current.art = await loadHatch(current.species, current.reduced);
        }
        catch
        {
            if (scene === current)
                dispatch('skip');
        }
    }

    function setButton(key, text)
    {
        let button;

        button = panel.querySelector('button');
        button.dataset.i18n = key;
        if (text)
            button.textContent = text;
    }

    function reveal(lang)
    {
        let name;
        let key;
        let line;

        name = translate(lang, scene.species.nameKey);
        key = scene.species.id + '.hatch';
        line = translate(lang, key);
        if (line === key)
            line = '';
        panel.querySelector('h2').textContent = name;
        panel.querySelector('p').textContent = line;
        panel.querySelector('div').style.visibility = 'visible';
        announcement.textContent = (name + '. ' + line).trim();
        // The card stays until the player taps, so the line can be read.
        setButton('tut2.continue', translate(lang, 'tut2.continue'));
        scene.revealed = true;
    }

    return (function update(flow, dt)
    {
        let state;

        if (flow.screen !== 'hatch')
        {
            if (scene)
                announcement.textContent = '';
            scene = null;
            return (false);
        }
        if (scene?.species.id !== flow.hatch)
            start(flow.hatch);
        if (!scene.art)
            return (false);
        scene.time += Math.min(dt, 0.1);
        sizeHatch(canvas, window.devicePixelRatio);
        state = hatchStateAt(scene.time, scene.reduced, !!scene.art.egg);
        drawHatch(canvas.getContext('2d'), scene.art, state, scene.time);
        if (state.caption && !scene.revealed)
            reveal(flow.lang);
        return (false);
    });
}
