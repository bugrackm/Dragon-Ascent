export const WARDENS = Object.freeze([
    { id: 'meander', zone: 0, first: 'rock', hp: 246, reward: 100, enabled: true, minStage: 1 },
    { id: 'sailwing', zone: 1, first: 'wind', hp: 318, reward: 150, enabled: true, minStage: 2 },
    { id: 'thunderanvil', zone: 3, first: 'lightning', hp: 348, reward: 220, enabled: true, minStage: 3 },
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

export function wardenCard(progress, id, stage = 0)
{
    let previous;
    let warden;
    let record;
    let locked_reason;
    let reward;

    warden = wardenById(id);
    if (!warden)
        return (null);
    previous = WARDENS[WARDENS.indexOf(warden) - 1];
    record = progress.wardens?.[id];
    locked_reason = null;
    if (!progress.bossUnlocked)
        locked_reason = 'menu.wardens_locked';
    else if (stage < warden.minStage)
        locked_reason = 'boss.locked_stage';
    else if (previous && !progress.wardens?.[previous.id]?.beaten)
        locked_reason = 'boss.locked_prev';
    reward = warden.reward;
    if (record?.beaten)
        reward *= 0.2;
    return ({
        ...warden, unlocked: locked_reason === null, lockedReason: locked_reason,
        reward, beaten: !!record?.beaten, bestTime: record?.bestTime,
    });
}
