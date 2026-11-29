// Canvas renderer: sky, hills, ground and ramp, every part, the toolbar and
// HUD, and the title / paused / wreckage-report overlays. All drawing is
// plain canvas 2D, no images, so screenshots match live play exactly.
import { COLORS, GROUND_Y, TOOL_HINT, TOOL_LABEL, TOOLS, VIEW_H, VIEW_W } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_REPORT = 'report';

const TOOLBAR_H = 64;
export { TOOLBAR_H };
const BUTTON_W = 92;
const BUTTON_H = 40;
const BUTTON_GAP = 8;

export function toolbarLayout() {
  const buttons = [];
  let x = 12;
  for (const tool of TOOLS) {
    buttons.push({ id: tool, label: TOOL_LABEL[tool], x, y: 12, w: BUTTON_W, h: BUTTON_H });
    x += BUTTON_W + BUTTON_GAP;
  }
  const actions = [
    { id: 'demo', label: 'Demo' },
    { id: 'clear', label: 'Clear' },
    { id: 'pause', label: 'Pause' },
    { id: 'sound', label: 'Sound' },
  ];
  x = VIEW_W - 12;
  for (let i = actions.length - 1; i >= 0; i -= 1) {
    x -= BUTTON_W + (i === actions.length - 1 ? 0 : BUTTON_GAP);
    buttons.push({ id: actions[i].id, label: actions[i].label, x, y: 12, w: BUTTON_W, h: BUTTON_H });
  }
  return buttons;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const clouds = [
    { x: 150, y: 110, s: 1.1 },
    { x: 520, y: 80, s: 0.8 },
    { x: 900, y: 130, s: 1.3 },
    { x: 1150, y: 70, s: 0.7 },
  ];

  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const scale = Math.min(w / VIEW_W, h / VIEW_H);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, (w - VIEW_W * scale) * dpr / 2, (h - VIEW_H * scale) * dpr / 2);
  }

  function drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, COLORS.skyTop);
    sky.addColorStop(1, COLORS.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Sun.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(1120, 100, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 77, 0.35)';
    ctx.beginPath();
    ctx.arc(1120, 100, 58, 0, Math.PI * 2);
    ctx.fill();
    // Clouds.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (const c of clouds) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 26 * c.s, 0, Math.PI * 2);
      ctx.arc(c.x + 28 * c.s, c.y + 6 * c.s, 20 * c.s, 0, Math.PI * 2);
      ctx.arc(c.x - 28 * c.s, c.y + 8 * c.s, 18 * c.s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hills.
    ctx.fillStyle = COLORS.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(300, 560, 640, GROUND_Y);
    ctx.quadraticCurveTo(980, 600, VIEW_W, GROUND_Y);
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.lineTo(0, VIEW_H);
    ctx.fill();
    ctx.fillStyle = COLORS.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(420, 640, 900, GROUND_Y);
    ctx.quadraticCurveTo(1120, 660, VIEW_W, GROUND_Y);
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.lineTo(0, VIEW_H);
    ctx.fill();
    // Ground.
    ctx.fillStyle = COLORS.ground;
    ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
    ctx.fillStyle = COLORS.groundTop;
    ctx.fillRect(0, GROUND_Y, VIEW_W, 10);
    // Ramp: a smooth hill down to the ground (matches the physics segments).
    ctx.strokeStyle = COLORS.ramp;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(40, GROUND_Y);
    ctx.lineTo(330, 648);
    ctx.lineTo(620, GROUND_Y);
    ctx.stroke();
  }

  function drawParts(world) {
    const { phys, parts } = world;
    // Which particle pairs are still joined: spokes and crate planks are only
    // drawn while their constraint is alive, so a snapped wheel does not
    // leave lines across the screen.
    const alive = new Set();
    for (const c of phys.constraints) {
      if (!c.broken) alive.add(`${Math.min(c.a, c.b)}-${Math.max(c.a, c.b)}`);
    }
    const linked = (a, b) => alive.has(`${Math.min(a, b)}-${Math.max(a, b)}`);
    // Beams and box edges first (constraints), so joints sit on top.
    for (const c of phys.constraints) {
      if (c.broken) continue;
      const a = phys.particles[c.a];
      const b = phys.particles[c.b];
      if (!a || !b) continue;
      const stress = Math.min(1, Math.max(0, c.strain / c.maxStrain));
      ctx.strokeStyle = stress > 0.6 ? `rgb(${201 + Math.round(stress * 54)}, ${Math.round(143 - stress * 110)}, 40)` : COLORS.beam;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (const part of parts.values()) {
      if (part.kind === 'box') {
        const pts = part.pids.map((i) => phys.particles[i]).filter(Boolean);
        if (pts.length < 4) continue;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 4; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fillStyle = part.color;
        ctx.fill();
        ctx.strokeStyle = COLORS.crateEdge;
        ctx.lineWidth = 3;
        ctx.stroke();
        // Cross planks, so a crate reads as wood — only while that diagonal holds.
        if (linked(part.pids[0], part.pids[2])) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[2].x, pts[2].y);
          ctx.stroke();
        }
        if (linked(part.pids[1], part.pids[3])) {
          ctx.beginPath();
          ctx.moveTo(pts[1].x, pts[1].y);
          ctx.lineTo(pts[3].x, pts[3].y);
          ctx.stroke();
        }
      } else if (part.kind === 'ball') {
        const p = phys.particles[part.pids[0]];
        if (!p) continue;
        ctx.fillStyle = part.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, part.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.arc(p.x - part.r * 0.3, p.y - part.r * 0.35, part.r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else if (part.kind === 'wheel') {
        const hub = phys.particles[part.hub];
        if (!hub) continue;
        ctx.fillStyle = part.color;
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, part.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#222a33';
        ctx.lineWidth = 4;
        ctx.stroke();
        // Spokes to the rim particles — only the ones still attached.
        ctx.strokeStyle = '#c8ccd2';
        ctx.lineWidth = 3;
        for (let i = 1; i < part.pids.length; i += 1) {
          const rim = phys.particles[part.pids[i]];
          if (!rim || !linked(part.hub, part.pids[i])) continue;
          ctx.beginPath();
          ctx.moveTo(hub.x, hub.y);
          ctx.lineTo(rim.x, rim.y);
          ctx.stroke();
        }
        ctx.fillStyle = COLORS.wheelHub;
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Joints.
    ctx.fillStyle = COLORS.beamJoint;
    for (const p of phys.particles) {
      if (p.hidden) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sparks and explosion rings.
    for (const s of world.sparks) {
      ctx.fillStyle = `rgba(255, 207, 77, ${Math.max(0, s.life / s.max)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const f of world.flashes) {
      ctx.strokeStyle = `rgba(255, 180, 60, ${Math.max(0, f.life)})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawToolbar(tool, muted) {
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, 0, 0, VIEW_W, TOOLBAR_H, 0);
    ctx.fill();
    for (const b of toolbarLayout()) {
      const active = b.id === tool;
      const off = b.id === 'sound' && muted;
      ctx.fillStyle = active ? COLORS.accent : 'rgba(255,255,255,0.14)';
      roundRect(ctx, b.x, b.y, b.w, b.h, 9);
      ctx.fill();
      ctx.fillStyle = active ? COLORS.ink : '#f4f8fb';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(off ? 'Muted' : b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    }
    // (No centre title: the tool and action buttons fill the bar.)
  }

  function drawHud(world, tool) {
    const speed = Math.round(world.averageSpeed() * 60);
    const standing = Math.round(world.standingFraction() * 100);
    const chaos = Math.round(world.chaos);
    // Stats, top-left under the toolbar; hint, top-right. The ground strip
    // stays clear so toppled parts are never hidden behind a panel.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, 12, 72, 330, 80, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(`Parts ${world.parts.size}   Broken ${world.breaks}   Standing ${standing}%`, 26, 100);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`Chaos ${chaos}   Best ${Math.round(world.maxChaos)}   Motion ${speed} px/s`, 26, 126);
    // Chaos bar.
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    roundRect(ctx, 26, 136, 302, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#ff7a45';
    const w = Math.min(302, (chaos / 120) * 302);
    if (w > 0) {
      roundRect(ctx, 26, 136, w, 8, 4);
      ctx.fill();
    }
    // Hint line.
    ctx.fillStyle = 'rgba(20,32,44,0.75)';
    roundRect(ctx, VIEW_W - 452, 72, 440, 80, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(TOOL_HINT[tool] || '', VIEW_W - 438, 100);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('Keys 1–7 tools · Space pause · D demo · C clear · G gravity', VIEW_W - 438, 126);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(16, 26, 36, 0.88)';
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 16);
    ctx.stroke();
  }

  function drawTitle() {
    ctx.fillStyle = 'rgba(10, 18, 28, 0.45)';
    ctx.fillRect(0, TOOLBAR_H, VIEW_W, VIEW_H - TOOLBAR_H);
    // Left of centre, so the tower and the wrecking ball stay visible.
    const cx = 370;
    panel(60, 170, 620, 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('TUMBLEWORKS', cx, 248);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('A physics sandbox. Build towers, carts and chaos —', cx, 292);
    ctx.fillText('then knock it all down.', cx, 320);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Click a tool, drag to build. Grab and flick anything.', cx, 368);
    ctx.fillText('Bombs break beams. The cart drives itself down the ramp.', cx, 394);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('Click anywhere or press Space to start building', cx, 450);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 18, 28, 0.5)';
    ctx.fillRect(0, TOOLBAR_H, VIEW_W, VIEW_H - TOOLBAR_H);
    panel(VIEW_W / 2 - 200, 300, 400, 130);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('Paused', VIEW_W / 2, 352);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('Press Space or P to keep playing', VIEW_W / 2, 390);
  }

  function drawReport(world, best) {
    panel(VIEW_W / 2 - 280, 170, 560, 300);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 36px system-ui, sans-serif';
    ctx.fillText('WRECKAGE REPORT', VIEW_W / 2, 232);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`Parts built: ${world.parts.size}`, VIEW_W / 2, 282);
    ctx.fillText(`Beams broken: ${world.breaks}`, VIEW_W / 2, 314);
    ctx.fillText(`Still standing: ${Math.round(world.standingFraction() * 100)}%`, VIEW_W / 2, 346);
    ctx.fillText(`Peak chaos: ${Math.round(world.maxChaos)}`, VIEW_W / 2, 378);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(`Best chaos so far: ${Math.round(best)} — press Space to rebuild`, VIEW_W / 2, 424);
  }

  function drawPreview(preview) {
    if (!preview) return;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(34, 48, 60, 0.8)';
    ctx.lineWidth = 3;
    if (preview.kind === 'beam') {
      ctx.beginPath();
      ctx.moveTo(preview.x1, preview.y1);
      ctx.lineTo(preview.x2, preview.y2);
      ctx.stroke();
    } else {
      ctx.strokeRect(
        Math.min(preview.x1, preview.x2),
        Math.min(preview.y1, preview.y2),
        Math.abs(preview.x2 - preview.x1),
        Math.abs(preview.y2 - preview.y1),
      );
    }
    ctx.restore();
  }

  return {
    fit,
    draw(state, screen, tool, best, muted, preview) {
      fit();
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      drawBackground();
      drawParts(state);
      drawPreview(preview);
      drawToolbar(tool, muted);
      drawHud(state, tool);
      if (screen === SCREEN_TITLE) drawTitle();
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_REPORT) drawReport(state, best);
    },
  };
}
