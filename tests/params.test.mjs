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
    [0, 10, 20, 30, p.scrollSpeeds[4], 50, 60, 500]);
  assert.deepEqual(params.boost, [300, 2.5]);
  assert.equal(params.debug, true);
  assert.equal(params.seed, 'a+b');
  assert.ok(!Object.hasOwn(params, 'unknown'));
  assert.deepEqual(parseParams('?kayma=1,2&sicrama=12').scrollSpeeds, p.scrollSpeeds);
  assert.equal(parseParams('?seed=').seed, '');
  assert.equal(tuningEntries(params).find(({ key }) => key === 'kat').changed, true);
  assert.equal(tuningEntries(params).find(({ key }) => key === 'g').changed, false);
});

test('item tuning clamps launch and fire duration and lists the starting item', () => {
  const params = parseParams('?kanat=4000&ates=0.5&esya=fire');
  assert.equal(p.wingLaunch, 2100);
  assert.equal(p.fireTime, 4);
  assert.equal(params.wingLaunch, 3000);
  assert.equal(params.fireTime, 1);
  assert.equal(params.startItem, 'fire');
  assert.equal(parseParams('?kanat=799').wingLaunch, 800);
  assert.equal(parseParams('?ates=20').fireTime, 15);
  assert.equal(parseParams('?esya=boost').startItem, null);
  assert.deepEqual(tuningEntries(params).filter(({ key }) => ['kanat', 'ates', 'esya'].includes(key)), [
    { key: 'kanat', value: '3000', changed: true },
    { key: 'ates', value: '1', changed: true },
    { key: 'esya', value: 'fire', changed: true },
  ]);
});

test('the dil flag accepts supported language codes and appears in tuning', () =>
{
  let params;

  params = parseParams('?dil=tr');
  assert.equal(params.lang, 'tr');
  assert.equal(parseParams('?dil=en').lang, 'en');
  assert.equal(parseParams('?dil=tr-TR').lang, null);
  assert.equal(parseParams('?dil=').lang, null);
  assert.equal(p.lang, null);
  assert.deepEqual(tuningEntries(params).find(({ key }) => key === 'dil'),
    { key: 'dil', value: 'tr', changed: true });
});

test('magnet and dash tuning clamp numeric values and list the new kinds', () =>
{
  let params;

  params = parseParams('?miknatis=31&atilma=599&pk=magnet&esya=dash');
  assert.equal(p.magnetTime, 6);
  assert.equal(p.dashSpeed, 1250);
  assert.equal(params.magnetTime, 30);
  assert.equal(params.dashSpeed, 600);
  assert.equal(params.pickupKind, 'magnet');
  assert.equal(params.startItem, 'dash');
  assert.equal(parseParams('?miknatis=0').magnetTime, 1);
  assert.equal(parseParams('?atilma=2600').dashSpeed, 2500);
  assert.equal(parseParams('?pk=dash').pickupKind, 'dash');
  assert.equal(parseParams('?esya=magnet').startItem, null);
  assert.ok(tuningEntries(params).some(({ key, value, changed }) => key === 'miknatis' && value === '30' && changed));
  assert.ok(tuningEntries(params).some(({ key, value, changed }) => key === 'atilma' && value === '600' && changed));
});
