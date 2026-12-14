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
    let when, elapsed, previous, queued, fill_bar, request, peak, seconds;

    seconds = BEAT_SECONDS;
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
            when, layer, instrument, midi, (beats - elapsed) * seconds, velocity, pan);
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
        position = Math.max(0, (now - origin) / seconds);
        paused = true;
        prune(now, -Infinity);
        mixer.pause(now);
    }

    function resume(at = context.currentTime)
    {
        if (!paused)
            return;
        origin = at - position * seconds;
        next = Math.floor(position / BAR_BEATS) * BAR_BEATS;
        if (position >= parts?.endAt)
            next = parts.endAt;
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

    function towerRequest(state, now, beat, bar)
    {
        let danger, changed;

        danger = gate(inRun(state) ? state.danger ?? 0 : null, beat * seconds);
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
            prune(now, origin + next * seconds);
            queued = null;
        }
    }

    function switchScore(state, now)
    {
        let boss;
        let restart;

        boss = state.mode === 'boss';
        restart = boss !== (request.mode === 'boss');
        if (boss && (state.warden !== request.warden || state.audition !== request.audition
            || (parts?.result && state.state === 'running')))
            restart = true;
        if (!restart)
            return;
        prune(now, -Infinity);
        origin = Math.max(origin, now);
        position = 0;
        next = 0;
        queued = null;
        fill_bar = -1;
        gate = createDangerGate();
        request = { mode: state.mode, warden: state.warden, audition: state.audition };
        parts = arrangement(state);
        seconds = 60 / parts.bpm;
        if (boss)
            mixer.change(parts, origin);
        else
            parts = null;
    }

    function bossRequest(state, beat, bar, now)
    {
        let boundary;

        if (parts.result || parts.audition)
            return;
        if (state.state === 'victory' || state.state === 'defeat')
        {
            boundary = Math.floor(beat) + 1;
            parts.result = state.state;
            parts.endAt = boundary;
        }
        else if (state.phase === 2 && parts.fillAt === Infinity)
        {
            boundary = bar + BAR_BEATS;
            parts.fillAt = boundary;
        }
        else
            return;
        if (next > boundary)
        {
            next = boundary;
            prune(now, origin + next * seconds);
        }
    }

    function update(state, until_beat)
    {
        let now, beat, limit, bar, boss;

        if (paused)
            return;
        now = context.currentTime;
        switchScore(state, now);
        beat = Math.max(0, (now - origin) / seconds);
        bar = Math.floor(beat / BAR_BEATS) * BAR_BEATS;
        mixer.setDead(state.state === 'dead', now);
        boss = state.mode === 'boss';
        if (boss)
        {
            bossRequest(state, beat, bar, now);
            if (beat >= parts.endAt)
                bar = parts.endAt;
        }
        else
            towerRequest(state, now, beat, bar);
        if (next < bar)
            next = bar;
        limit = until_beat ?? beat + LOOK_AHEAD / seconds;
        while (next < limit)
        {
            when = Math.max(now, origin + next * seconds);
            elapsed = Math.max(0, beat - next);
            if (elapsed < 0.04)
                elapsed = 0;
            prune(when - LOOK_AHEAD);
            if (boss && next === parts.endAt)
                prune(when, -Infinity);
            if (!boss && next % BAR_BEATS === 0)
                beginBar(now);
            playStep(next, parts, emit);
            next += parts.step;
        }
    }

    function stop()
    {
        pause();
        mixer.setDead(false, context.currentTime);
        parts = null;
        request = {};
        seconds = BEAT_SECONDS;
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
            return (Math.max(0, (context.currentTime - origin) / seconds));
        },
        get peakVoices()
        {
            return (peak);
        },
    });
}
