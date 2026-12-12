import { HUD } from '../theme.js';
import { drawPickup } from './objects.js';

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
    icon.width = 44;
    icon.height = 44;
    icon.setAttribute('aria-hidden', 'true');
    badge = document.createElement('span');
    badge.className = 'slot-number';
    badge.textContent = String(index + 1);
    button.append(icon, badge);
    return (button);
}

function drawSlot(button, kind)
{
    let ctx;

    ctx = button.firstElementChild.getContext('2d');
    ctx.clearRect(0, 0, 44, 44);
    if (kind)
        drawPickup(ctx, { kind, y: 22, offset: 0, size: 36 }, 22, 0, HUD.ink);
}

export function createInventoryHud(group, slot_count)
{
    let previous;
    let i;

    for (i = 0; i < slot_count; i++)
        group.append(createSlot(i));

    return (function renderInventory(inventory, visible)
    {
        let button;
        let kind;
        let slot;

        group.hidden = !visible;
        if (!visible || inventory === previous)
            return;
        for (slot = 0; slot < inventory.slots.length; slot++)
        {
            button = group.children[slot];
            kind = inventory.slots[slot];
            button.setAttribute('aria-pressed', String(slot === inventory.selected));
            if (kind !== previous?.slots[slot])
            {
                drawSlot(button, kind);
                button.setAttribute('aria-label', `Slot ${slot + 1}, ${kind ?? 'empty'}`);
            }
        }
        previous = inventory;
    });
}
