import { midiOf } from './theory.js';

export const TOWER_BPM = 100;
export const BEAT_SECONDS = 60 / TOWER_BPM;
export const BAR_BEATS = 4;
export const ARPEGGIO = [0, 1, 2, 3, 2, 1, 0, 1];

function chord(root, fifth, third, voicing)
{
    let base, pad;

    base = midiOf(root + '4');
    pad = [];
    for (const name of voicing.split(' '))
        pad.push(midiOf(name));
    return ({
        bass: [midiOf(root + '2'), midiOf(fifth)],
        tones: [base, base + third, base + 7, base + 12],
        pad,
    });
}

export const CHORDS = {
    A: chord('A', 'E2', 4, 'A3 C#4 E4'),
    Am: chord('A', 'E2', 3, 'A3 C4 E4'),
    F: chord('F', 'C3', 4, 'A3 C4 F4'),
    C: chord('C', 'G2', 4, 'G3 C4 E4'),
    G: chord('G', 'D3', 4, 'G3 B3 D4'),
    Dm: chord('D', 'A2', 3, 'A3 D4 F4'),
    E: chord('E', 'B2', 4, 'G#3 B3 E4'),
    Em: chord('E', 'B2', 3, 'G3 B3 E4'),
};

function phrase(notes, duration)
{
    let events, beat, name, length, beats, midi;

    events = [];
    beat = 0;
    for (const token of notes.split(' '))
    {
        [name, length] = token.split('/');
        beats = Number(length ?? duration);
        midi = name === 'r' ? null : midiOf(name);
        events.push({ beat, midi, beats });
        beat += beats;
    }
    return (events);
}

function bar(chord_name, melody, counter)
{
    return ({ chord: chord_name, melody: phrase(melody, 1), counter: phrase(counter, 2) });
}

export const SCORE = [
    bar('Am', 'A4 C5 E5/1.5 D5/0.5', 'C4 B3'),
    bar('F', 'C5/2 A4 C5', 'A3 C4'),
    bar('C', 'G4 C5 E5 G5', 'E4 D4'),
    bar('G', 'F5/1.5 E5/0.5 D5/2', 'D4 B3'),
    bar('Am', 'A4 C5 E5/1.5 D5/0.5', 'C4 B3'),
    bar('F', 'C5 D5 E5 F5', 'A3 C4'),
    bar('Dm', 'E5/1.5 D5/0.5 C5 D5', 'F3 A3'),
    bar('E', 'B4/3 r', 'G#3 B3'),
    bar('F', 'A5/2 G5 F5', 'C4 A3'),
    bar('G', 'G5/2 F5 D5', 'B3 D4'),
    bar('Em', 'E5/1.5 G5/0.5 E5 B4', 'B3 G3'),
    bar('Am', 'C5 E5 A5/2', 'A3 E3'),
    bar('Dm', 'F5/1.5 E5/0.5 D5 A4', 'A3 F3'),
    bar('G', 'B4 D5 G5/1.5 F5/0.5', 'B3 D4'),
    bar('F', 'E5 C5 A4 C5', 'C4 A3'),
    bar('E', 'B4/2 G#4 B4', 'B3 G#3'),
];
