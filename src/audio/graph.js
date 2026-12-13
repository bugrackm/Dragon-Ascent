export const DEFAULT_VOLUMES = Object.freeze({ master: 0.8, sfx: 0.9, music: 0.38 });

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

export function createGraph(context, volumes = DEFAULT_VOLUMES, muted = false, limited = true)
{
    let master, sfx, music, music_duck, music_filter, limiter, ceiling;

    master = context.createGain();
    sfx = context.createGain();
    music = context.createGain();
    music_duck = context.createGain();
    music_filter = context.createBiquadFilter();
    master.gain.value = muted ? 0 : volumes.master;
    sfx.gain.value = volumes.sfx;
    music.gain.value = volumes.music;
    music_filter.type = 'lowpass';
    music_filter.frequency.value = Math.min(20000, context.sampleRate / 2);
    music_filter.Q.value = 0.8;
    sfx.connect(master);
    music.connect(music_duck);
    music_duck.connect(music_filter);
    music_filter.connect(master);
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
    return ({ master, sfx, music, musicDuck: music_duck });
}
