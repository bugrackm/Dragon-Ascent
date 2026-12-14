import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrangement, createDangerGate } from '../src/audio/music/arrangement.js';
import { PATCHES } from '../src/audio/music/instruments.js';
import { CHORDS, SCORE } from '../src/audio/music/score.js';
import { notesBetween } from '../src/audio/music/sequencer.js';
import { frequency, midiOf } from '../src/audio/music/theory.js';

function layer(events, name)
{
    let notes;

    notes = [];
    for (const event of events)
    {
        if (event.layer === name)
            notes.push(event);
    }
    return (notes);
}

function pitches(events)
{
    let notes;

    notes = [];
    for (const event of events)
        notes.push(event.midi);
    return (notes);
}

test('the tower loop has sixteen complete bars, including the rest and harmonic minor cadence', () =>
{
    let chords, beats, rest;

    assert.equal(midiOf('A4'), 69);
    assert.equal(frequency(midiOf('A4')), 440);
    assert.equal(midiOf('G#4'), midiOf('Ab4'));
    assert.throws(() => midiOf('H4'), RangeError);
    assert.equal(SCORE.length, 16);
    chords = [];
    rest = 0;
    for (const bar of SCORE)
    {
        chords.push(bar.chord);
        for (const phrase of [bar.melody, bar.counter])
        {
            beats = 0;
            for (const note of phrase)
            {
                assert.equal(note.beat, beats);
                beats += note.beats;
                if (note.midi === null)
                    rest += note.beats;
                else
                    assert.ok(Number.isInteger(note.midi) && frequency(note.midi) > 0);
            }
            assert.equal(beats, 4);
        }
    }
    assert.equal(chords.join(' '), 'Am F C G Am F Dm E F G Em Am Dm G F E');
    assert.equal(rest, 1);
    assert.deepEqual(pitches(SCORE[15].melody), [71, 68, 71]);
    assert.deepEqual(pitches(SCORE[15].counter), [59, 56]);
});

test('pad triads, arpeggio order and bass registers follow every chord', () =>
{
    let events, tones, chord, root, third, fifth, pad, i, bass;

    for (i = 0; i < SCORE.length; i++)
    {
        events = notesBetween(i * 4, i * 4 + 4, { zone: 'clouds' });
        chord = SCORE[i].chord;
        root = midiOf(chord[0] + '4');
        third = root + (chord.endsWith('m') ? 3 : 4);
        fifth = root + 7;
        tones = [root % 12, third % 12, fifth % 12];
        pad = layer(events, 'pad');
        assert.equal(pad.length, 3);
        for (const note of pad)
        {
            assert.ok(tones.includes(note.midi % 12));
            assert.equal(note.beats, 4);
        }
        assert.deepEqual(pitches(layer(events, 'arp')),
            [root, third, fifth, root + 12, fifth, third, root, third]);
        bass = layer(events, 'bass');
        assert.equal(bass[0].midi, root - 24);
        assert.equal(bass[1].midi % 12, fifth % 12);
        assert.equal(bass[1].beat, i * 4 + 2);
        assert.equal(bass[1].beats, 2);
        assert.deepEqual(pitches(bass), CHORDS[chord].bass);
    }
    assert.deepEqual(CHORDS.Am.bass, [45, 40]);
    assert.deepEqual(CHORDS.F.bass, [41, 48]);
});

test('half-open windows partition the same ordered score across multiple wraps', () =>
{
    let state, full, pieces, from, to, i;

    state = { zone: 'nebula', danger: 1, lap: 2 };
    full = notesBetween(0, 130, state);
    pieces = [];
    from = 0;
    i = 0;
    while (from < 130)
    {
        to = Math.min(130, from + [0.031, 0.469, 0.8, 0.499][i % 4]);
        pieces.push(...notesBetween(from, to, state));
        from = to;
        i++;
    }
    assert.deepEqual(pieces, full);
    assert.deepEqual(notesBetween(0, 130, state), full);
    assert.deepEqual(notesBetween(64, 64, state), []);
    assert.deepEqual(pitches(layer(notesBetween(63, 64.1, state), 'melody')), [71, 69]);
    for (const event of full)
    {
        assert.ok(Object.hasOwn(PATCHES, event.instrument));
        assert.ok(event.velocity > 0 && event.velocity <= 1 && Math.abs(event.pan) <= 1);
    }
});

