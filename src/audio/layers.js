export function limit(value, min, max, fallback = min)
{
    if (!Number.isFinite(value))
        return (fallback);
    return (Math.min(max, Math.max(min, value)));
}

export function lowpass(f0, f1 = f0, q = 0.8)
{
    return ({ type: 'lowpass', f0, f1, q });
}

export function bandpass(f0, f1 = f0, q = 0.8)
{
    return ({ type: 'bandpass', f0, f1, q });
}

export function highpass(f0)
{
    return ({ type: 'highpass', f0, f1: f0, q: 0.8 });
}

export function tone(wave, f0, f1, dur, gain, options)
{
    return ({ kind: 'tone', wave, f0, f1, start: 0, dur, gain, ...options });
}

export function noise(filter, dur, gain, options)
{
    return ({ kind: 'noise', filter, start: 0, dur, gain, ...options });
}

export function bell(hz, start, dur, gain, ratio = 3.5, index = 0.45)
{
    return (tone('sine', hz, hz, dur, gain, { start, attack: 0.004, hold: 0.014, fm: { ratio, index } }));
}

export function pluck(hz, start, dur, gain)
{
    return ({ kind: 'pluck', hz, rate: 1, start, dur, gain, attack: 0.003, hold: dur * 0.7 });
}
