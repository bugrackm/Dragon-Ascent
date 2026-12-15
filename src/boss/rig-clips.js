// Angles are clockwise degrees. Offsets use the original painting's pixels.
function joint(angle, y = 0, scale_y = 1, x = 0)
{
    return ({ angle, x, y, scale_y });
}

function key(time, ease, body, left, right)
{
    if (typeof body === 'number')
        body = joint(body);
    if (typeof left === 'number')
        left = joint(left);
    if (typeof right === 'number')
        right = joint(right);
    return ({ time, ease, parts: [left, right, body] });
}

export const IDLE = {
    meander: [
        key(0, 'smooth', 0, joint(6, -12), joint(6, 12)),
        key(1.2, 'smooth', joint(0, 0, 1.02), joint(-6, 12), joint(-6, -12)),
        key(2.4, 'smooth', 0, joint(6, -12), joint(6, 12)),
    ],
    sailwing: [
        key(0, 'smooth', joint(-3, 6), -24, 24),
        key(0.4, 'smooth', joint(0, -15), -10, 10),
        key(0.8, 'smooth', joint(3, -6), 4, -4),
        key(1.2, 'smooth', joint(0, 15), -10, 10),
        key(1.6, 'smooth', joint(-3, 6), -24, 24),
    ],
    thunderanvil: [
        key(0, 'smooth', joint(-1, 9), -5, -20),
        key(0.55, 'smooth', joint(0, -9), 4, -8),
        key(1.1, 'smooth', joint(1, 9), 13, -20),
        key(1.65, 'smooth', joint(0, -9), 4, -32),
        key(2.2, 'smooth', joint(-1, 9), -5, -20),
    ],
};

// Negative times span the whole warning. Zero is always the launch tick.
// Empty endpoints blend from and back into the moving idle pose.
function attack(strike, hold, end, keys)
{
    keys.unshift({ time: -1 });
    keys.push({ time: end, ease: 'out' });
    return ({ strike, hold, end, keys });
}

export const ATTACKS = {
    fist: attack(0.15, 0.35, 0.85, [
        key(-0.76, 'smooth', joint(2, 13), -9, -12),
        key(-0.12, 'out', -5, 110, -18),
        key(0, 'hold', -5, 110, -18),
        key(0.15, 'in', joint(5, 22), joint(-10, 44, 1, -34), -38),
        key(0.35, 'hold', joint(5, 22), joint(-10, 44, 1, -34), -38),
    ]),
    rock: attack(0.12, 0.27, 0.75, [
        key(-0.82, 'smooth', joint(0, 18, 0.98), -6, 6),
        key(-0.14, 'out', joint(0, -11, 1.02), 107, -107),
        key(0, 'hold', joint(0, -11, 1.02), 107, -107),
        key(0.12, 'in', joint(0, 35, 0.96), joint(-7, 36, 1, -24), joint(7, 36, 1, 24)),
        key(0.27, 'hold', joint(0, 35, 0.96), joint(-7, 36, 1, -24), joint(7, 36, 1, 24)),
    ]),
    ember: attack(0.1, 0.26, 0.74, [
        key(-0.15, 'smooth', joint(-6, -16, 1.02), 52, -52),
        key(0, 'hold', joint(-6, -16, 1.02), 52, -52),
        key(0.1, 'out', joint(5, 40, 0.97), 12, -12),
        key(0.26, 'hold', joint(5, 40, 0.97), 12, -12),
    ]),
    wind: attack(0.14, 0.32, 0.82, [
        key(-0.75, 'smooth', joint(3, 12), 61, -61),
        key(-0.5, 'in', joint(5, -21), -25, 25),
        key(-0.12, 'out', joint(7, 12), 71, -71),
        key(0, 'hold', joint(7, 12), 71, -71),
        key(0.14, 'in', joint(10, -24), -29, 29),
        key(0.32, 'hold', joint(10, -24), -29, 29),
    ]),
    chain: attack(0.13, 0.34, 0.92, [
        key(-0.18, 'smooth', -11, -43, -38),
        key(0, 'hold', -11, -43, -38),
        key(0.13, 'in', joint(9, -16), 72, 12),
        key(0.34, 'hold', joint(9, -16), 72, 12),
    ]),
    spiral: attack(0.18, 1.95, 2.45, [
        key(-0.2, 'out', -10, 56, -56),
        key(0, 'hold', -10, 56, -56),
        key(0.18, 'out', -8, 69, -69),
        key(0.95, 'smooth', 10, 58, -58),
        key(1.95, 'smooth', -10, 66, -66),
    ]),
    lightning: attack(0.09, 0.15, 0.25, [
        key(-0.8, 'smooth', joint(-2, 16), -6, -20),
        key(-0.12, 'out', joint(4, 26, 0.97), joint(105, 25), -46),
        key(0, 'hold', joint(4, 26, 0.97), joint(105, 25), -46),
        key(0.09, 'in', joint(-4, 25, 0.97), -9, -18),
        key(0.15, 'hold', joint(-4, 25, 0.97), -9, -18),
    ]),
    gear: attack(0.14, 0.31, 0.78, [
        key(-0.18, 'out', 4, 12, -113),
        key(0, 'hold', 4, 12, -113),
        key(0.14, 'in', joint(-4, 26), 28, joint(0, 32, 1, 36)),
        key(0.31, 'hold', joint(-4, 26), 28, joint(0, 32, 1, 36)),
    ]),
    bolt: attack(0.08, 0.2, 0.58, [
        key(-0.68, 'out', 0, 14, joint(0, 17, 1, 72)),
        key(0, 'hold', 0, 14, joint(0, 17, 1, 72)),
        key(0.08, 'out', joint(3, -14), 20, joint(-22, -8, 1, 60)),
        key(0.2, 'hold', joint(3, -14), 20, joint(-22, -8, 1, 60)),
    ]),
};

export const HURT = [
    key(0, 'smooth', 0, 0, 0),
    key(0.04, 'out', joint(-1.5, -12), 5, -5),
    key(0.16, 'smooth', 0, 0, 0),
];

export const ROAR = [
    key(0, 'smooth', 0, 0, 0),
    key(0.1, 'in', joint(0, 24, 0.97), -10, 10),
    key(0.26, 'out', joint(-2, -23, 1.04), 36, -36),
    key(0.39, 'smooth', joint(2, -19, 1.03), 31, -31),
    key(0.6, 'smooth', 0, 0, 0),
];

export const ENDS = {
    victory: [
        { time: 0 },
        key(0.14, 'out', joint(-6, -24), 38, -38),
        key(0.55, 'in', joint(12, 82, 0.94), -8, 8),
        key(0.72, 'out', joint(9, 68, 0.96), 0, 0),
    ],
    defeat: [
        { time: 0 },
        key(0.16, 'in', joint(0, 19), 0, 0),
        key(0.52, 'out', joint(0, -11, 1.02), 80, -80),
        key(0.72, 'smooth', joint(0, -5, 1.01), 68, -68),
    ],
};
