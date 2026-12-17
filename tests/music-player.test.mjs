import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAudioBridge } from '../src/audio-bridge.js';
import { createAudioEngine } from '../src/audio/engine.js';
import { createGraph } from '../src/audio/graph.js';
import { createMixer } from '../src/audio/music/mixer.js';
import { arrangement } from '../src/audio/music/arrangement.js';
import { createMusicPlayer, VOICE_LIMIT } from '../src/audio/music/player.js';
import { SENDS } from '../src/audio/music/instruments.js';
import { ZONES } from '../src/audio/music/arrangement.js';
import { parseParams } from '../src/params.js';
import { mockBrowser } from './audio-context.mjs';

function setup(t)
{
    let mock, context, graph, player;

    mock = mockBrowser(t);
    context = new globalThis.AudioContext();
    context.currentTime = 0;
    graph = createGraph(context);
    player = createMusicPlayer(context, graph);
    player.resume();
    return ({ mock, context, graph, player });
}

function countSweeps(mock, hz, from, until)
{
    let count;

    count = 0;
    for (const node of mock.nodes)
    {
        if (node.frequency?.value !== hz || !node.started || node.stopped <= node.started[0])
            continue;
        if (node.started[0] >= from && node.started[0] < until)
            count++;
    }
    return (count);
}

test('look-ahead starts and stops sources on the audio clock and releases each voice', (t) =>
{
    let mock, context, player, state, count, kick, next_hat;

    ({ mock, context, player } = setup(t));
    state = { zone: 'storm', state: 'running' };
    player.update(state);
    count = mock.nodes.length;
    context.currentTime = 0.04;
    player.update(state);
    assert.equal(mock.nodes.length, count);
    context.currentTime = 0.06;
    player.update(state);
    for (const node of mock.nodes)
    {
        if (node.frequency?.value === 120)
            kick = node;
        if (node.kind === 'buffer' && node.started[0] === 0.3)
            next_hat = node;
    }
    assert.deepEqual(kick.started, [0]);
    assert.equal(kick.stopped, 0.29);
    assert.deepEqual(kick.frequency.events.at(-1), ['exponential', 45, 0.09]);
    assert.equal(next_hat.stopped, 0.3 + 0.082);
    next_hat.end();
    assert.equal(next_hat.outputs.length, 0);
    player.stop();
    for (const node of mock.nodes)
    {
        if (node.started)
        {
            assert.ok(node.stopped <= 0.075);
            node.end();
        }
    }
    for (const node of mock.nodes)
    {
        if (node.started)
            assert.equal(node.outputs.length, 0);
    }
});

test('a late zone change replaces the queued downbeat and hurry fills only its next bar', (t) =>
{
    let mock, context, player, state;

    ({ mock, context, player } = setup(t));
    state = { zone: 'valley', state: 'running' };
    player.update(state);
    context.currentTime = 2.2;
    player.update(state);
    state.zone = 'nebula';
    state.fill = true;
    context.currentTime = 2.3;
    player.update(state);
    state.fill = false;
    assert.equal(countSweeps(mock, 120, 0, 2.4), 0);
    assert.equal(countSweeps(mock, 120, 2.4, 2.41), 1);
    for (let frame = 24; frame < 70; frame++)
    {
        context.currentTime = frame / 10;
        player.update(state);
    }
    assert.equal(countSweeps(mock, 180, 0, 2.4), 0);
    assert.equal(countSweeps(mock, 180, 2.4, 4.8), 8);
    assert.equal(countSweeps(mock, 180, 4.8, 7.2), 0);
    assert.equal(countSweeps(mock, 120, 2.4, 7.2), 4);
});

test('pause freezes fractional beats and death and retry sweep both paths without restarting', (t) =>
{
    let mock, context, player, graph, state, before, trim;

    ({ mock, context, player, graph } = setup(t));
    state = { zone: 'valley', state: 'running' };
    player.update(state);
    context.currentTime = 0.75;
    player.pause();
    before = mock.nodes.length;
    context.currentTime = 6;
    player.update(state);
    assert.equal(mock.nodes.length, before);
    assert.equal(player.beat, 1.25);
    player.resume();
    player.update(state);
    assert.equal(player.beat, 1.25);
    assert.equal(graph.musicFilter.frequency.events.length, 0);
    context.currentTime = 6.3;
    state.state = 'dead';
    player.update(state);
    assert.deepEqual(graph.musicFilter.frequency.events.at(-1), ['exponential', 500, 6.3 + 0.6]);
    trim = mock.nodes.find((node) => node.outputs.includes(graph.music));
    assert.deepEqual(trim.gain.events.at(-1), ['linear', trim.gain.value / 2, 6.3 + 0.6]);
    context.currentTime = 7.2;
    state.state = 'running';
    player.update(state);
    assert.ok(Math.abs(player.beat - 3.25) < 1e-10);
    assert.deepEqual(graph.musicFilter.frequency.events.at(-1), ['exponential', 20000, 8.2]);
    assert.deepEqual(graph.musicFilter.frequency.events, graph.wetFilter.frequency.events);
    assert.deepEqual(trim.gain.events.at(-1), ['linear', trim.gain.value, 8.2]);
});

