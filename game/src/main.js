// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. Screens: title
// (the demo runs behind it), play, paused. ?shot=start|play|end stages a
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?seed=N fixes the demo layout.
import { BEST_KEY, STEP, TOOLS, VIEW_H, VIEW_W } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CLEAR, ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, TOOLBAR_H, toolbarLayout } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

/** Screen pixels -> world coordinates, matching the renderer's letterbox fit. */
function toWorld(px, py) {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  const ox = (window.innerWidth - VIEW_W * scale) / 2;
  const oy = (window.innerHeight - VIEW_H * scale) / 2;
  return { x: (px - ox) / scale, y: (py - oy) / scale };
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, 'grab', scene.best, false, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, toWorld);
  let screen = SCREEN_TITLE;
  let tool = 'grab';
  let best = readBest();
  let gravityDown = true;
  let accumulator = 0;
  let last = performance.now();
  let lastBreaks = 0;
  let lastImpacts = 0;
  let dragStart = null; // {x, y} for beam / box drags
  let lastMouse = null;
  let lastMouseTime = 0;

  world.reset();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    screen = SCREEN_PLAY;
    announce('Playing. Build with the toolbar, or grab anything and throw it.');
  }

  function toolbarHit(x, y) {
    for (const b of toolbarLayout()) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    }
    return null;
  }

  function toolbarAction(id) {
    audio.click();
    if (TOOLS.includes(id)) {
      tool = id;
      announce(`${id}.`);
      return;
    }
    if (id === 'demo') {
      world.reset();
      gravityDown = true;
      world.setGravity(1);
      announce('Demo rebuilt.');
    } else if (id === 'clear') {
      world.clear();
      announce('Cleared. Empty sandbox.');
    } else if (id === 'pause') {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (id === 'sound') {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
  }

  function pointerDownAt(x, y) {
    audio.unlock();
    if (screen === SCREEN_TITLE) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const hit = toolbarHit(x, y);
    if (hit) {
      toolbarAction(hit);
      return;
    }
    if (y < TOOLBAR_H) return;
    if (tool === 'grab') {
      world.grabAt(x, y);
    } else if (tool === 'beam' || tool === 'box') {
      dragStart = { x, y };
    } else if (tool === 'ball') {
      world.addBall(x, y, input.shift ? 34 : 20);
      audio.pop();
    } else if (tool === 'wheel') {
      world.addWheel(x, y, input.shift ? 34 : 22, false);
      audio.pop();
    } else if (tool === 'bomb') {
      world.explodeAt(x, y);
      audio.boom();
    } else if (tool === 'erase') {
      const part = world.partAt(x, y);
      if (part) {
        world.removePart(part);
        audio.snap();
      }
    }
  }

  function pointerUpAt(x, y) {
    if (dragStart && (tool === 'beam' || tool === 'box')) {
      const dx = x - dragStart.x;
      const dy = y - dragStart.y;
      if (tool === 'beam') {
        if (Math.hypot(dx, dy) > 24) {
          world.addBeam(dragStart.x, dragStart.y, x, y);
          audio.pop();
        }
      } else if (Math.abs(dx) > 20 && Math.abs(dy) > 20) {
        world.addBox(dragStart.x + dx / 2, dragStart.y + dy / 2, Math.abs(dx), Math.abs(dy));
        audio.pop();
      }
      dragStart = null;
    }
    world.releaseGrab();
  }

  function handleInput() {
    const key = input.takeToolKey();
    if (key) tool = key;
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_PAUSED)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_CLEAR && screen === SCREEN_PLAY) {
      world.clear();
      announce('Cleared. Empty sandbox.');
    }

    const mouse = input.mouse;
    const now = performance.now();
    let vx = 0;
    let vy = 0;
    if (lastMouse) {
      const dt = Math.max(1, now - lastMouseTime) / 1000;
      vx = (mouse.x - lastMouse.x) / dt;
      vy = (mouse.y - lastMouse.y) / dt;
    }
    lastMouse = { x: mouse.x, y: mouse.y };
    lastMouseTime = now;

    if (input.takeDownEdge()) pointerDownAt(mouse.x, mouse.y);
    if (mouse.down && tool === 'grab') world.moveGrab(mouse.x, mouse.y, vx, vy);
    if (input.takeUpEdge()) pointerUpAt(mouse.x, mouse.y);
  }

  // G flips gravity; D rebuilds the demo. Tracked here so a held key does not repeat.
  window.addEventListener('keydown', (event) => {
    if (event.repeat || screen !== SCREEN_PLAY) return;
    if (event.code === 'KeyG') {
      gravityDown = !gravityDown;
      world.setGravity(gravityDown ? 1 : -1);
      announce(gravityDown ? 'Gravity down.' : 'Gravity up! Everything floats.');
    } else if (event.code === 'KeyD') {
      world.reset();
      gravityDown = true;
      world.setGravity(1);
      announce('Demo rebuilt.');
    }
  });

  function stepWorld() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    world.step(STEP);
    // Sounds for what just happened.
    const newBreaks = world.breaks - lastBreaks;
    const newImpacts = world.phys.impacts - lastImpacts;
    lastBreaks = world.breaks;
    lastImpacts = world.phys.impacts;
    if (newBreaks > 0) audio.snap();
    else if (newImpacts > 0) audio.thud(newImpacts);
    if (world.maxChaos > best) {
      best = Math.round(world.maxChaos);
      saveBest(best);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleInput();
    let preview = null;
    if (dragStart && (tool === 'beam' || tool === 'box')) {
      const m = input.mouse;
      preview = { kind: tool, x1: dragStart.x, y1: dragStart.y, x2: m.x, y2: m.y };
    }
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
      stepWorld();
      accumulator -= STEP;
    }
    if (screen === SCREEN_PAUSED) accumulator = 0;
    renderer.draw(world, screen, tool, best, audio.muted, preview);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Tumbleworks. Press Space or click to start building.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
