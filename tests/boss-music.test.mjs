import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGraph } from '../src/audio/graph.js';
import { arrangement } from '../src/audio/music/arrangement.js';
import { BOSS_SCORE } from '../src/audio/music/boss.js';
import { createMusicPlayer, VOICE_LIMIT } from '../src/audio/music/player.js';
import { CHORDS, SCORE } from '../src/audio/music/score.js';
import { notesBetween } from '../src/audio/music/sequencer.js';
import { frequency } from '../src/audio/music/theory.js';
import { mockBrowser } from './audio-context.mjs';

const SECOND = 60 / 140;

function select(notes, instrument)
{
    let result;
    let note;

    result = [];
    for (note of notes)
    {
        if (note.instrument === instrument)
            result.push(note);
    }
    return (result);
}

function values(notes, field)
{
    let result;
    let note;

    result = [];
    for (note of notes)
        result.push(note[field]);
    return (result);
}

test('tempo, eight-bar harmony and the four-bar tower motif recur in each Warden colour', () =>
{
    let warden;
    let lead;
    let double;
    let state;
    let bar;
    let notes;
    let melody;
    let chord;
    let field;
    let i;

    assert.equal(arrangement({ zone: 'storm' }).bpm, 100);
    assert.equal(BOSS_SCORE.join(' '), 'Am Am F G Am Am Dm E');
    for ([warden, lead, double] of [['meander', 'horn'], ['sailwing', 'flute', 'celesta'],
        ['thunderanvil', 'metal', 'piano']])
    {
        state = { mode: 'boss', warden, audition: 'A' };
        assert.equal(arrangement(state).bpm, 140);
        for (bar = 0; bar < 16; bar++)
        {
            notes = notesBetween(bar * 4, bar * 4 + 4, state);
            chord = CHORDS[BOSS_SCORE[bar % 8]];
            assert.deepEqual(values(select(notes, 'strings'), 'midi'), chord.pad);
            assert.deepEqual(values(select(notes, 'bass'), 'midi'), Array(8).fill(chord.bass[0]));
            melody = select(notes, lead);
            for (field of ['midi', 'beats'])
                assert.deepEqual(values(melody, field), values(SCORE[bar % 4].melody, field));
            for (i = 0; i < melody.length; i++)
                assert.equal(melody[i].beat, bar * 4 + SCORE[bar % 4].melody[i].beat);
            if (double)
            {
                for (field of ['midi', 'beat', 'beats'])
                    assert.deepEqual(values(select(notes, double), field), values(melody, field));
            }
        }
    }
});

