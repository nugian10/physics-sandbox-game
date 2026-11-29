// Mouse + keyboard input, translated into world coordinates on the canvas.
import { TOOLS } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CLEAR = 4;

export function createInput(canvas, toWorld) {
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let mouseDownEdge = false;
  let mouseUpEdge = false;
  let toolKey = null;
  const keys = new Set();

  function pos(event) {
    const rect = canvas.getBoundingClientRect();
    const p = toWorld(event.clientX - rect.left, event.clientY - rect.top);
    mouseX = p.x;
    mouseY = p.y;
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    pos(event);
    mouseDown = true;
    mouseDownEdge = true;
  });
  canvas.addEventListener('pointermove', (event) => pos(event));
  canvas.addEventListener('pointerup', (event) => {
    pos(event);
    mouseDown = false;
    mouseUpEdge = true;
  });
  canvas.addEventListener('pointercancel', () => {
    mouseDown = false;
    mouseUpEdge = true;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    const n = Number.parseInt(event.key, 10);
    if (n >= 1 && n <= TOOLS.length) toolKey = TOOLS[n - 1];
    // Space both confirms (start / resume) and pauses: main.js checks the
    // screen first, so on the title screen it starts and mid-game it pauses.
    if (event.code === 'Space') actions |= ACTION_CONFIRM | ACTION_PAUSE;
    else if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyC') actions |= ACTION_CLEAR;
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));

  return {
    get mouse() {
      return { x: mouseX, y: mouseY, down: mouseDown };
    },
    takeDownEdge() {
      const v = mouseDownEdge;
      mouseDownEdge = false;
      return v;
    },
    takeUpEdge() {
      const v = mouseUpEdge;
      mouseUpEdge = false;
      return v;
    },
    takeToolKey() {
      const v = toolKey;
      toolKey = null;
      return v;
    },
    takeActions() {
      const v = actions;
      actions = 0;
      return v;
    },
    get shift() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
  };
}
