const movementKeys = new Map([
  ['ArrowLeft', -1], ['KeyA', -1], ['ArrowRight', 1], ['KeyD', 1],
]);
const startKeys = new Set(['Space', 'Enter']);

export function createInput(stage) {
  const pointers = new Map();
  const keys = new Map();
  let order = 0;
  let start = false;

  function sideOf(event) {
    const rect = stage.getBoundingClientRect();
    return event.clientX < rect.left + rect.width / 2 ? -1 : 1;
  }

  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    pointers.set(event.pointerId, { direction: sideOf(event), order: ++order });
    stage.setPointerCapture(event.pointerId);
    start = true;
  });

  // A thumb sliding across the middle switches direction without lifting.
  stage.addEventListener('pointermove', (event) => {
    const pressed = pointers.get(event.pointerId);
    if (!pressed) return;
    const direction = sideOf(event);
    if (direction !== pressed.direction) {
      pointers.set(event.pointerId, { direction, order: ++order });
    }
  });

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stage.addEventListener(type, (event) => pointers.delete(event.pointerId));
  }
  for (const type of ['contextmenu', 'touchmove', 'gesturestart', 'gesturechange', 'wheel']) {
    stage.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  }

  window.addEventListener('keydown', (event) => {
    const direction = movementKeys.get(event.code);
    if (!direction && !startKeys.has(event.code)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (direction) keys.set(event.code, { direction, order: ++order });
    else start = true;
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));

  function clear() {
    pointers.clear();
    keys.clear();
    start = false;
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
      return { left: last.direction === -1, right: last.direction === 1, start };
    },
    consumeStart() { start = false; },
    clear,
  };
}