test('regional colours, lap two counterpoint and calm overrides', () =>
{
    let rows, parts, events, calm;

    rows = [
        ['valley', 'strings', 'whole', null, 'flute', null, 'horn'],
        ['clouds', 'pad', 'fifths', 'celesta', 'celesta', null, 'choir'],
        ['sunset', 'strings', 'fifths', 'pluck', 'horn', null, 'horn'],
        ['storm', 'pad', 'drive', 'metal', 'horn', 'both', 'choir'],
        ['night', 'pad', 'fifths', 'piano', 'bell', 'hat', 'choir'],
        ['aurora', 'choir', 'fifths', 'glass', 'flute', null, 'choir'],
        ['space', 'pad', 'whole', 'glass', 'glass', null, 'choir'],
        ['nebula', 'choir', 'drive', 'celesta', 'celesta', 'both', 'choir'],
    ];
    for (const [zone, pad, bass, arp, melody, drums, counter] of rows)
    {
        parts = arrangement({ zone, lap: 1 });
        assert.deepEqual([parts.pad, parts.bass, parts.arp, parts.melody, parts.drums, parts.counter],
            [pad, bass, arp, melody, drums, null]);
        events = notesBetween(0, 4, { zone, lap: 2 });
        assert.equal(layer(events, 'counter')[0].instrument, counter);
        assert.deepEqual(pitches(layer(events, 'counter')), [60, 59]);
        assert.equal(layer(events, 'hat').length, drums ? 8 : 0);
        assert.equal(layer(events, 'kick').length, drums === 'both' ? 2 : 0);
        if (bass === 'drive')
            assert.deepEqual(pitches(layer(events, 'bass')), Array(8).fill(45));
        if (bass === 'whole')
            assert.equal(layer(events, 'bass')[0].beats, 4);
    }
    events = notesBetween(0, 8, { zone: 'space' });
    assert.deepEqual(pitches(layer(events, 'melody')), [69, 72]);
    assert.equal(layer(events, 'arp').length, 8);
    assert.equal(layer(notesBetween(0, 1, { zone: 'storm' }), 'melody')[0].midi, 57);
    for (const mode of ['menu', 'ready', 'tutorial'])
    {
        calm = { zone: 'nebula', danger: 1, lap: 2, fill: true };
        assert.deepEqual(arrangement({ ...calm, mode }), arrangement({ zone: 'valley' }));
        assert.deepEqual(arrangement({ ...calm, state: mode }), arrangement({ zone: 'valley' }));
    }
});

test('danger gates on inclusive thresholds with an uninterrupted low hold', () =>
{
    let gate, events, times;

    gate = createDangerGate();
    assert.equal(gate(0.719, 0), false);
    assert.equal(gate(0.72, 1), true);
    assert.equal(gate(0.48, 2), true);
    assert.equal(gate(0.481, 3.49), true);
    assert.equal(gate(0.48, 4), true);
    assert.equal(gate(0.48, 5.499), true);
    assert.equal(gate(0.48, 5.5), false);
    events = layer(notesBetween(0, 4, { zone: 'nebula', danger: 1 }), 'danger');
    times = { bass: [], clap: [], tom: [] };
    for (const event of events)
        times[event.instrument].push(event.beat);
    assert.deepEqual(times.tom, [0, 1.5, 2, 3]);
    assert.deepEqual(times.bass, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
    assert.deepEqual(times.clap, [1, 3]);
});
