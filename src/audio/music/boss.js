import { ARPEGGIO, BAR_BEATS, CHORDS, SCORE } from './score.js';

export const BOSS_SCORE = ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'Dm', 'E'];
export const COLOURS = {
    meander: { melody: 'horn' },
    sailwing: { melody: 'flute', double: 'celesta', lead: 0.70 },
    thunderanvil: { melody: 'metal', double: 'piano' },
};

export function bossArrangement(state)
{
    let colour;

    colour = COLOURS[state.warden] ?? COLOURS.meander;
    return ({
        ...colour, zone: 'boss', bpm: 140, step: 0.25, pad: 'strings', counter: 'choir',
        drums: 'both', bass: 'drive', arp: colour.melody, fill: true,
        audition: state.audition, fillAt: Infinity, endAt: Infinity,
    });
}

function rhythm(step, intense, emit)
{
    if (step % 4 === 0)
        emit('kick', 'kick', 36, 0.5, 0.8, 0);
    if (step === 4 || step === 12)
        emit('hat', 'clap', 39, 0.25, 0.64, -0.1);
    emit('hat', 'hat', 42, 0.25, step % 2 ? 0.32 : 0.46, 0.26);
    if (intense && step % 4 === 2)
        emit('hat', 'openHat', 46, 0.5, 0.5, 0.22);
}

function harmony(chord, intense, emit)
{
    let i;
    let pan;

    for (i = 0; i < chord.pad.length; i++)
    {
        pan = (i - 1) * 0.36;
        emit('pad', 'strings', chord.pad[i], BAR_BEATS, 0.58, pan);
        if (intense)
            emit('counter', 'choir', chord.pad[i], BAR_BEATS, 0.42, -pan);
    }
}

function ending(beat, result, emit)
{
    let i;

    if (beat >= 8)
        return;
    if (result === 'defeat')
    {
        if (beat === 0)
            emit('bass', 'drone', CHORDS.Am.bass[0] - 12, 8, 0.95, 0);
        return;
    }
    if (beat === 0)
    {
        for (i = 0; i < 3; i++)
            emit('pad', 'swell', CHORDS.A.pad[i], 8, 0.88, (i - 1) * 0.36);
    }
    if (beat % 2 === 0)
        emit('melody', 'bell', CHORDS.A.tones[beat / 2], 1, 0.84, 0);
}

export function playBossStep(beat, parts, emit)
{
    let intense;
    let offset;
    let bar;
    let step;
    let chord;
    let note;

    if (beat >= parts.endAt)
    {
        ending(beat - parts.endAt, parts.result, emit);
        return;
    }
    step = beat % BAR_BEATS * 4;
    if (beat >= parts.fillAt && beat < parts.fillAt + BAR_BEATS)
    {
        if (step % 2 === 0 || step > 11)
            emit('fill', 'tom', 41, 0.25, 0.52 + 0.03 * step, 0.2 - step * 0.03);
        return;
    }
    intense = parts.audition === 'B' || beat >= parts.fillAt + BAR_BEATS;
    offset = parts.audition ? 0 : 2 * BAR_BEATS;
    if (beat >= parts.fillAt)
        offset = parts.fillAt + BAR_BEATS;
    bar = Math.floor(Math.max(0, beat - offset) / BAR_BEATS) % BOSS_SCORE.length;
    chord = CHORDS[BOSS_SCORE[bar]];
    rhythm(step, intense, emit);
    if (step % 2 === 0)
        emit('bass', 'bass', chord.bass[0], 0.5, step % 4 ? 0.6 : 0.78, 0);
    if (beat < offset)
        return;
    if (step === 0)
        harmony(chord, intense, emit);
    if (intense && step % 2 === 0)
        emit('arp', parts.arp, chord.tones[ARPEGGIO[step / 2]], 0.5, 0.34, 0.36);
    for (note of SCORE[bar % 4].melody)
    {
        if (note.beat * 4 !== step)
            continue;
        emit('melody', parts.melody, note.midi, note.beats, parts.lead ?? 0.84, -0.08);
        if (parts.double)
            emit('melody', parts.double, note.midi, note.beats, 0.4, 0.12);
    }
}
