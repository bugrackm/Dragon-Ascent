// Elements that need the click a cancelled touch would never produce.
const CONTROLS = 'button:not(:disabled):not([data-slot]), input, select, label, a';

// iOS Safari opens its text loupe on a long hold even with user-select: none.
// Only a cancelled touchstart stops it; pointer events still arrive.
export function guardTouches(stage, playing)
{
    stage.addEventListener('touchstart', (event) =>
    {
        if (playing() && !event.target.closest(CONTROLS))
            event.preventDefault();
    }, { passive: false });
}
