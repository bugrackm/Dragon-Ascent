import { selectedStage } from './species.js';
// Total coins / total floors at death, momentum bot on m-0 through m-59 with default params.
export const SCALES_PER_FLOOR = 2396 / 17633;
const stage_prices = Object.freeze([0, 100, 220, 420]);
const upgrade_prices = Object.freeze([50, 80, 130, 210, 340]);

function stageEntry(index, multiplier)
{
    return (Object.freeze({
        index,
        nameKey: 'stage.' + index,
        price: stage_prices[index],
        wingLaunch: multiplier,
        fireAura: multiplier,
        dashSpeed: multiplier,
    }));
}

export const STAGES = Object.freeze([
    stageEntry(0, 0.70),
    stageEntry(1, 0.80),
    stageEntry(2, 0.90),
    stageEntry(3, 1.00),
]);

export const UPGRADES = Object.freeze({
    magnetTime: Object.freeze({
        nameKey: 'upgrade.magnetTime',
        values: Object.freeze([6, 7, 8, 9, 10, 11]),
    }),
    magnetRadius: Object.freeze({
        nameKey: 'upgrade.magnetRadius',
        values: Object.freeze([260, 300, 340, 380, 420, 460]),
    }),
});

export function stageAbilities(stage)
{
    return (STAGES[stage]);
}

// Costs take the current stage or level and return null at the cap.
export function evolveCost(stage)
{
    if (!Number.isInteger(stage) || stage < 0)
        return (null);
    return (STAGES[stage + 1]?.price ?? null);
}

export function canEvolve(save)
{
    let cost;

    cost = evolveCost(selectedStage(save));
    return (cost !== null && save.wallet.scales >= cost);
}

export function evolve(save)
{
    let stage;
    let scales;
    let id;

    if (!canEvolve(save))
        return (save);
    id = save.dragon.selected;
    stage = selectedStage(save);
    scales = save.wallet.scales - evolveCost(stage);
    return ({
        ...save,
        wallet: { ...save.wallet, scales },
        dragons: { ...save.dragons, [id]: { ...save.dragons[id], stage: stage + 1 } },
    });
}

export function upgradeCost(id, level)
{
    if (!Object.hasOwn(UPGRADES, id) || !Number.isInteger(level))
        return (null);
    if (level < 0 || level + 1 >= UPGRADES[id].values.length)
        return (null);
    return (upgrade_prices[level]);
}

export function canBuyUpgrade(save, id)
{
    let cost;

    cost = upgradeCost(id, save.upgrades[id]);
    return (cost !== null && save.wallet.scales >= cost);
}

export function resultShopLabel(save)
{
    let id;

    if (canEvolve(save))
        return ('dragon.can_evolve');
    for (id of Object.keys(UPGRADES))
    {
        if (canBuyUpgrade(save, id))
            return ('over.shop');
    }
    return (null);
}

export function buyUpgrade(save, id)
{
    let level;
    let scales;

    if (!canBuyUpgrade(save, id))
        return (save);
    level = save.upgrades[id];
    scales = save.wallet.scales - upgradeCost(id, level);
    return ({
        ...save,
        wallet: { ...save.wallet, scales },
        upgrades: { ...save.upgrades, [id]: level + 1 },
    });
}