test('two bars of rhythm precede A and the phase B preview adds offbeats, colour arp and choir', () =>
{
    let state;
    let notes;
    let note;
    let arp;

    state = { mode: 'boss', warden: 'meander' };
    notes = notesBetween(0, 8, state);
    for (note of notes)
        assert.ok(['hat', 'kick', 'clap', 'bass'].includes(note.instrument));
    assert.equal(select(notes, 'hat').length, 32);
    assert.deepEqual(values(select(notes, 'kick'), 'beat'), [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(values(select(notes, 'clap'), 'beat'), [1, 3, 5, 7]);
    notes = notesBetween(8, 12, state);
    assert.equal(select(notes, 'horn').length, 4);
    assert.equal(select(notes, 'choir').length, 0);
    notes = notesBetween(0, 4, { ...state, audition: 'B' });
    assert.deepEqual(values(select(notes, 'openHat'), 'beat'), [0.5, 1.5, 2.5, 3.5]);
    assert.deepEqual(values(select(notes, 'choir'), 'midi'), CHORDS.Am.pad);
    arp = [];
    for (note of notes)
    {
        if (note.layer === 'arp')
            arp.push(note);
    }
    assert.equal(select(arp, 'horn').length, 8);
});

function setup(t)
{
    let mock;
    let context;
    let player;
    let state;

    mock = mockBrowser(t);
    context = new globalThis.AudioContext();
    context.currentTime = 0;
    player = createMusicPlayer(context, createGraph(context));
    state = { mode: 'boss', warden: 'thunderanvil', state: 'running', phase: 1 };
    player.resume();
    return ({ mock, context, player, state });
}

function sources(mock, from, to, hz)
{
    let node;
    let result;

    result = [];
    for (node of mock.nodes)
    {
        if (!node.started || node.stopped <= node.started[0])
            continue;
        if (hz !== undefined && node.frequency?.value !== hz)
            continue;
        if (node.started[0] >= from * SECOND && node.started[0] < to * SECOND)
            result.push(node);
    }
    return (result);
}

test('late phase change replaces a queued downbeat with one tom bar then starts B', (t) =>
{
    let mock, context, player, state, node, hats;

    ({ mock, context, player, state } = setup(t));
    player.update(state, 12.5);
    context.currentTime = 11.8 * SECOND;
    state.phase = 2;
    player.update(state, 17);
    assert.equal(sources(mock, 12, 16, 120).length, 0);
    assert.equal(sources(mock, 12, 16, 180).length, 10);
    assert.equal(sources(mock, 16, 17, 120).length, 1);
    hats = 0;
    for (node of sources(mock, 16, 17))
    {
        if (node.kind === 'buffer' && Math.abs(node.stopped - node.started[0] - 0.34) < 1e-7)
            hats++;
    }
    assert.equal(hats, 1);
    assert.ok(Math.abs(player.beat - 11.8) < 1e-8);
    player.pause();
    context.currentTime += 10;
    player.resume();
    assert.ok(Math.abs(player.beat - 11.8) < 1e-8);
});

function checkResult(t, result)
{
    let mock, context, player, state, note, nodes, i, hz;

    ({ mock, context, player, state } = setup(t));
    player.update(state, 10.5);
    context.currentTime = 9.85 * SECOND;
    state.state = result;
    player.update(state, 22);
    assert.equal(sources(mock, 10, 22, 120).length, 0);
    assert.equal(sources(mock, 18, 22).length, 0);
    if (result === 'victory')
    {
        for (i = 0; i < 4; i++)
        {
            hz = frequency([69, 73, 76, 81][i]);
            assert.equal(sources(mock, 10 + 2 * i, 11 + 2 * i, hz).length, 1);
        }
        for (note of CHORDS.A.pad)
        {
            nodes = sources(mock, 10, 11, frequency(note));
            assert.equal(nodes.length, 2);
            assert.ok(Math.abs(nodes[0].stopped - 18 * SECOND) < 1e-8);
        }
    }
    else
    {
        nodes = sources(mock, 10, 22);
        assert.equal(nodes.length, 2);
        assert.equal(nodes[0].frequency.value, 55);
        assert.ok(Math.abs(nodes[0].stopped - 18 * SECOND) < 1e-8);
    }
    context.currentTime = 22 * SECOND;
    player.update({ state: 'ready', zone: 'storm' });
    assert.equal(sources(mock, 22, 23, frequency(69)).length, 1);
    assert.equal(sources(mock, 22, 23, 120).length, 0);
    context.currentTime += 0.6;
    assert.ok(Math.abs(player.beat - 1) < 1e-8);
}

test('victory replaces the next beat with a finite A major swell and bells then returns to Valley', (t) =>
{
    checkResult(t, 'victory');
});

test('defeat fades a two-bar low A and returns to Valley', (t) =>
{
    checkResult(t, 'defeat');
});

test('the dense phase B loop fits all scheduled notes under the player cap', (t) =>
{
    let mock, player, state, node, count;

    ({ mock, player, state } = setup(t));
    state.audition = 'B';
    player.update(state, 64);
    count = 0;
    for (node of mock.nodes)
    {
        if (node.onended)
            count++;
    }
    assert.equal(count, notesBetween(0, 64, state).length);
    assert.ok(player.peakVoices <= VOICE_LIMIT);
});
