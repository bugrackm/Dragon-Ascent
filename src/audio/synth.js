import { saturationCurve } from './buffers.js';

const SILENT = 0.0001;
const TAIL = 0.015;

const SATURATION = saturationCurve(1.65);

function sweep(param, from, to, start, end, bend) {
  param.setValueAtTime(from, start);
  if (bend) param.exponentialRampToValueAtTime(bend.hz, start + bend.at);
  if (bend || from !== to) param.exponentialRampToValueAtTime(to, end);
}

function addPulse(samples, rate, at, attack, decay, height) {
  const start = Math.max(0, Math.floor(at * rate));
  const end = Math.min(samples.length, Math.ceil((at + attack + decay) * rate));
  for (let index = start; index < end; index++) {
    const elapsed = index / rate - at;
    const envelope = elapsed < attack ? elapsed / attack : 1 - (elapsed - attack) / decay;
    samples[index] = Math.max(samples[index], height * Math.max(0, envelope));
  }
}

export function rhythmBuffer(context, rhythm, gain, rng)
{
  let rate, duration, buffer, samples, at;

  rate = context.sampleRate;
  duration = rhythm.type === 'heartbeat' ? 60 / rhythm.bpm : 2;
  buffer = context.createBuffer(1, Math.ceil(duration * rate), rate);
  samples = buffer.getChannelData(0);

  if (rhythm.type === 'heartbeat')
  {
    if (rhythm.click)
    {
      addPulse(samples, rate, 0, 0.004, 0.052, gain);
      addPulse(samples, rate, rhythm.secondBeat, 0.003, 0.039, gain * 0.72);
    }
    else
    {
      addPulse(samples, rate, 0, 0.018, 0.095, gain);
      addPulse(samples, rate, rhythm.secondBeat, 0.015, 0.075, gain * 0.72);
    }
  }
  else if (rhythm.type === 'crackle')
  {
    at = rhythm.minInterval + rng() * (rhythm.maxInterval - rhythm.minInterval);
    while (at < duration - 0.015)
    {
      addPulse(samples, rate, at, 0.0015, 0.007 + 0.006 * rng(), gain * (0.55 + 0.45 * rng()));
      at += rhythm.minInterval + rng() * (rhythm.maxInterval - rhythm.minInterval);
    }
  }
  return (buffer);
}

function addModulator(context, node, layer, carrier, spec, start, end)
{
  let modulator, depth, hz;

  modulator = node(context.createOscillator());
  depth = node(context.createGain());
  hz = spec.f0 * spec.fm.ratio;
  sweep(modulator.frequency, hz, spec.f1 * spec.fm.ratio, start, end);
  depth.gain.setValueAtTime(hz * spec.fm.index, start);
  depth.gain.exponentialRampToValueAtTime(0.01, end);
  modulator.connect(depth);
  depth.connect(carrier.frequency);
  layer.sources.push({ source: modulator });
}

function createSource(context, layer, spec, get_buffer, rng)
{
  let source, offset, duration;
  const { node, start, end } = layer;

  if (spec.kind === 'tone')
  {
    source = node(context.createOscillator());
    source.type = spec.wave;
    source.detune.value = spec.detune ?? 0;
    sweep(source.frequency, spec.f0, spec.f1, start, end, spec.pitchDip);
    if (spec.fm)
      addModulator(context, node, layer, source, spec, start, end);
  }
  else
  {
    source = node(context.createBufferSource());
    source.buffer = get_buffer(spec.kind, spec.hz);
    if (spec.kind === 'pluck')
      source.playbackRate.value = spec.rate;
    else
    {
      source.loop = !spec.once;
      duration = source.buffer.duration;
      if (spec.once)
        duration = Math.max(0, duration - spec.dur);
      offset = rng() * duration;
    }
  }
  layer.sources.push({ source, offset });
  return (source);
}

function connectLayer(context, layer, spec, source, amp)
{
  let signal, filter, cutoff, nyquist, peak, shaper, pan;
  const { node, start, end } = layer;

  signal = source;
  if (spec.filter)
  {
    filter = node(context.createBiquadFilter());
    filter.type = spec.filter.type;
    filter.Q.value = spec.filter.q;
    cutoff = filter.frequency;
    nyquist = context.sampleRate / 2;
    peak = spec.filter.peak;
    if (peak)
      peak = { at: peak.at, hz: Math.min(peak.hz, nyquist) };
    sweep(cutoff, Math.min(spec.filter.f0, nyquist), Math.min(spec.filter.f1, nyquist), start, end, peak);
    signal.connect(filter);
    signal = filter;
  }
  if (spec.saturate)
  {
    shaper = node(context.createWaveShaper());
    shaper.curve = SATURATION;
    shaper.oversample = '2x';
    signal.connect(shaper);
    signal = shaper;
  }
  if (spec.pan && context.createStereoPanner)
  {
    pan = node(context.createStereoPanner());
    pan.pan.value = spec.pan;
    signal.connect(pan);
    signal = pan;
  }
  signal.connect(amp);
  return (cutoff);
}

