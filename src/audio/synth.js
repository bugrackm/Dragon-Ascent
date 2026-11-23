const SILENT = 0.0001;
const TAIL = 0.015;

export function whiteNoise(context, rng) {
  const buffer = context.createBuffer(1, 2 * context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = 2 * rng() - 1;
  return buffer;
}

// The modulation signal leaves a low bed between short, irregular bursts.
export function fireBursts(context, rng) {
  const buffer = context.createBuffer(1, 2 * context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  const rate = context.sampleRate;
  samples.fill(-0.92);
  for (let i = 0; i < samples.length; i += Math.ceil(rate * (0.018 + 0.036 * rng()))) {
    const width = Math.min(Math.ceil(rate * (0.006 + 0.01 * rng())), samples.length - 1 - i);
    const height = 0.35 + 0.57 * rng();
    for (let j = 0; j < width; j++) {
      const phase = j / width;
      samples[i + j] += height * Math.min(phase / 0.14, (1 - phase) / 0.86);
    }
  }
  return buffer;
}

function sweep(param, from, to, start, end, dip) {
  param.setValueAtTime(from, start);
  if (dip) param.exponentialRampToValueAtTime(dip.hz, start + dip.at);
  if (dip || from !== to) param.exponentialRampToValueAtTime(to, end);
}

export function createSynthVoice(context, output, onEnd) {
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

  function add(spec, now, loop, getBuffer, rng) {
    const layer = { nodes: [], sources: [] };
    live.add(layer);
    function node(value) {
      layer.nodes.push(value);
      return value;
    }

    const start = now + spec.start;
    const end = start + spec.dur;
    layer.stopAt = loop ? Infinity : end + TAIL;
    const amp = node(context.createGain());
    const isTone = spec.kind === 'tone';
    const source = node(isTone ? context.createOscillator() : context.createBufferSource());
    let offset;
    if (isTone) {
      source.type = spec.wave;
      source.detune.value = spec.detune ?? 0;
      sweep(source.frequency, spec.f0, spec.f1, start, end, spec.pitchDip);
    } else {
      source.buffer = getBuffer('noise');
      // Wrap at the buffer boundary so even long effects get a full tail.
      source.loop = true;
      offset = rng() * source.buffer.duration;
    }
    layer.sources.push({ source, offset });

    let cutoff;
    if (spec.filter) {
      const filter = node(context.createBiquadFilter());
      filter.type = spec.filter.type;
      filter.Q.value = spec.filter.q;
      cutoff = filter.frequency;
      const nyquist = context.sampleRate / 2;
      sweep(cutoff, Math.min(spec.filter.f0, nyquist), Math.min(spec.filter.f1, nyquist), start, end);
      source.connect(filter);
      filter.connect(amp);
    } else {
      source.connect(amp);
    }

    if (spec.lfo) {
      const oscillator = node(context.createOscillator());
      const depth = node(context.createGain());
      oscillator.type = 'triangle';
      oscillator.frequency.value = spec.lfo.rate;
      depth.gain.value = spec.lfo.depth;
      oscillator.connect(depth);
      depth.connect(spec.lfo.target === 'cutoff' ? cutoff : source.detune);
      layer.sources.push({ source: oscillator });
    }

    if (spec.crackle) {
      const modulation = node(context.createBufferSource());
      const depth = node(context.createGain());
      modulation.buffer = getBuffer('fire');
      modulation.loop = true;
      depth.gain.value = spec.gain;
      modulation.connect(depth);
      depth.connect(amp.gain);
      layer.sources.push({ source: modulation, offset: rng() * modulation.buffer.duration });
    }

    if (loop) {
      amp.gain.value = spec.gain;
    } else {
      const peakAt = start + (spec.attack ?? (isTone ? 0.005 : 0.004));
      amp.gain.setValueAtTime(SILENT, start);
      amp.gain.exponentialRampToValueAtTime(spec.gain, peakAt);
      if (spec.hold) amp.gain.setValueAtTime(spec.gain, peakAt + spec.hold);
      amp.gain.exponentialRampToValueAtTime(SILENT, end);
    }
    amp.connect(gain);

    source.onended = () => release(layer);
    layer.start = () => {
      for (const { source, offset } of layer.sources) {
        if (offset === undefined) source.start(start);
        else source.start(start, offset);
        if (!loop) source.stop(layer.stopAt);
      }
    };
  }

  function start(layers, now, loop, getBuffer, rng) {
    gain.gain.value = loop ? 0 : 1;
    gain.connect(output);
    for (const spec of layers) add(spec, now, loop, getBuffer, rng);
    for (const layer of live) layer.start();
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
