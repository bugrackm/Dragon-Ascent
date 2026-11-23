import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULTS, parseParams, tuningEntries } from '../src/params.js';

const p = parseParams();

test('URL parsing ignores unknown and invalid input, clamps numbers, and parses lists', () => {
  assert.deepEqual(p, DEFAULTS);
  const params = parseParams('?g=invalid&kat=999&duvar=0&sekme=-1&pickup=4.7&hiz=&coin=9'
    + '&kayma=55,80,bad,999&sicrama=150,2.5&debug=1&seed=a%2Bb&unknown=42');
  assert.equal(params.gravity, p.gravity);
  assert.equal(params.floorGap, 200);
  assert.equal(params.walls, false);
  assert.equal(params.wallBounce, 0);
  assert.equal(params.pickupEvery, 5);
  assert.equal(params.maxSpeed, p.maxSpeed);
  assert.equal(params.coinChance, 1);
  assert.deepEqual(params.scrollSpeeds, [55, 55, 80, 80, 125, 500, 500, 500]);
  assert.deepEqual(parseParams('?kayma=0,10,20,30,bad,50,60,999').scrollSpeeds,
    [0, 10, 20, 30, 215, 50, 60, 500]);
  assert.deepEqual(params.boost, [300, 2.5]);
  assert.equal(params.debug, true);
  assert.equal(params.seed, 'a+b');
  assert.ok(!Object.hasOwn(params, 'unknown'));
  assert.deepEqual(parseParams('?kayma=1,2&sicrama=12').scrollSpeeds, p.scrollSpeeds);
  assert.equal(parseParams('?seed=').seed, '');
  assert.equal(tuningEntries(params).find(({ key }) => key === 'kat').changed, true);
  assert.equal(tuningEntries(params).find(({ key }) => key === 'g').changed, false);
});
