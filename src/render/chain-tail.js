const TURN_TIME = 0.17;
const POSE_TIME = 0.05;

export function createTail()
{
    return ({ x: 0, y: 0, time: 0, seed: null, side: 0, height: 0 });
}

function tailHeight(game, frame)
{
    // The tail rises above the feet when the dragon pitches into a dive.
    if (frame.startsWith('fall'))
        return (0.34);
    if (game.params.dragonStage < 2 && frame.startsWith('rise'))
        return (0.29);
    if (game.params.dragonStage === 0 && (frame.startsWith('flap') || frame === 'soar'))
        return (0.03);
    return (0.16);
}

// Where the wake leaves the dragon, relative to its feet. The sprite flips at once, but the tail
// sweeps under the body to its new side, so the wake bends around a turn instead of jumping.
export function stepTail(tail, game, pose, placement, time)
{
    let dt;
    let height;
    let side;
    let back;
    let lift;
    let cos;
    let sin;

    height = tailHeight(game, pose.frame);
    dt = time - tail.time;
    if (tail.seed !== game.seed || dt < 0 || dt > 0.1)
    {
        tail.seed = game.seed;
        tail.side = pose.facing;
        tail.height = height;
    }
    else
    {
        if (tail.side < pose.facing)
            tail.side = Math.min(pose.facing, tail.side + 2 * dt / TURN_TIME);
        else
            tail.side = Math.max(pose.facing, tail.side - 2 * dt / TURN_TIME);
        tail.height += (height - tail.height) * (1 - Math.exp(-dt / POSE_TIME));
    }
    tail.time = time;
    side = Math.sin(tail.side * Math.PI / 2);
    back = placement.x * 0.76 * pose.scale_x;
    lift = placement.x * tail.height * pose.scale_y;
    cos = Math.cos(pose.tilt);
    sin = Math.sin(pose.tilt);
    tail.x = side * (back * cos - lift * sin);
    tail.y = back * sin + lift * cos;
    return (tail);
}
