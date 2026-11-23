const A_NATURAL_MINOR = [0, 2, 3, 5, 7, 8, 10];
const A_MINOR_PENTATONIC = [0, 3, 5, 7, 10];

function frequency(intervals, degree) {
  const octave = Math.floor(degree / intervals.length);
  const step = degree - octave * intervals.length;
  return 440 * 2 ** (octave + intervals[step] / 12);
}

// Degrees are zero-based at A4 and can extend below it.
export const minor = (degree) => frequency(A_NATURAL_MINOR, degree);
export const pentatonic = (degree) => frequency(A_MINOR_PENTATONIC, degree);
