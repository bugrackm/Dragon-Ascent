import { createBufferBank } from '../buffers.js';
import { randomSource } from '../variants.js';
import { arrangement, createDangerGate, inRun } from './arrangement.js';
import { createMixer } from './mixer.js';
import { BAR_BEATS, BEAT_SECONDS } from './score.js';
import { playStep } from './sequencer.js';
import { startVoice, stopVoice } from './voice.js';

export const VOICE_LIMIT = 24;
const LOOK_AHEAD = 0.25;

export function createMusicPlayer(context, graph)
{
    let mixer, get_buffer, gate, voices, origin, position, paused, next, parts;
    let when, elapsed, previous, queued, fill_bar, request, peak;

    mixer = createMixer(context, graph);
    get_buffer = createBufferBank(context, randomSource(1234));
    gate = createDangerGate();
    voices = [];
    request = {};
    paused = true;
    position = 0;
    peak = 0;
    fill_bar = -1;

    function emit(layer, instrument, midi, beats, velocity, pan)
    {
        let count, pads, voice, i;

        if (elapsed > 0 && (beats <= elapsed || beats <= 0.5))
            return;
        count = 0;
        pads = 0;
        for (i = 0; i < voices.length; i++)
        {
            voice = voices[i];
            if (voice.end <= when + 1e-8)
                continue;
            count++;
            if (voice.layer === 'pad')
                pads++;
        }
        if (count >= VOICE_LIMIT || (layer === 'pad' && pads >= 4))
            return;
        voice = startVoice(context, mixer.inputs[layer], get_buffer, parts.zone,
            when, layer, instrument, midi, beats - elapsed, velocity, pan);
        voices.push(voice);
        peak = Math.max(peak, count + 1);
    }

    function prune(now, cancel_from = Infinity)
    {
        let voice, i, live;

        live = 0;
        for (i = 0; i < voices.length; i++)
        {
            voice = voices[i];
            if (voice.end <= now)
                continue;
            if (voice.start >= cancel_from)
                stopVoice(voice, now);
            else
                voices[live++] = voice;
        }
        voices.length = live;
    }

    function pause()
    {
        let now;

        if (paused)
            return;
        now = context.currentTime;
        position = Math.max(0, (now - origin) / BEAT_SECONDS);
        paused = true;
        prune(now, -Infinity);
        mixer.pause(now);
    }

    function resume(at = context.currentTime)
    {
        if (!paused)
            return;
        origin = at - position * BEAT_SECONDS;
        next = Math.floor(position / BAR_BEATS) * BAR_BEATS;
        paused = false;
        queued = null;
    }

    function beginBar(now)
    {
        let next_parts;

        request.fill = next === fill_bar;
        next_parts = arrangement(request);
        previous = parts;
        parts = next_parts;
        mixer.change(parts, when, previous);
        // Keep pulsing through the release, even when the gate just closed.
        if (previous?.danger && !previous.releasing && !parts.danger && inRun(request))
            parts = { ...parts, danger: true, releasing: true };
        if (when > now)
            queued = next;
    }

    function update(state, until_beat)
    {
        let now, beat, danger, changed, limit, bar;

        if (paused)
            return;
        now = context.currentTime;
        beat = Math.max(0, (now - origin) / BEAT_SECONDS);
        bar = Math.floor(beat / BAR_BEATS) * BAR_BEATS;
        mixer.setDead(state.state === 'dead', now);
        danger = gate(inRun(state) ? state.danger ?? 0 : null, beat * BEAT_SECONDS);
        changed = request.zone !== state.zone || request.lap !== state.lap || request.mode !== state.mode
            || request.state !== state.state || request.danger !== danger || state.fill;
        request.zone = state.zone;
        request.lap = state.lap;
        request.mode = state.mode;
        request.state = state.state;
        request.danger = danger;
        if (state.fill)
            fill_bar = bar + BAR_BEATS;
        if (queued !== null && queued <= beat)
            queued = null;
        // A change inside the look-ahead must still catch the imminent downbeat.
        if (queued !== null && changed)
        {
            next = queued;
            parts = previous;
            prune(now, origin + next * BEAT_SECONDS);
            queued = null;
        }
        if (next < bar)
            next = bar;
        limit = until_beat ?? beat + LOOK_AHEAD / BEAT_SECONDS;
        while (next < limit)
        {
            when = Math.max(now, origin + next * BEAT_SECONDS);
            elapsed = Math.max(0, beat - next);
            if (elapsed < 0.04)
                elapsed = 0;
            prune(when - LOOK_AHEAD);
            if (next % BAR_BEATS === 0)
                beginBar(now);
            playStep(next, parts, emit);
            next += 0.5;
        }
    }

    function stop()
    {
        pause();
        mixer.setDead(false, context.currentTime);
        parts = null;
        position = 0;
        gate = createDangerGate();
        fill_bar = -1;
    }

    return ({
        update, pause, resume, stop,
        get beat()
        {
            if (paused)
                return (position);
            return (Math.max(0, (context.currentTime - origin) / BEAT_SECONDS));
        },
        get peakVoices()
        {
            return (peak);
        },
    });
}
