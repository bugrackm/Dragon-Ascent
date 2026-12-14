function param(value = 1)
{
    let events;

    events = [];
    function record(type)
    {
        return (function (...args)
        {
            events.push([type, ...args]);
        });
    }
    return ({
        value, events,
        cancelAndHoldAtTime: record('hold'),
        setValueAtTime: record('set'),
        linearRampToValueAtTime: record('linear'),
        exponentialRampToValueAtTime: record('exponential'),
        setTargetAtTime: record('target'),
    });
}

function node(nodes, kind, properties)
{
    let result;

    result = {
        kind, outputs: [], ...properties,
        connect(to)
        {
            this.outputs.push(to);
        },
        disconnect()
        {
            this.outputs.length = 0;
        },
    };
    nodes.push(result);
    return (result);
}

function source(mock, kind, properties)
{
    return (node(mock.nodes, kind, {
        ...properties,
        start(...args)
        {
            this.started = args;
            mock.calls.push('start');
        },
        stop(at)
        {
            this.stopped = at;
        },
        end()
        {
            this.onended?.();
        },
    }));
}

function audioContext(mock)
{
    return (class
    {
        state = 'suspended';
        currentTime = 2;
        sampleRate = 48000;
        destination = { kind: 'destination' };

        constructor()
        {
            mock.calls.push('construct');
            mock.contexts.push(this);
        }
        async resume()
        {
            mock.calls.push('resume');
            this.state = 'running';
        }
        async suspend()
        {
            mock.calls.push('suspend');
            this.state = 'suspended';
        }
        createConvolver()
        {
            return (node(mock.nodes, 'convolver'));
        }
        createStereoPanner()
        {
            return (node(mock.nodes, 'pan', { pan: param(0) }));
        }
        createWaveShaper()
        {
            return (node(mock.nodes, 'shaper'));
        }
        createGain()
        {
            return (node(mock.nodes, 'gain', { gain: param() }));
        }
        createBiquadFilter()
        {
            return (node(mock.nodes, 'filter', { frequency: param(), Q: param() }));
        }
        createDynamicsCompressor()
        {
            return (node(mock.nodes, 'compressor', {
                threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
            }));
        }
        createOscillator()
        {
            return (source(mock, 'oscillator', { frequency: param(), detune: param(0) }));
        }
        createBufferSource()
        {
            return (source(mock, 'buffer', { playbackRate: param() }));
        }
        createBuffer(channels, length, rate)
        {
            let samples, buffer, i;

            samples = [];
            for (i = 0; i < channels; i++)
                samples.push(new Float32Array(length));
            buffer = {
                channels, length, rate, duration: length / rate,
                getChannelData(index)
                {
                    return (samples[index]);
                },
            };
            mock.buffers.push(buffer);
            return (buffer);
        }
    });
}

export function mockBrowser(t, audio_name = 'AudioContext')
{
    let doc, mock, was;

    doc = new EventTarget();
    doc.hidden = false;
    mock = { doc, calls: [], contexts: [], nodes: [], buffers: [], gesture };
    was = new Map();
    for (const key of ['document', 'AudioContext', 'webkitAudioContext'])
    {
        was.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
        delete globalThis[key];
    }
    globalThis.document = doc;
    if (audio_name)
        globalThis[audio_name] = audioContext(mock);
    t.after(() =>
    {
        for (const [key, descriptor] of was)
        {
            if (descriptor)
                Object.defineProperty(globalThis, key, descriptor);
            else
                delete globalThis[key];
        }
    });

    function gesture(type = 'keydown', trusted = true)
    {
        let event;

        event = new Event(type);
        Object.defineProperty(event, 'isTrusted', { value: trusted });
        doc.dispatchEvent(event);
    }

    return (mock);
}
