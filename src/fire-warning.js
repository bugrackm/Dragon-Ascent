import { clamp } from './params.js';

export function deathLineAt(camera_y, view_height)
{
    return (camera_y + view_height);
}

export function dangerAt(player_top, death_line, view_height)
{
    return (clamp(1 - (death_line - player_top) / (view_height / 2), 0, 1));
}

export function distanceWarning(danger, rules)
{
    return (Math.max(0, (danger - rules.fireWarningDanger) / (1 - rules.fireWarningDanger)));
}

export function stepFireWarning(game, player_top, death_line, danger, dt)
{
    const rules = game.params.rules;
    let distance;
    let previous_distance;
    let closing_speed;
    let time;
    let progress;
    let fallback;

    distance = death_line - player_top;
    previous_distance = deathLineAt(game.cameraY, game.viewHeight) - (game.player.y - rules.playerHeight);
    // The gap change includes both player motion and the camera's actual rise.
    closing_speed = (previous_distance - distance) / dt;
    fallback = distanceWarning(danger, rules);
    if (closing_speed <= 0)
        return (fallback);
    time = distance / closing_speed;
    progress = clamp((rules.fireWarningStartTime - time) / (rules.fireWarningStartTime - rules.fireWarningFullTime), 0, 1);
    return (Math.max(fallback, progress * progress * (3 - 2 * progress)));
}
