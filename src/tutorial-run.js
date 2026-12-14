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

function placeFlyer(game, action)
{
    let floor;
    let enemy;
    let tower;

    floor = ahead(game, action.floorsAhead);
    tower = game.tower;
    enemy = {
        kind: action.kind, floor, y: -(floor - 0.5) * game.params.floorGap,
        phase: 0, speed: game.params.rules.flyerSpeed[0],
    };
    return ({ ...game, tower: { ...tower, enemies: [...tower.enemies, enemy] } });
}

// A big jump can skip an item, and a player can spend a relic before its lesson.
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
        if (platform.index >= game.takeoff.floor && platform.y <= game.cameraY + game.viewHeight)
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
    let step;

    step = lesson.step;
    if (step === 'boost' || step === 'magnet' || step === 'dash')
        return (ensurePickup(game, step));
    if (step === 'claws' || step === 'use_wings')
        game = ensurePickup(game, 'wings');
    if (step === 'claws' || (step === 'fire' && lesson.fireFloor == null))
        game = ensurePickup(game, 'fire');
    return (game);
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

export function retryEmber(game)
{
    let next;
    let lesson;

    next = respawn({ ...game, events: [] });
    lesson = { ...game.tutorial.lesson, start: game.tick, floor: game.floor };
    next.tutorial = { ...game.tutorial, lesson };
    next.events.push({ type: 'say', key: 'tut.ember', hints: [] });
    return (next);
}

export function updateTutorial(game, skip)
{
    let tutorial;
    let lesson;
    let actions;
    let action;
    let events;
    let speed;

    tutorial = game.tutorial;
    if (game.state === 'dead' && !tutorial.awake)
        game = respawn(game);
    ({ lesson, actions } = stepTutorial(tutorial.lesson, game, game.events, skip));
    events = game.events.slice();
    for (action of actions)
    {
        if (action.type === 'spawnPickup')
            game = placePickup(game, action.kind, action.floorsAhead);
        else if (action.type === 'spawnEnemy')
            game = placeFlyer(game, action);
        else if (action.type === 'wakeEmber')
        {
            speed = game.params.scroll0;
            tutorial = { ...tutorial, awake: true };
            game = { ...game, scroll: { ...game.scroll, speed, target: speed } };
        }
        else
            events.push(action);
    }
    game = recoverItems(game, lesson);
    if (!tutorial.awake)
        game = { ...game, danger: 0, warning: 0 };
    return ({ ...game, tutorial: { ...tutorial, lesson }, events });
}
