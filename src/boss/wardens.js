export const WARDENS = Object.freeze([
    { id: 'meander', zone: 0, first: 'rock', hp: 246, reward: 150, enabled: true },
    { id: 'sailwing', zone: 1, first: 'wind', hp: 318, reward: 250, enabled: true },
    { id: 'thunderanvil', zone: 3, first: 'lightning', hp: 348, reward: 400, enabled: true },
]);

export function wardenById(id)
{
    let warden;

    for (warden of WARDENS)
    {
        if (warden.id === id)
            return (warden);
    }
    return (null);
}

export function wardenCard(progress, id)
{
    let previous;
    let warden;
    let record;
    let unlocked;
    let reward;

    warden = wardenById(id);
    if (!warden)
        return (null);
    previous = WARDENS[WARDENS.indexOf(warden) - 1];
    record = progress.wardens?.[id];
    unlocked = !previous || !!progress.wardens?.[previous.id]?.beaten;
    reward = warden.reward;
    if (record?.beaten)
        reward *= 0.2;
    return ({ ...warden, unlocked, reward, beaten: !!record?.beaten, bestTime: record?.bestTime });
}
