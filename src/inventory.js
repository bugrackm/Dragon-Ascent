export function createInventory(slot_count, start_item = null)
{
    let slots;

    slots = Array(slot_count).fill(null);
    slots[0] = start_item;
    return ({ slots, selected: 0 });
}

export function selectSlot(inventory, slot)
{
    if (!Number.isInteger(slot) || slot < 0 || slot >= inventory.slots.length || slot === inventory.selected)
        return (inventory);
    return ({ ...inventory, selected: slot });
}

export function storeItem(inventory, kind)
{
    let slot;
    let slots;

    slot = inventory.selected;
    if (inventory.slots[slot] !== null)
        slot = inventory.slots.indexOf(null);
    if (slot < 0)
        return (inventory);
    slots = inventory.slots.slice();
    slots[slot] = kind;
    return ({ ...inventory, slots });
}

export function consumeItem(inventory)
{
    let slots;
    let selected;
    let i;

    selected = inventory.selected;
    if (inventory.slots[selected] === null)
        return (inventory);
    slots = inventory.slots.slice();
    slots[selected] = null;
    for (i = 0; i < slots.length; i++)
    {
        if (slots[i] !== null)
            return ({ slots, selected: i });
    }
    return ({ slots, selected });
}
