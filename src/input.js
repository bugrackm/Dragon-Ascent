import { sampleFlick } from './flick.js';

const movementKeys = new Map([
  ['ArrowLeft', -1], ['KeyA', -1], ['ArrowRight', 1], ['KeyD', 1],
]);
const startKeys = new Set(['Space', 'Enter']);
const useKeys = new Set(['Space', 'ArrowUp', 'KeyW']);

export function createInput(stage, itemButton) {
  const pointers = new Map();
  const keys = new Map();
  let order = 0;
  let start = false;
  let use = false;
  let swipe = 0;

  function pointOf(event) {
    return { x: event.clientX, y: event.clientY, time: event.timeStamp };
  }

  function trackFlick(pressed, event) {
    if (!pressed?.flick) return;
    pressed.flick = sampleFlick(pressed.flick, pointOf(event));
    if (pressed.flick.use) use = true;
    if (pressed.flick.swipe)
      swipe = pressed.flick.swipe;
  }

  function sideOf(event) {
    const rect = stage.getBoundingClientRect();
    return event.clientX < rect.left + rect.width / 2 ? -1 : 1;
  }

  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    pointers.set(event.pointerId, {
      direction: sideOf(event), order: ++order,
      flick: event.pointerType === 'touch' ? sampleFlick(null, pointOf(event)) : null,
    });
    stage.setPointerCapture(event.pointerId);
    start = true;
  });

  // A thumb sliding across the middle switches direction without lifting.
  stage.addEventListener('pointermove', (event) => {
    const pressed = pointers.get(event.pointerId);
    if (!pressed) return;
    trackFlick(pressed, event);
    const direction = sideOf(event);
    if (direction !== pressed.direction) {
      pressed.direction = direction;
      pressed.order = ++order;
    }
  });

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stage.addEventListener(type, (event) => {
      if (type === 'pointerup') trackFlick(pointers.get(event.pointerId), event);
      pointers.delete(event.pointerId);
    });
  }
  itemButton.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.button === 0) use = true;
  });
  itemButton.addEventListener('click', (event) => {
    if (event.detail === 0) use = true;
  });
  for (const type of ['contextmenu', 'touchmove', 'gesturestart', 'gesturechange', 'wheel']) {
    stage.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  }

  window.addEventListener('keydown', (event) => {
    const direction = movementKeys.get(event.code);
    if (!direction && !startKeys.has(event.code) && !useKeys.has(event.code)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (direction) keys.set(event.code, { direction, order: ++order });
    if (startKeys.has(event.code)) start = true;
    if (useKeys.has(event.code)) use = true;
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));

  function consumePresses() {
    start = false;
    use = false;
    swipe = 0;
  }

  function clear() {
    pointers.clear();
    keys.clear();
    consumePresses();
  }
  window.addEventListener('blur', clear);

  return {
    read() {
      let last = { direction: 0, order: 0 };
      for (const active of [pointers, keys]) {
        for (const pressed of active.values()) {
          if (pressed.order > last.order) last = pressed;
        }
      }
      return { left: last.direction === -1, right: last.direction === 1, start, use, swipe };
    },
    consumePresses,
    clear,
  };
}
