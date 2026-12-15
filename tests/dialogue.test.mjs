import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDialogue, queueLine, skipDialogue, stepDialogue } from '../src/dialogue.js';

const LINE = { key: 'a', text: 'A, b! Çö? ş I', portrait: 3 };

test('zero dt is idle, then a second reveals 34 characters', () =>
{
    let initial;
    let next;

    initial = queueLine(createDialogue(), { ...LINE, text: 'z'.repeat(50) });
    assert.deepEqual(stepDialogue(initial, 0), { dialogue: initial, blips: [] });
    next = stepDialogue(initial, 1);
    assert.equal(next.dialogue.visible, 34);
    assert.equal(initial.visible, 0);
    assert.equal(next.blips.length, 17);
    assert.equal(next.dialogue.current.portrait, 3);
});

test('only every second letter blips, with identical pitch across frame splits', () =>
{
    let dialogue;
    let full;
    let blips;
    let result;
    let i;

    dialogue = queueLine(createDialogue(), LINE);
    full = stepDialogue(dialogue, LINE.text.length / 34);
    blips = [];
    for (i = 0; i < LINE.text.length; i++)
    {
        result = stepDialogue(dialogue, 1 / 34);
        dialogue = result.dialogue;
        assert.equal(dialogue.visible, i + 1);
        assert.equal(result.blips.length, Number('böI'.includes(LINE.text[i])));
        blips.push(...result.blips);
    }
    assert.equal(blips.length, 3);
    assert.deepEqual(blips, full.blips);
    assert.notEqual(blips[0].pitch, blips[1].pitch);
    for (result of blips)
        assert.ok(result.pitch >= 0.9 && result.pitch <= 1.12);
});

test('skip reveals silently, then advances or hides', () =>
{
    let dialogue;

    dialogue = queueLine(createDialogue(), LINE);
    dialogue = skipDialogue(stepDialogue(dialogue, 0.1).dialogue);
    assert.equal(dialogue.visible, LINE.text.length);
    assert.deepEqual(stepDialogue(dialogue, 1).blips, []);
    dialogue = skipDialogue(dialogue);
    assert.equal(dialogue.current, null);
    assert.equal(skipDialogue(dialogue), dialogue);
});

test('hold starts after typing and leftover time carries to the next line', () =>
{
    let dialogue;
    let end;
    let result;

    dialogue = queueLine(createDialogue(), LINE);
    end = LINE.text.length / 34 + 1.4 + 0.045 * LINE.text.length;
    assert.equal(stepDialogue(dialogue, end - 0.001).dialogue.current, LINE);
    assert.equal(stepDialogue(dialogue, end).dialogue.current, null);
    dialogue = queueLine(dialogue, { ...LINE, key: 'b' });
    result = stepDialogue(dialogue, end + 4 / 34);
    assert.equal(result.dialogue.current.key, 'b');
    assert.equal(result.dialogue.visible, 4);
    assert.equal(result.blips.length, 4);
});

test('two waiting lines in order, no duplicates of current or queued keys', () =>
{
    let dialogue;
    let second;

    dialogue = queueLine(createDialogue(), LINE);
    second = { ...LINE, key: 'b' };
    dialogue = queueLine(dialogue, second);
    assert.equal(queueLine(dialogue, { ...LINE, text: 'other' }), dialogue);
    assert.equal(queueLine(dialogue, second), dialogue);
    dialogue = queueLine(dialogue, { ...LINE, key: 'c' });
    assert.equal(queueLine(dialogue, { ...LINE, key: 'd' }), dialogue);
    dialogue = skipDialogue(skipDialogue(dialogue));
    assert.equal(dialogue.current, second);
    assert.equal(dialogue.visible, 0);
    assert.equal(dialogue.waiting[0].key, 'c');
});

test('tutorial speech reveals 20 characters per second and held lines never advance on a timer', () =>
{
    let dialogue;
    let result;

    dialogue = queueLine(createDialogue(), { ...LINE, text: 'a'.repeat(50), tutorial: true, hold: true });
    result = stepDialogue(dialogue, 1);
    assert.equal(result.dialogue.visible, 20);
    assert.equal(result.blips.length, 10);
    result = stepDialogue(result.dialogue, 100);
    assert.equal(result.dialogue.visible, 50);
    assert.equal(result.blips.length, 15);
    assert.equal(result.dialogue.current, dialogue.current);
    assert.deepEqual(stepDialogue(result.dialogue, 100).blips, []);
});
