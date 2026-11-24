const MAX_AGE = 200;
const MIN_RISE = 40;
const VERTICAL_RATIO = 1.5;

export function sampleFlick(previous, point) {
  const samples = previous?.samples ?? [];
  const last = samples.at(-1);
  // A long upward stroke stays consumed until the finger reverses or pauses.
  if (previous?.locked && point.y <= last.y && point.time - last.time <= MAX_AGE) {
    return { use: false, locked: true, samples: [point] };
  }
  const recent = samples.filter((sample) => point.time - sample.time <= MAX_AGE);
  const use = recent.some((sample) => {
    const rise = sample.y - point.y;
    return rise >= MIN_RISE && rise >= VERTICAL_RATIO * Math.abs(point.x - sample.x);
  });
  return { use, locked: use, samples: use ? [point] : [...recent, point] };
}
