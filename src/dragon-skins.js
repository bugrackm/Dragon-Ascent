import { DEFAULT_DRAGON_STAGE, SPECIES } from './species.js';

export { DEFAULT_DRAGON_SKIN, DEFAULT_DRAGON_STAGE, DRAGON_SKINS, DRAGON_STAGES } from './species.js';

export function dragonSkin(params)
{
    let species;

    species = SPECIES[params.species] ?? SPECIES.zeryn;
    return (species.stages[params.dragonStage ?? DEFAULT_DRAGON_STAGE]);
}
