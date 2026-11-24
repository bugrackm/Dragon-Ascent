const MAX_AGE = 200;
const MIN_RISE = 40;
// Sideways needs a longer, faster stroke than up: a thumb sliding across the
// middle to steer must not fire a dash.
const MIN_RUN = 60;
const AXIS_RATIO = 1.5;

function gestureBetween(sample, point)
{
  let rise;
  let run;

  rise = sample.y - point.y;
  run = point.x - sample.x;
  if (rise >= MIN_RISE && rise >= AXIS_RATIO * Math.abs(run))
    return ('up');
  if (Math.abs(run) >= MIN_RUN && Math.abs(run) >= AXIS_RATIO * Math.abs(rise))
  {
    if (run < 0)
      return ('left');
    return ('right');
  }
  return (null);
}

// A long stroke stays consumed until the finger reverses or pauses.
function stillGoing(gesture, last, point)
{
  if (point.time - last.time > MAX_AGE)
    return (false);
  if (gesture === 'up')
    return (point.y <= last.y);
  if (gesture === 'left')
    return (point.x <= last.x);
  return (point.x >= last.x);
}

function swipeDirection(gesture)
{
  if (gesture === 'left')
    return (-1);
  if (gesture === 'right')
    return (1);
  return (0);
}

export function sampleFlick(previous, point)
{
  let samples;
  let recent;
  let gesture;
  let i;

  samples = [];
  if (previous)
    samples = previous.samples;
  if (previous && previous.locked && stillGoing(previous.locked, samples[samples.length - 1], point))
    return ({ use: false, swipe: 0, locked: previous.locked, samples: [point] });
  recent = [];
  gesture = null;
  for (i = 0; i < samples.length; i++)
  {
    if (point.time - samples[i].time <= MAX_AGE)
    {
      recent.push(samples[i]);
      if (!gesture)
        gesture = gestureBetween(samples[i], point);
    }
  }
  if (!gesture)
  {
    recent.push(point);
    return ({ use: false, swipe: 0, locked: false, samples: recent });
  }
  return ({ use: gesture === 'up', swipe: swipeDirection(gesture), locked: gesture, samples: [point] });
}
