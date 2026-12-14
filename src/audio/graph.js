import { impulseResponse } from './buffers.js';

export const DEFAULT_VOLUMES = Object.freeze({ master: 0.8, sfx: 0.9, music: 0.7 });

// The compressor can overshoot on short attacks. Round just the top of the waveform.
function peakCeiling(context)
{
    const knee = 0.76;
    const ceiling = 0.83;
    let node, curve, width;
    let i, x, bend;

    node = context.createWaveShaper();
    curve = new Float32Array(2049);
    width = 2 * (ceiling - knee);
    for (i = 0; i < curve.length; i++)
    {
        x = 2 * i / (curve.length - 1) - 1;
        bend = Math.min(width, Math.max(0, Math.abs(x) - knee));
        curve[i] = Math.sign(x) * (Math.min(Math.abs(x), knee) + bend - bend * bend / (2 * width));
    }
    node.curve = curve;
    node.oversample = '4x';
    return (node);
}

function createReverb(context, output)
{
    let reverb, channels, buffer;

    channels = impulseResponse(context.sampleRate, 1, 317);
    buffer = context.createBuffer(2, channels[0].length, context.sampleRate);
    buffer.getChannelData(0).set(channels[0]);
    buffer.getChannelData(1).set(channels[1]);
    reverb = context.createConvolver();
    reverb.normalize = false;
    reverb.buffer = buffer;
    reverb.connect(output);
    return (reverb);
}

export function hold(param, now)
{
    let current;

    if (typeof param.cancelAndHoldAtTime === 'function')
        param.cancelAndHoldAtTime(now);
    else
    {
        current = param.value;
        param.cancelScheduledValues(now);
        param.setValueAtTime(current, now);
    }
}

export function ramp(param, value, now, duration)
{
    hold(param, now);
    param.linearRampToValueAtTime(value, now + duration);
}

function createSend(context, output)
{
    let sends;

    sends = new Map();
    return (function send(amount)
    {
        let bus;

        if (!amount)
            return (null);
        if (!sends.has(amount))
        {
            bus = context.createGain();
            bus.gain.value = amount;
            bus.connect(output);
            sends.set(amount, bus);
        }
        return (sends.get(amount));
    });
}

function musicPath(context, volume)
{
    let input, duck, filter;

    input = context.createGain();
    duck = context.createGain();
    filter = context.createBiquadFilter();
    input.gain.value = volume;
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(20000, context.sampleRate / 2);
    filter.Q.value = 0.8;
    input.connect(duck);
    duck.connect(filter);
    return ({ input, duck, filter });
}

export function createGraph(context, volumes = DEFAULT_VOLUMES, muted = false, limited = true)
{
    let master, sfx, dry, wet, limiter, ceiling, reverb, sfx_send;

    master = context.createGain();
    sfx = context.createGain();
    dry = musicPath(context, volumes.music);
    master.gain.value = muted ? 0 : volumes.master;
    sfx.gain.value = volumes.sfx;
    sfx.connect(master);
    dry.filter.connect(master);
    if (limited)
    {
        limiter = context.createDynamicsCompressor();
        ceiling = peakCeiling(context);
        limiter.threshold.value = -8;
        limiter.knee.value = 4;
        limiter.ratio.value = 20;
        limiter.attack.value = 0.002;
        limiter.release.value = 0.2;
        master.connect(limiter);
        limiter.connect(ceiling);
        ceiling.connect(context.destination);
    }
    else
        master.connect(context.destination);
    // Apply each bus's controls before the shared room sums the two sends.
    reverb = createReverb(context, master);
    sfx_send = context.createGain();
    sfx_send.gain.value = volumes.sfx;
    sfx_send.connect(reverb);
    wet = musicPath(context, volumes.music);
    wet.filter.connect(reverb);
    return ({
        master, sfx, music: dry.input, musicDuck: dry.duck, musicFilter: dry.filter,
        sends: { sfx: sfx_send, music: wet.input }, wetDuck: wet.duck, wetFilter: wet.filter,
        send: createSend(context, sfx_send),
    });
}
