import { PLAYFIELD_EDGE } from '../theme.js';
import { drawPickup } from './objects.js';

function createSlot(index)
{
    let button;
    let icon;

    button = document.createElement('button');
    button.type = 'button';
    button.className = 'item-slot';
    button.dataset.slot = String(index);
    icon = document.createElement('canvas');
    icon.width = 44;
    icon.height = 44;
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, String(index + 1));
    return (button);
}

function drawSlot(button, kind)
{
    let ctx;

    ctx = button.firstElementChild.getContext('2d');
    ctx.clearRect(0, 0, 44, 44);
    if (kind)
        drawPickup(ctx, { kind, y: 22, offset: 0, size: 36 }, 22, 0, PLAYFIELD_EDGE.dark);
    else
    {
        ctx.beginPath();
        ctx.arc(22, 22, 13, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = PLAYFIELD_EDGE.light;
        ctx.stroke();
    }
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
