import { sampleFlick } from './flick.js';

const movementKeys = new Map([
  ['ArrowLeft', -1], ['KeyA', -1], ['ArrowRight', 1], ['KeyD', 1],
]);
const startKeys = new Set(['Space', 'Enter']);
const useKeys = new Set(['Space', 'ArrowUp', 'KeyW']);

const slot_keys = new Map([
  ['Digit1', 0], ['Numpad1', 0], ['Digit2', 1], ['Numpad2', 1],
]);

export function createInput(stage, slot_group, skip_button, playing = () => true, continue_button, speech_press)
{
  const pointers = new Map();
  const keys = new Map();
  let order = 0;
  let start = false;
  let use = false;
  let swipe = 0;
  let slot;
  let skip = false;
  let proceed = false;
  let touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  function trackDevice(event)
  {
    touch = event.pointerType === 'touch';
  }

  continue_button?.addEventListener('pointerdown', (event) =>
  {
    event.stopPropagation();
  });
  continue_button?.addEventListener('click', (event) =>
  {
    event.stopPropagation();
    if (playing() && !continue_button.hidden)
      proceed = true;
  });

  skip_button?.addEventListener('pointerdown', (event) =>
  {
    event.stopPropagation();
  });
  skip_button?.addEventListener('keydown', (event) =>
  {
    if (event.code === 'Enter' || event.code === 'Space')
      event.stopPropagation();
  });
  skip_button?.addEventListener('click', (event) =>
  {
    event.stopPropagation();
    consumePresses();
    skip = true;
  });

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

  function selectButton(target)
  {
    let button;

    button = target.closest('[data-slot]');
    if (button)
      slot = Number(button.dataset.slot);
  }

  stage.addEventListener('pointerdown', trackDevice, true);
  slot_group.addEventListener('pointerdown', (event) =>
  {
    event.stopPropagation();
    if (event.button === 0)
      selectButton(event.target);
  });
  slot_group.addEventListener('click', (event) =>
  {
    if (event.detail === 0)
      selectButton(event.target);
  });
  slot_group.addEventListener('keydown', (event) =>
  {
    if (event.code === 'Enter')
      event.stopPropagation();
  });

  stage.addEventListener('pointerdown', (event) => {
    if (!playing() || event.button !== 0)
      return;
    event.preventDefault();
    pointers.set(event.pointerId, {
      direction: sideOf(event), order: ++order,
      flick: event.pointerType === 'touch' ? sampleFlick(null, pointOf(event)) : null,
    });
    stage.setPointerCapture(event.pointerId);
    // touch-guard.js cancels this touch, so the speech never gets its click.
    if (event.pointerType === 'touch')
      speech_press?.(event.timeStamp, 'touch');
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
  for (const type of ['contextmenu', 'touchmove', 'gesturestart', 'gesturechange', 'wheel']) {
    stage.addEventListener(type, (event) =>
    {
      if (playing())
        event.preventDefault();
    }, { passive: false });
  }

  window.addEventListener('keydown', (event) =>
  {
    let direction;

    if (!playing() || event.defaultPrevented)
      return;
    touch = false;
    if (slot_keys.has(event.code))
    {
      event.preventDefault();
      if (!event.repeat)
        slot = slot_keys.get(event.code);
      return;
    }
    direction = movementKeys.get(event.code);
    if (!direction && !startKeys.has(event.code) && !useKeys.has(event.code)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (startKeys.has(event.code) && continue_button && !continue_button.hidden)
    {
      proceed = true;
      return;
    }
    if (startKeys.has(event.code) && speech_press?.(event.timeStamp, 'key'))
      return;
    if (direction) keys.set(event.code, { direction, order: ++order });
    if (startKeys.has(event.code)) start = true;
    if (useKeys.has(event.code)) use = true;
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));

  function consumePresses() {
    proceed = false;
    skip = false;
    start = false;
    use = false;
    swipe = 0;
    slot = undefined;
  }

  function clear() {
    pointers.clear();
    keys.clear();
    consumePresses();
  }
  window.addEventListener('blur', clear);

  return {
    device()
    {
      if (touch)
        return ('touch');
      return ('keys');
    },
    read()
    {
      let last;
      let active;
      let pressed;

      last = { direction: 0, order: 0 };
      for (active of [pointers, keys])
      {
        for (pressed of active.values())
        {
          if (pressed.order > last.order)
            last = pressed;
        }
      }
      if (proceed)
      {
        return ({
          left: last.direction === -1, right: last.direction === 1, skip,
          continue: true, lineReady: !continue_button.hidden,
        });
      }
      return ({ left: last.direction === -1, right: last.direction === 1, start, use, swipe, slot, skip });
    },
    consumePresses,
    clear,
  };
}
