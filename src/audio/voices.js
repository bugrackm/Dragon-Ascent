import { CATALOG } from './catalog.js';

export const STEAL_FADE = 0.03;

export function createVoiceAllocator({ maxVoices = 16, catalog = CATALOG } = {}) {
  const active = new Map();
  const lastPlayed = new Map();
  let nextId = 1;

  function request(name, nowMs) {
    const sound = Object.hasOwn(catalog, name) ? catalog[name] : null;
    if (!sound) return null;
    const previous = lastPlayed.get(name);
    if (previous !== undefined && nowMs - previous < sound.minInterval) return null;

    let sameSound = 0;
    let victim = null;
    for (const voice of active.values()) {
      if (voice.name === name) sameSound++;
      // Map iteration is in start order, so ties keep the oldest voice.
      if (!victim || voice.priority < victim.priority) victim = voice;
    }
    if (sameSound >= sound.maxVoices) return null;
    if (active.size < maxVoices) victim = null;
    else if (!victim || victim.priority > sound.priority) return null;

    const id = nextId++;
    if (victim) active.delete(victim.id);
    active.set(id, { id, name, priority: sound.priority });
    lastPlayed.set(name, nowMs);
    return { id, name, stolenId: victim?.id };
  }

  function release(id) {
    active.delete(id);
  }

  return { request, release };
}
