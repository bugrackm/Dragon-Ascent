import { selectedStage } from './species.js';
import { UPGRADES, canBuyUpgrade, canEvolve, evolveCost, stageAbilities, upgradeCost } from './evolution.js';

const abilities = [
    ['dragon.wings', 'wingLaunch'],
    ['dragon.fire', 'fireAura'],
    ['dragon.dash', 'dashSpeed'],
];

export function shopView(save)
{
    let stage;
    let next;
    let bars;
    let upgrades;
    let key;
    let field;
    let id;
    let level;
    let max;
    let price;

    stage = stageAbilities(selectedStage(save));
    next = stageAbilities(stage.index + 1);
    bars = [];
    for ([key, field] of abilities)
        bars.push({ key, current: stage[field], next: next?.[field] ?? stage[field] });
    upgrades = [];
    for (id of Object.keys(UPGRADES))
    {
        level = save.upgrades[id];
        max = UPGRADES[id].values.length - 1;
        price = upgradeCost(id, level);
        upgrades.push({
            id, nameKey: UPGRADES[id].nameKey, level, max, price,
            pips: '●'.repeat(level) + '○'.repeat(max - level),
            disabled: !canBuyUpgrade(save, id),
        });
    }
    return ({
        stage, bars, upgrades, scales: save.wallet.scales,
        price: evolveCost(stage.index), disabled: !canEvolve(save),
    });
}
