export function createPanelMotion(menus, hud, motion)
{
    let active;
    let exit;

    active = [];

    function cancel()
    {
        let animation;

        for (animation of active)
            animation.cancel();
        active.length = 0;
        if (exit)
        {
            exit.onfinish = null;
            exit.cancel();
            exit = null;
            menus.hidden = true;
            menus.inert = false;
            delete menus.dataset.leaving;
        }
    }

    function enter(panel, previous)
    {
        let duration;
        let step;
        let child;
        let index;

        function rise(node, transform, delay)
        {
            active.push(node.animate([
                { transform, opacity: 0 },
                { transform: 'none' },
            ], { duration, delay, easing: motion.settle, fill: 'backwards' }));
        }

        if (motion.reduced || !motion.panel)
            return;
        duration = motion.panel;
        if (previous === 'play')
            active.push(menus.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing: 'ease-out' }));
        if (panel.id === 'main' && previous === 'settings')
            duration = motion.return;
        index = 0;
        if (panel.id === 'main')
        {
            rise(panel, 'translateY(10px) scale(.965)', 0);
            rise(panel.querySelector('header'), 'translateY(-38px)', 0);
            step = motion['button-step'] * duration / motion.panel;
            for (child of panel.querySelectorAll('button'))
            {
                if (child.hidden)
                    continue;
                rise(child, 'translateY(14px)', step * index);
                index++;
            }
            return;
        }
        rise(panel, 'translateY(18px) scale(.965)', 0);
        for (child of panel.children)
        {
            if (child.hidden || child.id === 'record' || child.id === 'time-record')
                continue;
            rise(child, 'translateY(9px)', motion.stagger * Math.min(index, 7));
            index++;
        }
    }

    function showHud()
    {
        if (motion.reduced || !motion.hud)
            return;
        hud.animate([
            { transform: 'translateY(-70px)', opacity: 0 },
            { transform: 'none', opacity: 1 },
        ], { duration: motion.hud, easing: 'cubic-bezier(.2, .9, .3, 1)' });
    }

    function leave(previous)
    {
        showHud();
        if (motion.reduced || (previous !== 'main' && previous !== 'selection' && previous !== 'settings'))
            return (false);
        menus.inert = true;
        menus.dataset.leaving = previous;
        exit = menus.animate([
            { opacity: 1, transform: 'none' },
            { opacity: 0, transform: 'translateY(12px)' },
        ], { duration: motion.leave, easing: 'ease-in', fill: 'forwards' });
        exit.onfinish = cancel;
        return (true);
    }

    motion.onReduce(cancel);
    return ({ enter, leave, cancel });
}
