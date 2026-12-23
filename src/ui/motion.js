export function motionSettings(root)
{
    let style;
    let reduced;
    let name;
    let settings;

    style = window.getComputedStyle?.(root.documentElement);
    reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    settings = {
        get reduced()
        {
            return (!style || reduced?.matches);
        },
        onReduce(stop)
        {
            reduced?.addEventListener?.('change', () =>
            {
                if (reduced.matches)
                    stop();
            });
        },
    };
    for (name of ['panel', 'stagger', 'button-step', 'return', 'leave', 'flight', 'hud', 'fall',
        'count', 'earned', 'total', 'stamp', 'burst', 'bump'])
        settings[name] = parseFloat(style?.getPropertyValue('--' + name)) || 0;
    settings.settle = style?.getPropertyValue('--settle').trim();
    return (settings);
}
