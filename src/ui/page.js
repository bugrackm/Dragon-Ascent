import { clearSave } from '../save.js';

export function pageQuery(storage)
{
    let url;

    url = new URL(window.location.href);
    if (url.searchParams.get('sifirla') === '1')
    {
        clearSave(storage);
        url.searchParams.delete('sifirla');
        window.history.replaceState(window.history.state, '', url);
    }
    return (url.searchParams);
}

export function bindPageLifecycle(get_flow, hide, reset_clock)
{
    function suspend()
    {
        reset_clock();
        hide();
    }

    document.addEventListener('visibilitychange', () =>
    {
        if (document.hidden)
            suspend();
        else
            reset_clock();
    });
    window.addEventListener('pagehide', suspend);
    window.addEventListener('blur', () =>
    {
        let flow;

        flow = get_flow();
        if (flow.screen === 'play' && flow.game.state === 'running' && !document.hasFocus())
            suspend();
    });
}
