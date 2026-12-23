import { nextRandom } from '../rng.js';

function launchShard(root, label, duration, angle, distance, particles)
{
    let x;
    let y;
    let shard;
    let flight;

    x = Math.cos(angle) * distance;
    y = Math.sin(angle) * distance * 0.7;
    shard = root.createElement('i');
    shard.className = 'record-shard';
    shard.setAttribute('aria-hidden', 'true');
    label.append(shard);
    flight = shard.animate([
        { transform: 'scale(.4)', opacity: 0 },
        { opacity: 1, offset: 0.14 },
        { transform: 'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'rad) scale(.6)', opacity: 0 },
    ], { duration, easing: 'ease-out' });
    particles.set(flight, shard);
    flight.onfinish = () =>
    {
        shard.remove();
        particles.delete(flight);
    };
}

export function stamp(root, label, motion, seed, small = false)
{
    let size;
    let count;
    let particles;
    let impact;
    let i;
    let angle;
    let distance;

    function random()
    {
        let next;

        next = nextRandom(seed);
        seed = next.state;
        return (next.value);
    }

    size = small ? 1.3 : 1.7;
    count = small ? 8 : 14;
    particles = new Map();
    impact = label.animate([
        { transform: 'rotate(-9deg) scale(' + size + ')', opacity: 0 },
        { transform: 'rotate(2deg) scale(.93)', opacity: 1, offset: 0.58 },
        { transform: 'rotate(0) scale(1)', opacity: 1 },
    ], { duration: motion.stamp, easing: 'ease-out' });
    for (i = 0; i < count; i++)
    {
        angle = (i + random() * 0.65) * Math.PI * 2 / count;
        distance = (small ? 47 : 96) * (0.8 + random() * 0.5);
        launchShard(root, label, motion.burst, angle, distance, particles);
    }
    return (function cancel()
    {
        let flight;
        let shard;

        impact.cancel();
        for ([flight, shard] of particles)
        {
            flight.cancel();
            shard.remove();
        }
        particles.clear();
    });
}