function feedsPad(node)
{
    for (const output of node.outputs ?? [])
    {
        if (output.gain?.value === SENDS.pad || feedsPad(output))
            return (true);
    }
    return (false);
}

test('dense playback through two loops stays within the cap and four simultaneous pad notes', (t) =>
{
    let mock, context, player, zones, state, edges, notes, pads, peak, pad_peak, frame, at, pad;

    ({ mock, context, player } = setup(t));
    zones = Object.keys(ZONES);
    state = { state: 'running', lap: 2, danger: 1 };
    for (frame = 0; frame < 4608; frame++)
    {
        context.currentTime = frame / 60;
        state.zone = zones[Math.floor(frame / 288) % zones.length];
        state.fill = frame % 144 === 60;
        player.update(state);
    }
    edges = [];
    for (const node of mock.nodes)
    {
        if (!node.onended || node.stopped <= node.started[0])
            continue;
        at = node.started[0];
        pad = feedsPad(node);
        edges.push([Math.round(at * 48000), 1, pad]);
        edges.push([Math.round(node.stopped * 48000), -1, pad]);
    }
    edges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    notes = 0;
    pads = 0;
    peak = 0;
    pad_peak = 0;
    for (const [, delta, long] of edges)
    {
        notes += delta;
        if (long)
            pads += delta;
        peak = Math.max(peak, notes);
        pad_peak = Math.max(pad_peak, pads);
    }
    assert.equal(player.peakVoices, peak);
    assert.ok(peak >= 12 && peak <= VOICE_LIMIT);
    assert.equal(pad_peak, 4);
    t.diagnostic('Peak simultaneous notes ' + peak + ', pads ' + pad_peak);
    assert.equal(notes, 0);
});

function bridgeSetup(t, music, muted)
{
    let mock, engine, button, bridge, storage, loops, start_loop;

    mock = mockBrowser(t);
    engine = createAudioEngine();
    button = new EventTarget();
    button.setAttribute = () => {};
    storage = new Map();
    storage.set('dragon-ascent.save', JSON.stringify({ version: 1, settings: { music } }));
    storage.set('dj2-muted', String(muted));
    loops = [];
    start_loop = engine.startLoop;
    engine.startLoop = (name, state) =>
    {
        loops.push(name);
        return (start_loop(name, state));
    };
    bridge = createAudioBridge(button, { engine, storage: { getItem: storage.get.bind(storage) } });
    return ({ mock, engine, button, bridge, loops });
}

test('bridge unlocks once, reads saved music and hands danger back to effects at 5%', async (t) =>
{
    let mock, engine, bridge, loops, game;

    ({ mock, engine, bridge, loops } = bridgeSetup(t, 0.42, false));
    game = { state: 'running', danger: 0.82, cameraY: 0, viewHeight: 720, params: parseParams('?bolge=7') };
    bridge.update({ state: 'ready' }, [], false);
    assert.equal(mock.nodes.length, 0);
    mock.gesture();
    await engine.unlock();
    assert.equal(engine.musicBus.gain.value, 0.42);
    assert.equal(countSweeps(mock, 8, 2, 3), 1);
    bridge.update(game, [], false);
    assert.deepEqual(loops, []);
    engine.context.currentTime = 4.2;
    bridge.update(game, [], false);
    assert.equal(countSweeps(mock, 120, 4.4, 4.5), 1);
    bridge.setMusicVolume(0.05);
    bridge.update(game, [], false);
    assert.deepEqual(loops, ['danger']);
    bridge.setMusicVolume(2);
    bridge.update(game, [], false);
    assert.equal(engine.musicBus.gain.events.at(-1)[1], 1);
    assert.deepEqual(engine.musicBus.gain.events, engine.musicGraph.sends.music.gain.events);
    bridge.setMusicVolume(-1);
    bridge.update(game, [], false);
    assert.deepEqual(loops, ['danger', 'danger']);
});

test('a muted unlock starts no music until unmuted and uses the 50% default', async (t) =>
{
    let mock, engine, button, bridge;

    ({ mock, engine, button, bridge } = bridgeSetup(t, undefined, true));
    mock.gesture();
    await engine.unlock();
    assert.equal(engine.musicBus.gain.value, 0.5);
    assert.equal(countSweeps(mock, 8, 2, 3), 0);
    button.dispatchEvent(new Event('click'));
    bridge.update({ state: 'ready' }, [], false);
    assert.equal(countSweeps(mock, 8, 2, 3), 1);
    bridge.pause();
    bridge.update({ state: 'ready' }, [], true);
    assert.equal(countSweeps(mock, 8, 2, 3), 0);
});

