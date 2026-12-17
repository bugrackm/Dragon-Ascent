import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBossPainter } from '../src/render/boss/index.js';
import { loadSave } from '../src/save.js';
import { showWardens } from '../src/ui/wardens.js';

function cardRow()
{
    let nodes;

    nodes = { button: { dataset: {} }, canvas: {} };
    return ({
        querySelector(selector)
        {
            nodes[selector] ??= {};
            return (nodes[selector]);
        },
    });
}

test('atlas failure leaves three labelled cards without portraits', async (t) =>
{
    let cards;
    let root;
    let save;
    let row;
    let i;
    let labels;

    globalThis.Image = class
    {
        async decode()
        {
            throw new Error('missing atlas');
        }
    };
    t.after(() =>
    {
        delete globalThis.Image;
    });
    cards = {
        children: [],
        append(child)
        {
            this.children.push(child);
        },
    };
    root = {
        querySelector(selector)
        {
            if (selector === '#cards')
                return (cards);
            return ({ content: { cloneNode: cardRow } });
        },
    };
    save = loadSave();
    save.progress.bossUnlocked = true;
    labels = ['Requires Young', 'Requires Adolescent', 'Requires Legend'];
    await showWardens(root, save, 'en');
    for (i = 0; i < labels.length; i++)
        assert.equal(cards.children[i].querySelector('button').textContent, labels[i]);
    labels = ['Genç evresi gerekir', 'Ergen evresi gerekir', 'Efsane evresi gerekir'];
    await showWardens(root, save, 'tr');
    for (i = 0; i < labels.length; i++)
    {
        assert.equal(cards.children[i].querySelector('button').textContent, labels[i]);
        assert.equal(cards.children[i].querySelector('button').disabled, true);
    }
    assert.equal(cards.children.length, 3);
    for (row of cards.children)
    {
        assert.ok(row.querySelector('h3').textContent);
        assert.ok(row.querySelector('.prize').textContent);
        assert.equal(row.querySelector('canvas').hidden, true);
    }
    assert.equal(cards.children[0].querySelector('h3').textContent, 'Menderes');
    save.dragons.zeryn.stage = 3;
    await showWardens(root, save, 'tr');
    assert.equal(cards.children[0].querySelector('button').disabled, false);
    assert.equal(cards.children[0].querySelector('button').textContent, 'Dövüş');
    assert.equal(cards.children[1].querySelector('button').disabled, true);
    assert.equal(cards.children[1].querySelector('button').textContent, 'Önce bir öncekini yen');
    checkPainter(t);
});

function checkPainter(t)
{
    let ctx;

    function skip()
    {
    }

    ctx = { drawImage: skip, fillRect: skip, beginPath: skip, ellipse: skip, fill: skip, stroke: skip };
    globalThis.document = {
        createElement()
        {
            return ({
                getContext()
                {
                    return (ctx);
                },
            });
        },
        querySelector()
        {
            return ({});
        },
    };
    globalThis.window = {
        matchMedia()
        {
            return ({ matches: true });
        },
    };
    t.after(() =>
    {
        delete globalThis.document;
        delete globalThis.window;
    });
    assert.equal(typeof createBossPainter(ctx, {}, {}), 'function');
}
