export const FLIGHT_CONTROLS = Object.freeze(['stick', 'drag']);

const DEAD_ZONE = 0.14;
// Past this many radii the base trails the thumb, so turning back never has to cross a long empty stretch.
const LEASH = 1.3;

export function stickVector(dx, dy, radius)
{
    let length;
    let strength;

    length = Math.hypot(dx, dy);
    strength = Math.min(1, (length / radius - DEAD_ZONE) / (1 - DEAD_ZONE));
    if (!(strength > 0))
        return ({ x: 0, y: 0 });
    return ({ x: dx / length * strength, y: dy / length * strength });
}

export function leashOrigin(origin, point, radius)
{
    let dx;
    let dy;
    let length;
    let pull;

    dx = point.x - origin.x;
    dy = point.y - origin.y;
    length = Math.hypot(dx, dy);
    if (length <= radius * LEASH)
        return (origin);
    pull = 1 - radius * LEASH / length;
    return ({ x: origin.x + dx * pull, y: origin.y + dy * pull });
}
