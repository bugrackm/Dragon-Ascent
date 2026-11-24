import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG, DEFAULT_MIN_INTERVAL } from '../src/audio/catalog.js';
import { createVoiceAllocator } from '../src/audio/voices.js';

test('rate limits a sound independently even after its previous voice ends', () => {
  const voices = createVoiceAllocator();
  const jump = voices.request('jump', 0);
  voices.release(jump.id);
  assert.equal(voices.request('jump', DEFAULT_MIN_INTERVAL - 1), null);
  assert.ok(voices.request('coin', DEFAULT_MIN_INTERVAL - 1));
  assert.ok(voices.request('jump', DEFAULT_MIN_INTERVAL));
  const death = voices.request('death', 90);
  voices.release(death.id);
  assert.equal(voices.request('death', 90 + DEFAULT_MIN_INTERVAL), null);
  assert.ok(voices.request('death', 90 + CATALOG.death.minInterval));
});

test('wall kicks have a 120 ms interval', () => {
  const voices = createVoiceAllocator();
  const kick = voices.request('wall_kick', 0);
  voices.release(kick.id);
  assert.equal(voices.request('wall_kick', 119), null);
  assert.ok(voices.request('wall_kick', 120));
});

test('the per-sound cap rejects a new voice until an old one ends', () => {
  const voices = createVoiceAllocator();
  const first = voices.request('spring', 0);
  assert.ok(voices.request('spring', 50));
  assert.equal(voices.request('spring', 100), null);
  voices.release(first.id);
  assert.ok(voices.request('spring', 101));
  const loop = voices.request('fire_breath', 200);
  assert.equal(voices.request('fire_breath', 300), null);
  voices.release(loop.id);
  assert.ok(voices.request('fire_breath', 301));
});

test('global stealing takes lowest priority first and the oldest voice on ties', () => {
  const voices = createVoiceAllocator({ maxVoices: 3 });
  const coin = voices.request('coin', 0);
  const jump = voices.request('jump', 10);
  const tap = voices.request('ui_tap', 20);
  assert.equal(voices.request('milestone', 30).stolenId, jump.id);
  assert.equal(voices.request('death', 40).stolenId, tap.id);
  assert.equal(voices.request('danger', 50).stolenId, coin.id);
  assert.equal(voices.request('jump', 100), null);
  assert.equal(voices.request('coin', 101), null);
  voices.release(jump.id);
  assert.equal(voices.request('jump', 102), null);
});

test('a new voice may steal a voice of equal priority at capacity', () => {
  const voices = createVoiceAllocator({ maxVoices: 1 });
  const first = voices.request('coin', 0);
  assert.equal(voices.request('wall_kick', 40).stolenId, first.id);
  assert.equal(voices.request('jump', 80), null);
  assert.equal(voices.request('toString', 80), null);
});

test('the default global cap allows sixteen voices', () => {
  const catalog = Object.fromEntries(Array.from({ length: 17 }, (_, i) => [i, CATALOG.coin]));
  const voices = createVoiceAllocator({ catalog });
  const first = voices.request('0', 0);
  for (let i = 1; i < 16; i++) assert.equal(voices.request(String(i), i).stolenId, undefined);
  assert.equal(voices.request('16', 16).stolenId, first.id);
});
