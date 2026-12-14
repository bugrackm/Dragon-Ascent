const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function midiOf(name)
{
    let match, midi;

    match = /^([A-G])([#b]?)(-?\d+)$/.exec(name);
    if (!match)
        throw new RangeError('Unknown note ' + name);
    midi = (Number(match[3]) + 1) * 12 + SEMITONES[match[1]];
    if (match[2] === '#')
        midi++;
    if (match[2] === 'b')
        midi--;
    if (midi < 0 || midi > 127)
        throw new RangeError('Note out of range ' + name);
    return (midi);
}

export function frequency(midi)
{
    return (440 * 2 ** ((midi - 69) / 12));
}
