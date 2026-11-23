export function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  }
  return hash >>> 0;
}

export function nextRandom(state) {
  const nextState = (state + 0x6D2B79F5) >>> 0;
  let bits = Math.imul(nextState ^ (nextState >>> 15), nextState | 1);
  bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
  return { state: nextState, value: ((bits ^ (bits >>> 14)) >>> 0) / 4294967296 };
}
