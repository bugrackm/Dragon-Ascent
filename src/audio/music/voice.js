import { hold } from '../graph.js';
import { frequency } from './theory.js';
import { BEAT_SECONDS } from './score.js';
import { patchFor } from './instruments.js';

function envelope(gain, patch, level, start, length, end)
{
    let peak, sustain, i;

    peak = start + Math.min(patch.attack, length * 0.48);
    gain.value = 0;
    gain.setValueAtTime(0, start);
    gain.linearRampToValueAtTime(level, peak);
    if (patch.noise === 'bandpass')
    {
        for (i = 1; i <= 2; i++)
        {
            gain.linearRampToValueAtTime(0.05 * level, peak + i * 0.014 - 0.002);
            gain.linearRampToValueAtTime(level, peak + i * 0.014);
        }
    }
    else if (patch.ratio)
    {
        sustain = Math.min(length, 0.65);
        gain.exponentialRampToValueAtTime(0.26 * level, start + sustain);
    }
    else if (!patch.duration)
    {
        sustain = Math.max(peak, Math.min(start + length * 0.88, end - patch.release));
        gain.linearRampToValueAtTime(0.8 * level, sustain);
        gain.linearRampToValueAtTime(0, end);
        return;
    }
    gain.exponentialRampToValueAtTime(level * 0.001, end);
}

function tone(voice, wave, hz, detune = 0)
{
    let osc;

    osc = voice.context.createOscillator();
    osc.type = wave;
    osc.frequency.value = hz;
    osc.detune.value = detune;
    voice.sources.push(osc);
    return (osc);
}

function filtered(voice, signal, type, hz, q)
{
    let filter;

    filter = voice.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    voice.nodes.push(filter);
    signal.connect(filter);
    return (filter);
}

function scale(voice, signal, level)
{
    let gain;

    gain = voice.context.createGain();
    gain.gain.value = level;
    voice.nodes.push(gain);
    signal.connect(gain);
    return (gain);
}

function modulate(voice, carrier, patch, hz)
{
    let modulator, depth, rate, at;

    if (patch.ratio)
    {
        rate = patch.ratio * hz;
        modulator = tone(voice, 'sine', rate);
        depth = scale(voice, modulator, 0);
        depth.gain.setValueAtTime(patch.index * rate, voice.start);
        depth.gain.exponentialRampToValueAtTime(0.01, voice.start + patch.decay);
        depth.connect(carrier.frequency);
    }
    if (patch.vibrato)
    {
        at = voice.start + (patch.delay ?? 0.1);
        depth = scale(voice, tone(voice, 'sine', 5), 0);
        depth.gain.setValueAtTime(0, at);
        depth.gain.linearRampToValueAtTime(patch.vibrato, at + 0.09);
        depth.connect(carrier.detune);
    }
}

function sample(voice, buffer, loop)
{
    let source;

    source = voice.context.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    voice.sources.push(source);
    return (source);
}

function build(voice, instrument, patch, hz, get_buffer)
{
    let signal, carrier, second, breath, output;

    output = voice.amp;
    if (instrument === 'pluck')
    {
        sample(voice, get_buffer('pluck', hz), false).connect(output);
        return;
    }
    if (patch.noise)
    {
        signal = sample(voice, get_buffer('noise'), true);
        filtered(voice, signal, patch.noise, patch.cutoff, 0.85).connect(output);
        return;
    }
    if (patch.sweep)
    {
        signal = tone(voice, 'sine', patch.sweep[0]);
        signal.frequency.setValueAtTime(patch.sweep[0], voice.start);
        signal.frequency.exponentialRampToValueAtTime(patch.sweep[1], voice.start + 0.09);
        signal.connect(output);
        return;
    }
    carrier = tone(voice, patch.wave, hz, -(patch.detune ?? 0) / 2);
    modulate(voice, carrier, patch, hz);
    if (patch.formants)
    {
        for (const formant of patch.formants)
            filtered(voice, carrier, 'bandpass', formant, 4).connect(output);
        return;
    }
    if (patch.cutoff)
        output = filtered(voice, carrier, 'lowpass', patch.cutoff, 0.3);
    else
        carrier.connect(output);
    if (patch.second)
    {
        second = tone(voice, patch.second, hz, patch.detune / 2);
        scale(voice, second, patch.blend).connect(output);
    }
    if (patch.cutoff)
        output.connect(voice.amp);
    if (patch.breath)
    {
        breath = sample(voice, get_buffer('noise'), true);
        scale(voice, filtered(voice, breath, 'bandpass', 2400, 1.3), patch.breath).connect(output);
    }
}

function dispose(voice)
{
    for (const source of voice.sources)
        source.disconnect();
    for (const node of voice.nodes)
        node.disconnect();
}

export function stopVoice(voice, now)
{
    let end;

    end = Math.min(voice.end, now + 0.015);
    if (voice.start > now)
        end = now;
    else
    {
        hold(voice.amp.gain, now);
        voice.amp.gain.linearRampToValueAtTime(0, end);
    }
    for (const source of voice.sources)
        source.stop(end);
    voice.end = end;
}

export function startVoice(context, output, get_buffer, zone, start, layer, instrument, midi, beats, velocity, pan)
{
    let patch, length, end, amp, voice, panner;

    patch = patchFor(instrument, zone);
    length = beats * BEAT_SECONDS;
    end = start + (patch.duration ?? length + patch.release);
    // The centre voice rings across the downbeat. Release the outer pair
    // inside the bar so the following triad never needs a fifth pad voice.
    if (layer === 'pad' && pan !== 0)
        end = start + length;
    amp = context.createGain();
    voice = { context, start, end, amp, layer, sources: [], nodes: [amp] };
    envelope(amp.gain, patch, patch.gain * velocity, start, length, end);
    build(voice, instrument, patch, frequency(midi), get_buffer);
    if (pan && context.createStereoPanner)
    {
        panner = context.createStereoPanner();
        panner.pan.value = pan;
        voice.nodes.push(panner);
        amp.connect(panner);
        panner.connect(output);
    }
    else
        amp.connect(output);
    voice.sources[0].onended = () => dispose(voice);
    for (const source of voice.sources)
    {
        source.start(start);
        source.stop(end);
    }
    return (voice);
}
