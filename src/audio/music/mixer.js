import { hold, ramp } from '../graph.js';
import { SENDS } from './instruments.js';
import { BAR_BEATS } from './score.js';

const LAYERS = ['pad', 'bass', 'arp', 'melody', 'counter', 'kick', 'hat', 'danger', 'fill'];
const TRIM = 0.89;

function level(name, parts)
{
    if (name === 'pad' && parts.zone === 'valley')
        return (0.6);
    if (name === 'pad' && parts.zone === 'space')
        return (0.32);
    if (name === 'arp' && parts.zone === 'clouds')
        return (0.56);
    if (name === 'kick')
        return (Number(parts.drums === 'both'));
    if (name === 'hat')
        return (Number(Boolean(parts.drums)));
    return (Number(Boolean(parts[name])));
}

function transition(param, from, target, at, duration)
{
    // Anchor the ramp on the downbeat, including a replacement queued late.
    hold(param, at);
    param.setValueAtTime(from, at);
    if (from !== target)
        param.linearRampToValueAtTime(target, at + duration);
}

function sweep(filter, dead, now, duration, rate)
{
    let cutoff, target;

    cutoff = filter.frequency;
    target = dead ? 500 : Math.min(20000, rate / 2);
    hold(cutoff, now);
    cutoff.exponentialRampToValueAtTime(target, now + duration);
}

export function createMixer(context, graph)
{
    let inputs, dry, wet, depth, oscillator, tremolo, send, signal, dead;
    let banks, active, bank, i;

    dead = false;
    inputs = {};
    dry = context.createGain();
    wet = context.createGain();
    dry.gain.value = TRIM;
    wet.gain.value = TRIM;
    dry.connect(graph.music);
    wet.connect(graph.sends.music);
    depth = context.createGain();
    depth.gain.value = 0;
    tremolo = context.createGain();
    depth.connect(tremolo.gain);
    for (const name of LAYERS)
    {
        signal = context.createGain();
        inputs[name] = signal;
        if (name === 'pad')
        {
            signal.connect(tremolo);
            signal = tremolo;
        }
        signal.connect(dry);
        if (SENDS[name])
        {
            send = context.createGain();
            send.gain.value = SENDS[name];
            signal.connect(send);
            send.connect(wet);
        }
    }

    banks = [];
    active = 0;
    for (i = 0; i < 2; i++)
    {
        bank = { zone: null, inputs: {} };
        for (const name of LAYERS)
        {
            signal = context.createGain();
            signal.gain.value = 0;
            signal.connect(inputs[name]);
            bank.inputs[name] = signal;
        }
        banks.push(bank);
    }

    function crossfade(zone, previous_zone, at)
    {
        let target, from, index;

        index = active;
        if (banks[index].zone !== zone)
        {
            index = 1 - index;
            if (banks[index].zone !== zone && banks[index].zone === previous_zone)
                index = 1 - index;
        }
        banks[index].zone = zone;
        active = index;
        for (index = 0; index < banks.length; index++)
        {
            target = Number(index === active);
            from = Number(banks[index].zone === previous_zone);
            if (previous_zone === undefined)
                from = target;
            for (const name of LAYERS)
                transition(banks[index].inputs[name].gain, from, target, at, 0.6);
        }
    }

    function change(parts, at, previous)
    {
        let target, duration, from, bar_seconds;

        bar_seconds = 60 / parts.bpm * BAR_BEATS;

        if (!oscillator)
        {
            oscillator = context.createOscillator();
            oscillator.frequency.value = 8;
            oscillator.connect(depth);
            oscillator.start(at);
        }
        crossfade(parts.zone, previous?.zone, at);
        for (const name of LAYERS)
        {
            target = level(name, parts);
            duration = name === 'pad' ? 1.1 : 0.4;
            if (name === 'danger')
                duration = bar_seconds;
            from = previous ? level(name, previous) : target;
            if (name === 'danger' && (!previous || previous.releasing))
                from = 0;
            transition(inputs[name].gain, from, target, at, duration);
        }
        from = previous?.danger && !previous.releasing ? 0.32 : 0;
        transition(depth.gain, from, parts.danger ? 0.32 : 0, at, bar_seconds);
    }

    function setDead(value, now)
    {
        let duration, target;

        if (value === dead)
            return;
        dead = value;
        duration = dead ? 0.6 : 1;
        target = dead ? TRIM * 0.5 : TRIM;
        sweep(graph.musicFilter, dead, now, duration, context.sampleRate);
        sweep(graph.wetFilter, dead, now, duration, context.sampleRate);
        ramp(dry.gain, target, now, duration);
        ramp(wet.gain, target, now, duration);
    }

    function pause(now)
    {
        oscillator?.stop(now);
        oscillator?.disconnect();
        oscillator = null;
        for (const name of LAYERS)
            hold(inputs[name].gain, now);
        hold(depth.gain, now);
    }

    return ({
        change, setDead, pause,
        get inputs()
        {
            return (banks[active].inputs);
        },
    });
}