test('instrument colours crossfade on the downbeat and a late replacement keeps the old bank', (t) =>
{
    let context, graph, mixer, valley, clouds, sunset, first, second;

    ({ context, graph } = setup(t));
    mixer = createMixer(context, graph);
    valley = arrangement({ zone: 'valley' });
    clouds = arrangement({ zone: 'clouds' });
    sunset = arrangement({ zone: 'sunset' });
    mixer.change(valley, 0);
    first = mixer.inputs;
    mixer.change(clouds, 2.4, valley);
    second = mixer.inputs;
    assert.notEqual(first, second);
    assert.deepEqual(first.melody.gain.events.at(-1), ['linear', 0, 3]);
    assert.deepEqual(second.melody.gain.events.at(-1), ['linear', 1, 3]);
    mixer.change(sunset, 2.4, valley);
    assert.equal(mixer.inputs, second);
    assert.deepEqual(first.melody.gain.events.at(-1), ['linear', 0, 3]);
    mixer.change(valley, 2.4, valley);
    assert.equal(mixer.inputs, first);
    assert.deepEqual(first.melody.gain.events.at(-1), ['set', 1, 2.4]);
});

test('danger hysteresis holds the live layer then releases it for one bar', (t) =>
{
    let mock, context, player, state, frame;

    ({ mock, context, player } = setup(t));
    state = { zone: 'valley', state: 'running', danger: 0.72 };
    player.update(state);
    state.danger = 0.48;
    for (frame = 1; frame < 440; frame++)
    {
        context.currentTime = frame / 60;
        player.update(state);
    }
    assert.equal(countSweeps(mock, 180, 0, 2.4), 4);
    assert.equal(countSweeps(mock, 180, 2.4, 4.8), 4);
    assert.equal(countSweeps(mock, 180, 4.8, 7.2), 0);
});

test('intro softens the valley score, adds danger for the Ember and restores saved volume', async (t) =>
{
    let mock;
    let engine;
    let bridge;
    let loops;
    let frame;

    ({ mock, engine, bridge, loops } = bridgeSetup(t, 0.8, false));
    bridge.intro(false);
    mock.gesture();
    await engine.unlock();
    assert.equal(engine.musicBus.gain.value, 0.8 * 0.55);
    for (frame = 1; frame <= 26 * 60; frame++)
    {
        engine.context.currentTime = 2 + frame / 60;
        bridge.intro(frame >= 6 * 60 && frame < 18 * 60);
    }
    assert.equal(countSweeps(mock, 180, 2, 8), 0);
    assert.ok(countSweeps(mock, 180, 10, 20) > 0);
    assert.equal(countSweeps(mock, 180, 25, 28), 0);
    assert.deepEqual(loops, []);
    bridge.update({ state: 'ready' }, [], false);
    assert.equal(engine.musicBus.gain.events.at(-1)[1], 0.8);
});

test('the bridge hands the live Warden phase and result to the player, then restarts Valley', async (t) =>
{
    let mock, engine, bridge, game, beat, frame, node, drone, flute;

    ({ mock, engine, bridge } = bridgeSetup(t, 0.7, false));
    beat = 60 / 140;
    game = { state: 'running', mode: 'boss', id: 'sailwing', zone: 1, boss: { phase: 1 }, danger: 1 };
    bridge.update(game, [], false);
    mock.gesture();
    await engine.unlock();
    for (frame = 1; frame < 180; frame++)
    {
        engine.context.currentTime = 2 + beat * frame / 10;
        if (frame === 118)
            game.boss.phase = 2;
        bridge.update(game, frame === 118 ? [{ type: 'boss_phase' }] : [], false);
    }
    assert.equal(countSweeps(mock, 120, 2, 2 + 8 * beat), 8);
    assert.equal(countSweeps(mock, 180, 2, 2 + 12 * beat), 0);
    assert.equal(countSweeps(mock, 180, 2 + 12 * beat, 2 + 16 * beat), 10);
    game.state = 'defeat';
    bridge.update(game, [{ type: 'defeat' }], false);
    engine.context.currentTime = 2 + 27 * beat;
    bridge.update({ state: 'ready', mode: 'normal' }, [], false);
    for (node of mock.nodes)
    {
        if (node.frequency?.value === 55 && node.started?.[0] === 2 + 18 * beat)
            drone = node;
        if (node.frequency?.value === 440 && node.started?.[0] === engine.context.currentTime)
            flute = node;
    }
    assert.ok(drone && flute);
    assert.ok(Math.abs(drone.stopped - (2 + 26 * beat)) < 1e-8);
});
