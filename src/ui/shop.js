import { STAGES } from '../evolution.js';
import { translate } from '../i18n.js';
import { setPortrait } from '../render/recolour.js';
import { available, SPECIES } from '../species.js';
import { shopView } from '../shop.js';

function row(root, id, parent, index)
{
    let group;
    let template;
    let coin;

    group = root.querySelector(parent);
    if (!group.children[index])
    {
        template = root.querySelector(id);
        group.append(template.content.cloneNode(true));
        coin = group.children[index].querySelector('.coin');
        if (coin)
            coin.getContext('2d').drawImage(root.querySelector('#coin-icon'), 0, 0);
    }
    return (group.children[index]);
}

function showSpecies(root, save, lang)
{
    let species;
    let id;
    let stage;
    let card;
    let button;
    let label;
    let power;
    let i;

    i = 0;
    for (species of Object.values(SPECIES))
    {
        id = species.id;
        stage = save.dragons[id].stage;
        card = row(root, '#species-card', '#species', i);
        button = card.querySelector('button');
        button.dataset.value = id;
        button.disabled = !available(save, id);
        button.setAttribute('aria-pressed', String(save.dragon.selected === id));
        setPortrait(button.querySelector('img'), button.disabled ? 'zeryn' : id, stage);
        button.querySelector('span').textContent = translate(lang, species.nameKey);
        label = button.querySelector('small');
        label.textContent = translate(lang, 'stage.' + stage);
        if (button.disabled)
            label.textContent = translate(lang, 'dragon.unlock.' + species.warden);
        power = card.querySelector('p');
        power.hidden = !species.power || save.dragon.selected !== id;
        if (species.power)
        {
            power.id = species.power;
            button.setAttribute('aria-describedby', power.id);
            power.dataset.active = String(stage === 3);
            power.textContent = translate(lang, species.nameKey) + ' · ' + translate(lang, 'dragon.power.' + species.id);
            if (stage < 3)
                power.textContent += ' ' + translate(lang, 'dragon.power_locked');
        }
        i++;
    }
}

function showAbility(element, bar, lang)
{
    let current;
    let next;
    let label;

    current = Math.round(bar.current * 100) + '%';
    next = Math.round(bar.next * 100) + '%';
    element.querySelector('span').textContent = translate(lang, bar.key);
    element.querySelector('.track div').style.width = next;
    element.querySelector('.track div:last-child').style.width = current;
    label = current;
    if (current !== next)
        label += ' → ' + next;
    element.querySelector('small').textContent = label;
}

function showPips(pips, level, max, label)
{
    pips.style.setProperty('--level', level);
    pips.style.setProperty('--max', max);
    pips.setAttribute('aria-label', label);
}

function showUpgrade(element, upgrade, lang)
{
    let button;
    let level;
    let name;
    let price;

    name = translate(lang, upgrade.nameKey);
    level = translate(lang, 'dragon.level', { n: upgrade.level, max: upgrade.max });
    element.querySelector('span').textContent = name;
    showPips(element.querySelector('.pips'), upgrade.level, upgrade.max, level);
    button = element.querySelector('button');
    button.dataset.value = upgrade.id;
    button.disabled = upgrade.disabled;
    button.querySelector('canvas').hidden = upgrade.price === null;
    price = level;
    if (upgrade.price !== null)
        price = translate(lang, 'menu.scales', { n: upgrade.price });
    button.querySelector('span').textContent = upgrade.price ?? level;
    button.setAttribute('aria-label', name + ' · ' + price);
}

export function showShop(root, save, lang, evolved)
{
    let portrait;
    let model;
    let evolve;
    let had_focus;
    let max;
    let i;
    let element;

    showSpecies(root, save, lang);
    model = shopView(save);
    max = model.price === null;
    portrait = root.querySelector('#dragon .crest img');
    setPortrait(portrait, save.dragon.selected, model.stage.index);
    root.querySelector('#dragon .crest').dataset.species = save.dragon.selected;
    if (evolved && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    {
        portrait.animate([
            { transform: 'scale(1)' },
            { transform: 'scale(1.14)', filter: 'drop-shadow(0 0 12px #ffe38a)', offset: 0.4 },
            { transform: 'scale(1)' },
        ], { duration: parseFloat(window.getComputedStyle(portrait).getPropertyValue('--evolution')) });
    }
    root.querySelector('#stage-name').textContent = translate(lang, model.stage.nameKey);
    showPips(root.querySelector('#stage-number'), model.stage.index + 1, STAGES.length,
        translate(lang, 'dragon.stage', { n: model.stage.index + 1 }));
    for (i = 0; i < model.bars.length; i++)
    {
        element = row(root, '#ability', '#abilities', i);
        showAbility(element, model.bars[i], lang);
    }
    evolve = root.querySelector('[data-action="evolve"]');
    had_focus = root.activeElement === evolve;
    evolve.hidden = max;
    if (max && had_focus)
        root.querySelector('#dragon').focus({ preventScroll: true });
    evolve.disabled = model.disabled;
    root.querySelector('#cost').textContent = model.price;
    root.querySelector('#poor').hidden = max || !model.disabled;
    root.querySelector('#legend').hidden = !max;
    for (i = 0; i < model.upgrades.length; i++)
    {
        element = row(root, '#upgrade', '#upgrades', i);
        showUpgrade(element, model.upgrades[i], lang);
    }
}
