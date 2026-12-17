import { createDeathHistory } from './death-cause.js';
import { hashString } from './rng.js';
import { stepTutorial } from './tutorial.js';
import { platformX } from './world/platforms.js';
import { createTower, ensureFloors } from './world/tower.js';

export const TUTORIAL_SEED = 'zeryn-tutorial';

export function tutorialTower(p)
{
    let tower;

    tower = createTower(hashString(TUTORIAL_SEED), { ...p, enemies: false });
    tower.generation.nextPickup = Infinity;
    return (tower);
}

function ahead(game, floors)
{
    let current;

    current = Math.round(-game.player.y / game.params.floorGap);
    return (Math.max(1, current + floors));
}

function placePickup(game, kind, floors)
{
    let index;
    let tower;
    let platforms;
    let platform;
    let rules;
    let pickup;
    let i;

    index = ahead(game, floors);
    rules = game.params.rules;
    tower = ensureFloors(game.tower, index + 1);
    platforms = tower.platforms.slice();
    for (i = 0; i < platforms.length; i++)
    {
        platform = platforms[i];
        if (!platform.backbone || platform.index < index || platform.pickup)
            continue;
        pickup = {
            kind, offset: platform.width / 2,
            y: platform.y - rules.pickupHeight, size: rules.boostSize,
        };
        platforms[i] = { ...platform, pickup };
        if (platform.coin)
            platforms[i].coin = { ...platform.coin, offset: platform.width / 4 };
        break;
    }
    return ({ ...game, tower: { ...tower, platforms } });
}

function ensureFlyers(game, remaining)
{
    let enemies;
    let floor;
    let phase;
    let i;

    enemies = game.tower.enemies;
    if (enemies.length === remaining && enemies[0].y <= game.cameraY + game.viewHeight)
        return (game);
    // Bring missed targets back into reach if the player climbed past them.
    floor = ahead(game, 4);
    if (game.inventory.slots.includes('fire'))
        floor = ahead(game, 2);
    enemies = [];
    for (i = 0; i < remaining; i++)
    {
        phase = 0.65 + i * 0.14;
        enemies.push({
            kind: 'flyer', floor, y: -(floor - 0.5) * game.params.floorGap, phase, speed: 0,
        });
        floor++;
    }
    return ({ ...game, tower: { ...game.tower, enemies } });
}

// A big jump can skip an item, and a fire burst can miss a flyer.
function ensurePickup(game, kind)
{
    let platforms;
    let platform;
    let i;

    if (game.inventory.slots.includes(kind))
        return (game);
    platforms = game.tower.platforms;
    for (i = 0; i < platforms.length; i++)
    {
        platform = platforms[i];
        if (platform.pickup?.kind !== kind)
            continue;
        if (platform.index >= (game.takeoff?.floor ?? 0) && platform.y <= game.cameraY + game.viewHeight)
            return (game);
        platforms = platforms.slice();
        platforms[i] = { ...platform, pickup: undefined };
        game = { ...game, tower: { ...game.tower, platforms } };
        break;
    }
    return (placePickup(game, kind, 3));
}

function recoverItems(game, lesson)
{
    if (lesson.beat !== 'practice' || !lesson.pickup || lesson.praiseTick != null)
        return (game);
    if (lesson.pickup === 'fire')
    {
        game = ensureFlyers(game, lesson.remaining);
        if (game.fireUntil > game.tick)
            return (game);
    }
    return (ensurePickup(game, lesson.pickup));
}

// A timed-out lesson must not leave its target in the next exercise.
function clearTargets(game)
{
    let platforms;
    let i;

    platforms = game.tower.platforms.slice();
    for (i = 0; i < platforms.length; i++)
    {
        if (platforms[i].pickup)
            platforms[i] = { ...platforms[i], pickup: undefined };
    }
    return ({ ...game, tower: { ...game.tower, platforms, enemies: [] } });
}

function respawn(game)
{
    let landing;
    let platforms;
    let i;
    let player;
    let camera_y;
    let events;

    landing = game.tutorial.landing;
    platforms = game.tower.platforms.slice();
    for (i = 0; i < platforms.length; i++)
    {
        if (platforms[i].index !== landing.index || platforms[i].backbone !== landing.backbone)
            continue;
        if (landing.type === 'crumbling' || landing.type === 'vanishing')
            platforms[i] = { ...platforms[i], type: 'solid' };
        break;
    }
    player = {
        x: platformX(landing, game.tick * game.params.rules.step) + landing.width / 2,
        y: landing.y, vx: 0, vy: 0, boostLeft: 0,
    };
    camera_y = Math.max(game.cameraY, player.y - game.params.rules.groundScreenFraction * game.viewHeight);
    events = [...game.events, { type: 'tutorial_respawn' }];
    return ({
        ...game, state: 'running', deadTicks: 0, events, player, cameraY: camera_y,
        deathCause: null, deathHistory: createDeathHistory(player.y, game.tick),
        tower: { ...game.tower, platforms }, dash: null, trail: [], kick: null, warning: 0, danger: 0,
        previous: { x: player.x, y: player.y, cameraY: camera_y },
    });
}

export function updateTutorial(game, input, reset_practice)
{
    let lesson;
    let actions;
    let action;
    let events;

    if (game.state === 'dead')
        game = respawn(game);
    ({ lesson, actions } = stepTutorial(game.tutorial.lesson, game, game.events, input));
    events = game.events.slice();
    for (action of actions)
    {
        if (action.type === 'spawnPickup')
        {
            game = reset_practice(game);
            game = placePickup(game, action.kind, action.floorsAhead);
        }
        else
            events.push(action);
    }
    if (lesson.beat === 'success' && lesson.pickup && game.tutorial.lesson.beat === 'practice')
        game = clearTargets(game);
    game = recoverItems(game, lesson);
    return ({ ...game, tutorial: { ...game.tutorial, lesson }, events, danger: 0, warning: 0 });
}
