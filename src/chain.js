export const CHAIN_BANNER_LINKS = 5;
export const CHAIN_END_TIME = 1.2;

export function createChain()
{
    return ({ links: 0, floors: 0, best: 0 });
}

export function endChain(chain, saved_best = 0)
{
    let links;
    let floors;
    let best;

    ({ links, floors, best } = chain);
    if (links === 0)
        return ({ chain, events: [] });
    return ({
        chain: { links: 0, floors: 0, best },
        events: [{ type: 'chain_end', links, floors, record: links > saved_best }],
    });
}

export function landChain(chain, gained, p, saved_best = 0)
{
    let links;

    if (gained < p.chainMinFloors)
        return (endChain(chain, saved_best));
    links = chain.links + 1;
    return ({
        chain: { links, floors: chain.floors + gained, best: Math.max(chain.best, links) },
        events: [{ type: 'chain_link', links, gained }],
    });
}

export function chainFeedback(transition, tick, chain_pop, chain_end_pop)
{
    let event;

    [event] = transition.events;
    if (event?.type === 'chain_link')
        chain_pop = { tick };
    else if (event?.type === 'chain_end')
        chain_end_pop = { tick, links: event.links, record: event.record };
    return ({ chainPop: chain_pop, chainEndPop: chain_end_pop });
}

// A record set earlier in the run becomes the bar for the rest of it.
export function recordAfter(transition, best)
{
    let event;

    for (event of transition.events)
    {
        if (event.type === 'chain_end' && event.links > best)
            best = event.links;
    }
    return (best);
}