function modulate(context, layer, spec, source, amp, cutoff, rng)
{
  let oscillator, depth, target, modulation, offset;
  const { node } = layer;

  if (spec.lfo)
  {
    oscillator = node(context.createOscillator());
    depth = node(context.createGain());
    oscillator.type = 'triangle';
    oscillator.frequency.value = spec.lfo.rate;
    depth.gain.value = spec.lfo.depth;
    oscillator.connect(depth);
    target = source.detune;
    if (spec.lfo.target === 'cutoff')
      target = cutoff;
    else if (spec.lfo.target === 'gain')
      target = amp.gain;
    depth.connect(target);
    layer.sources.push({ source: oscillator });
  }
  if (spec.rhythm)
  {
    modulation = node(context.createBufferSource());
    modulation.buffer = rhythmBuffer(context, spec.rhythm, spec.gain, rng);
    modulation.loop = true;
    modulation.connect(amp.gain);
    // Both layers of the heartbeat must start in phase.
    offset = spec.rhythm.type === 'heartbeat' ? 0 : rng() * modulation.buffer.duration;
    layer.sources.push({ source: modulation, offset });
  }
}

function envelope(amp, spec, start, end)
{
  let peak_at;

  peak_at = start + (spec.attack ?? (spec.kind === 'tone' ? 0.005 : 0.004));
  // A source can start a sample before a fractional-frame automation event.
  amp.gain.value = SILENT;
  amp.gain.setValueAtTime(SILENT, start);
  if (spec.linear)
    amp.gain.linearRampToValueAtTime(spec.gain, peak_at);
  else
    amp.gain.exponentialRampToValueAtTime(spec.gain, peak_at);
  if (spec.hold)
    amp.gain.setValueAtTime(spec.gain, peak_at + spec.hold);
  if (spec.linear)
    amp.gain.linearRampToValueAtTime(SILENT, end);
  else
    amp.gain.exponentialRampToValueAtTime(SILENT, end);
}

function startLayer(layer)
{
  for (const entry of layer.sources)
  {
    if (entry.offset === undefined)
      entry.source.start(layer.start);
    else
      entry.source.start(layer.start, entry.offset);
    if (Number.isFinite(layer.stopAt))
      entry.source.stop(layer.stopAt);
  }
}

export function createSynthVoice(context, output, onEnd, send)
{
  const gain = context.createGain();
  const live = new Set();

  function release(layer) {
    if (!live.delete(layer)) return;
    for (const node of layer.nodes) node.disconnect();
    if (live.size === 0) {
      gain.disconnect();
      onEnd();
    }
  }

  function stopSource(source, when) {
    // A group can also be cleaned up after a partial start failure.
    try { source.stop(when); } catch {}
  }

  function add(spec, now, loop, get_buffer, rng)
  {
    let start, end, layer, amp, source, cutoff, sustained;

    start = now + spec.start;
    end = start + spec.dur;
    sustained = loop && !spec.once;
    layer = {
      start, end, nodes: [], sources: [],
      stopAt: sustained ? Infinity : end + TAIL,
      node(value)
      {
        layer.nodes.push(value);
        return (value);
      },
    };
    live.add(layer);
    amp = layer.node(context.createGain());
    source = createSource(context, layer, spec, get_buffer, rng);
    cutoff = connectLayer(context, layer, spec, source, amp);
    modulate(context, layer, spec, source, amp, cutoff, rng);
    if (sustained)
      amp.gain.value = spec.rhythm ? 0 : spec.gain;
    else
      envelope(amp, spec, start, end);
    amp.connect(gain);
    source.onended = () => release(layer);
  }

  function start(layers, now, loop, get_buffer, rng, level = 1)
  {
    gain.gain.value = loop ? 0 : level;
    gain.connect(output);
    if (send)
      gain.connect(send);
    for (const spec of layers)
      add(spec, now, loop, get_buffer, rng);
    for (const layer of live)
      startLayer(layer);
  }

  function stop(when) {
    for (const layer of live) {
      layer.stopAt = Math.min(layer.stopAt, when);
      for (const { source } of layer.sources) stopSource(source, layer.stopAt);
    }
  }

  function dispose(now) {
    stop(now);
    for (const layer of live) release(layer);
    gain.disconnect();
  }

  return { gain: gain.gain, start, stop, dispose };
}
