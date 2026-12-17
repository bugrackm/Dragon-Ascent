import { translate } from '../i18n.js';
import { SPECIES } from '../species.js';
import { loadDragon } from '../render/recolour.js';
import { drawHatch } from '../render/hatch.js';

export function createHatch(root, dispatch)
{
    let panel;
    let announcement;
    let species;
    let atlas;
    let time;
    let reduced;
    let revealed;

    panel = root.querySelector('#hatch');
    announcement = root.querySelector('#speech-text');

    async function start(id)
    {
        let image;

        species = SPECIES[id];
        time = 0;
        reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        revealed = false;
        panel.querySelector('div').style.visibility = 'hidden';
        try
        {
            image = await loadDragon(species.stages[0]);
        }
        catch
        {
            if (species?.id === id)
                dispatch('skip');
            return;
        }
        if (species?.id === id)
            atlas = image;
    }

    return (function update(flow, dt)
    {
        if (flow.screen !== 'hatch')
        {
            if (species)
                announcement.textContent = '';
            species = null;
            atlas = null;
            return (false);
        }
        if (!species)
            start(flow.hatch);
        if (!atlas)
            return (false);
        time += Math.min(dt, 0.1);
        if (time >= 4)
        {
            dispatch('hatchEnd');
            return (true);
        }
        drawHatch(panel.querySelector('canvas').getContext('2d'), species, atlas, reduced ? 4 : time);
        if (!revealed && (reduced || time >= 2.1))
        {
            revealed = true;
            panel.querySelector('h2').textContent = translate(flow.lang, species.nameKey);
            panel.querySelector('p').textContent = translate(flow.lang, species.id + '.hatch');
            panel.querySelector('div').style.visibility = 'visible';
            announcement.textContent = panel.querySelector('h2').textContent + '. ' + panel.querySelector('p').textContent;
        }
        return (false);
    });
}
