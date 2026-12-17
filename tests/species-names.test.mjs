import assert from 'node:assert/strict';
import { test } from 'node:test';
import { translate } from '../src/i18n.js';
import { SPECIES } from '../src/species.js';

test('the new species carry their chosen names in both languages and in their own lines', () =>
{
    let names;
    let id;
    let lang;

    names = { zeryn: 'Zeryn', orhun: 'Kayren', sema: 'Pamryn', bora: 'Tufryn' };
    for (id of Object.keys(names))
    {
        for (lang of ['tr', 'en'])
            assert.equal(translate(lang, SPECIES[id].nameKey), names[id]);
    }
    for (id of ['orhun', 'sema', 'bora'])
    {
        assert.match(translate('tr', id + '.hatch', { name: names[id] }), new RegExp(names[id]));
        assert.doesNotMatch(translate('tr', id + '.hatch', { name: names[id] }), /Orhun|Sema\b|Bora\b/);
    }
});
