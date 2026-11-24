const SILENT = 0.0001;
const TAIL = 0.015;

export function whiteNoise(context, rng) {
  const buffer = context.createBuffer(1, 2 * context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = 2 * rng() - 1;
  return buffer;
}

function sweep(param, from, to, start, end, bend) {
  param.setValueAtTime(from, start);
  if (bend) param.exponentialRampToValueAtTime(bend.hz, start + bend.at);
  if (bend || from !== to) param.exponentialRampToValueAtTime(to, end);
}

function addPulse(samples, rate, at, attack, decay, height, pitchSamples, pitch) {
  const start = Math.max(0, Math.floor(at * rate));
  const end = Math.min(samples.length, Math.ceil((at + attack + decay) * rate));
  for (let index = start; index < end; index++) {
    const elapsed = index / rate - at;
    const envelope = elapsed < attack ? elapsed / attack : 1 - (elapsed - attack) / decay;
    samples[index] = Math.max(samples[index], height * Math.max(0, envelope));
    if (pitchSamples) pitchSamples[index] = pitch;
  }
}

function rhythmBuffers(context, rhythm, gain, rng) {
  const rate = context.sampleRate;
  let duration = 2;
  if (rhythm.type === 'heartbeat') duration = 60 / rhythm.bpm;
  if (rhythm.type === 'wing') duration = rhythm.interval * 10;
  const buffer = context.createBuffer(1, Math.ceil(duration * rate), rate);
  const samples = buffer.getChannelData(0);
  let pitchBuffer;

  if (rhythm.type === 'heartbeat') {
    addPulse(samples, rate, 0, 0.018, 0.095, gain);
    addPulse(samples, rate, rhythm.secondBeat, 0.015, 0.075, gain * 0.72);
  } else if (rhythm.type === 'wing') {
    pitchBuffer = context.createBuffer(1, samples.length, rate);
    const pitch = pitchBuffer.getChannelData(0);
    for (let beat = 0; beat < 10; beat++) {
      const jitter = (rng() * 2 - 1) * rhythm.timingJitter;
      const pitchJitter = (rng() * 2 - 1) * rhythm.pitchJitter;
      addPulse(samples, rate, beat * rhythm.interval + jitter, 0.032, 0.13, gain,
        pitch, pitchJitter);
    }
  } else if (rhythm.type === 'crackle') {
    let at = rhythm.minInterval + rng() * (rhythm.maxInterval - rhythm.minInterval);
    while (at < duration) {
      addPulse(samples, rate, at, 0.0015, 0.007 + 0.006 * rng(), gain * (0.55 + 0.45 * rng()));
      at += rhythm.minInterval + rng() * (rhythm.maxInterval - rhythm.minInterval);
    }
  }
  return { gain: buffer, pitch: pitchBuffer };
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
    const sustained = loop && !spec.once;
    layer.stopAt = sustained ? Infinity : end + TAIL;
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
      source.loop = !spec.once;
      offset = rng() * (spec.once ? Math.max(0, source.buffer.duration - spec.dur)
        : source.buffer.duration);
    }
    layer.sources.push({ source, offset });

    let cutoff;
    if (spec.filter) {
      const filter = node(context.createBiquadFilter());
      filter.type = spec.filter.type;
      filter.Q.value = spec.filter.q;
      cutoff = filter.frequency;
      const nyquist = context.sampleRate / 2;
      sweep(cutoff, Math.min(spec.filter.f0, nyquist), Math.min(spec.filter.f1, nyquist), start, end,
        spec.filter.peak && { at: spec.filter.peak.at, hz: Math.min(spec.filter.peak.hz, nyquist) });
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
      const target = spec.lfo.target === 'cutoff' ? cutoff
        : spec.lfo.target === 'gain' ? amp.gain : source.detune;
      depth.connect(target);
      layer.sources.push({ source: oscillator });
    }

    if (spec.rhythm) {
      const buffers = rhythmBuffers(context, spec.rhythm, spec.gain, rng);
      const modulation = node(context.createBufferSource());
      const modulationOffset = rng() * buffers.gain.duration;
      modulation.buffer = buffers.gain;
      modulation.loop = true;
      modulation.connect(amp.gain);
      layer.sources.push({ source: modulation, offset: modulationOffset });
      if (buffers.pitch && cutoff) {
        const pitch = node(context.createBufferSource());
        pitch.buffer = buffers.pitch;
        pitch.loop = true;
        pitch.connect(cutoff);
        layer.sources.push({ source: pitch, offset: modulationOffset });
      }
    }

    if (sustained) {
      amp.gain.value = spec.rhythm ? 0 : spec.gain;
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
        if (!sustained) source.stop(layer.stopAt);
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
