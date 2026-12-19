export const CHAIN_END_TIME = 1.2;

export function createChain()
{
    return ({ links: 0, floors: 0, best: 0 });
}

export function chainBonus(links, p)
{
    return (Math.floor(links / p.rules.chainLinksPerScale));
}

export function endChain(chain, p)
{
    let links;
    let floors;
    let best;
    let bonus;

    ({ links, floors, best } = chain);
    if (links === 0)
        return ({ chain, bonus: 0, events: [] });
    bonus = chainBonus(links, p);
    return ({
        chain: { links: 0, floors: 0, best },
        bonus,
        events: [{ type: 'chain_end', links, floors, bonus }],
    });
}

export function landChain(chain, gained, p)
{
    let links;

    if (gained < p.chainMinFloors)
        return (endChain(chain, p));
    links = chain.links + 1;
    return ({
        chain: { links, floors: chain.floors + gained, best: Math.max(chain.best, links) },
        bonus: 0,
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
        chain_end_pop = { tick, links: event.links, bonus: event.bonus };
    return ({ chainPop: chain_pop, chainEndPop: chain_end_pop });
}
