import { translate } from '../i18n.js';
import { drawItemIcon } from './items.js';

const ICON_SIZE = 48;

function createSlot(index)
{
    let button;
    let icon;
    let badge;

    button = document.createElement('button');
    button.type = 'button';
    button.className = 'item-slot';
    button.dataset.slot = String(index);
    icon = document.createElement('canvas');
    icon.width = ICON_SIZE;
    icon.height = ICON_SIZE;
    icon.setAttribute('aria-hidden', 'true');
    badge = document.createElement('span');
    badge.className = 'slot-number';
    badge.textContent = String(index + 1);
    button.append(icon, badge);
    return (button);
}

function drawSlot(button, atlas, kind)
{
    let ctx;

    ctx = button.firstElementChild.getContext('2d');
    ctx.clearRect(0, 0, ICON_SIZE, ICON_SIZE);
    if (kind)
        drawItemIcon(ctx, atlas, kind, ICON_SIZE / 2, ICON_SIZE / 2, ICON_SIZE);
}

export function createInventoryHud(group, atlas, slot_count, lang)
{
    let previous;
    let previous_lang;
    let i;

    for (i = 0; i < slot_count; i++)
        group.append(createSlot(i));

    return (function renderInventory(inventory, visible, language = lang)
    {
        let button;
        let item_key;
        let kind;
        let slot;
        let changed_language;
        let changed_kind;
        let pressed;
        let label;

        lang = language;
        changed_language = lang !== previous_lang;
        if (group.hidden === visible)
            group.hidden = !visible;
        if (!visible || (!changed_language && inventory === previous))
            return;
        for (slot = 0; slot < inventory.slots.length; slot++)
        {
            button = group.children[slot];
            kind = inventory.slots[slot];
            pressed = String(slot === inventory.selected);
            if (button.getAttribute('aria-pressed') !== pressed)
                button.setAttribute('aria-pressed', pressed);
            changed_kind = kind !== previous?.slots[slot];
            if (changed_kind)
                drawSlot(button, atlas, kind);
            if (changed_kind || changed_language)
            {
                item_key = 'aria.slot_empty';
                if (kind)
                    item_key = 'item.' + kind;
                label = translate(lang, 'aria.slot', {
                    n: slot + 1, item: translate(lang, item_key),
                });
                if (button.getAttribute('aria-label') !== label)
                    button.setAttribute('aria-label', label);
            }
        }
        previous = inventory;
        previous_lang = lang;
    });
}
