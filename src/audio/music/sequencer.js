import { arrangement } from './arrangement.js';
import { playBossStep } from './boss.js';
import { ARPEGGIO, BAR_BEATS, CHORDS, SCORE } from './score.js';

function bass(chord, style, step, emit)
{
    if (style === 'drive')
        emit('bass', 'bass', chord.bass[0], 0.5, step % 2 ? 0.6 : 0.78, 0);
    else if (style === 'whole' && step === 0)
        emit('bass', 'bass', chord.bass[0], 4, 0.72, 0);
    else if (style === 'fifths' && step % 4 === 0)
        emit('bass', 'bass', chord.bass[step / 4], 2, 0.74, 0);
}

function drums(parts, step, emit)
{
    let hit;

    if (parts.drums === 'both' && step % 4 === 0)
        emit('kick', 'kick', 36, 0.5, 0.82, 0);
    if (parts.drums)
        emit('hat', 'hat', 42, 0.25, step % 2 ? 0.52 : 0.72, 0.26);
    hit = step === 0 || step === 3 || step === 4 || step === 6;
    if (parts.danger)
    {
        emit('danger', 'bass', 45, 0.24, step % 2 ? 0.48 : 0.66, -0.08);
        if (hit)
            emit('danger', 'tom', 41, 0.5, 0.75, -0.16);
        if (step === 2 || step === 6)
            emit('danger', 'clap', 39, 0.25, 0.66, 0.15);
    }
    if (parts.fill && (!parts.danger || !hit))
        emit('fill', 'tom', 41, 0.5, 0.45 + 0.07 * step, 0.18);
}

// Stream directly to the patch builder during playback.
export function playStep(beat, parts, emit)
{
    let index, bar, chord, step, sparse, shift, i, note;

    if (parts.zone === 'boss')
    {
        playBossStep(beat, parts, emit);
        return;
    }
    index = Math.floor(beat / BAR_BEATS) % SCORE.length;
    bar = SCORE[index];
    chord = CHORDS[bar.chord];
    step = beat % BAR_BEATS * 2;
    sparse = parts.zone === 'space';
    shift = parts.zone === 'storm' ? -12 : 0;
    if (step === 0)
    {
        for (i = 0; i < chord.pad.length; i++)
            emit('pad', parts.pad, chord.pad[i], 4, 0.6, (i - 1) * 0.36);
    }
    bass(chord, parts.bass, step, emit);
    if (parts.arp && (!sparse || index % 2 === 0))
        emit('arp', parts.arp, chord.tones[ARPEGGIO[step]], 0.5, 0.4, 0.32);
    for (i = 0; i < bar.melody.length; i++)
    {
        note = bar.melody[i];
        if (note.beat * 2 === step && note.midi !== null && (!sparse || step === 0))
            emit('melody', parts.melody, note.midi + shift, note.beats, 0.88, -0.08);
    }
    if (parts.counter && step % 4 === 0)
    {
        note = bar.counter[step / 4];
        emit('counter', parts.counter, note.midi, note.beats, 0.44, -0.26);
    }
    drums(parts, step, emit);
}

export function notesBetween(beat_from, beat_to, state)
{
    let events, parts, beat;

    events = [];
    parts = arrangement(state);
    function emit(layer, instrument, midi, beats, velocity, pan)
    {
        events.push({ beat, layer, instrument, midi, beats, velocity, pan });
    }
    for (beat = Math.ceil(beat_from / parts.step) * parts.step; beat < beat_to; beat += parts.step)
        playStep(beat, parts, emit);
    return (events);
}
