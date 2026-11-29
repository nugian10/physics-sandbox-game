// The sandbox world: parts built from physics particles, the demo scene
// (a tower, a motor cart on a ramp, a swinging wrecking ball), sparks, and
// the chaos score that measures how much of your build has come apart.
import { COLORS, GROUND_Y, STEP, VIEW_W } from './config.js';
import { createPhysics, makeConstraint, makeParticle } from './physics.js';

let nextPartId = 1;

export function createWorld(random) {
  const phys = createPhysics();
  const parts = new Map(); // id -> part
  const motors = []; // {hub, rim[], speed, on}
  const sparks = [];
  const flashes = []; // expanding rings for explosions
  let chaos = 0;
  let maxChaos = 0;
  let lastBreaks = 0;
  let lastImpacts = 0;
  let grabbed = null; // {index, ox, oy} pinned particle

  // The ramp the cart rolls down: a smooth hill down to the ground, so the
  // cart arrives intact instead of dropping off a ledge. Gentle enough
  // (~15 degrees) that the cart's motor can climb it.
  phys.addSegment(40, GROUND_Y, 330, 648);
  phys.addSegment(330, 648, 620, GROUND_Y);

  function register(part) {
    part.id = nextPartId;
    nextPartId += 1;
    parts.set(part.id, part);
    return part;
  }

  function addBeam(x1, y1, x2, y2) {
    const a = phys.addParticle(makeParticle(x1, y1, 7, 1));
    const b = phys.addParticle(makeParticle(x2, y2, 7, 1));
    const rest = Math.hypot(x2 - x1, y2 - y1);
    phys.addConstraint(makeConstraint(a, b, rest, 0.22, nextPartId));
    return register({ kind: 'beam', pids: [a, b], color: COLORS.beam });
  }

  function addBox(cx, cy, w, h) {
    const hw = w / 2;
    const hh = h / 2;
    // Small corner particles: neighbouring crates sit 6 px apart, so a corner
    // pair (6 px min distance) starts exactly touching, never overlapping.
    const pids = [
      phys.addParticle(makeParticle(cx - hw, cy - hh, 3, 1)),
      phys.addParticle(makeParticle(cx + hw, cy - hh, 3, 1)),
      phys.addParticle(makeParticle(cx + hw, cy + hh, 3, 1)),
      phys.addParticle(makeParticle(cx - hw, cy + hh, 3, 1)),
    ];
    const id = nextPartId;
    const link = (a, b, strain) => phys.addConstraint(makeConstraint(pids[a], pids[b], Math.hypot(
      phys.particles[pids[a]].x - phys.particles[pids[b]].x,
      phys.particles[pids[a]].y - phys.particles[pids[b]].y,
    ), strain, id));
    link(0, 1, 0.25);
    link(1, 2, 0.25);
    link(2, 3, 0.25);
    link(3, 0, 0.25);
    link(0, 2, 0.4);
    link(1, 3, 0.4);
    return register({ kind: 'box', pids, color: COLORS.crate, w, h });
  }

  function addBall(x, y, r) {
    const pid = phys.addParticle(makeParticle(x, y, r, 1 / (r * r * 0.02 + 0.5)));
    return register({ kind: 'ball', pids: [pid], color: COLORS.ball, r });
  }

  function addWheel(x, y, r, motorOn) {
    const hub = phys.addParticle(makeParticle(x, y, 4, 1));
    const rim = [];
    const n = 8;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      rim.push(phys.addParticle(makeParticle(x + Math.cos(a) * r, y + Math.sin(a) * r, 3, 1)));
    }
    const id = nextPartId;
    // Wheel spokes and rim are built tough: rolling and motor torque must not
    // snap them — only a bomb (which breaks constraints outright) should.
    for (let i = 0; i < n; i += 1) {
      phys.addConstraint(makeConstraint(hub, rim[i], r, 1.2, id));
      phys.addConstraint(makeConstraint(rim[i], rim[(i + 1) % n], 2 * r * Math.sin(Math.PI / n), 1.2, id));
    }
    const part = register({ kind: 'wheel', pids: [hub, ...rim], color: COLORS.wheel, r, hub });
    // Negative speed rolls the cart to the right (screen coordinates: a
    // positive rotation moves the contact point left).
    if (motorOn) motors.push({ hub, rim, speed: -16, on: true, part: part.id });
    return part;
  }

  /** A cart: a crate chassis on two motor wheels, ready to roll. */
  function addCart(x, y) {
    const chassis = addBox(x, y - 34, 96, 30);
    const w1 = addWheel(x - 32, y, 20, true);
    const w2 = addWheel(x + 32, y, 20, true);
    // Axles: soft links from the chassis' bottom corners down to the hubs,
    // with the rest length measured from where the parts actually are.
    const axle = (cornerPid, hubPid) => {
      const c = phys.particles[cornerPid];
      const h = phys.particles[hubPid];
      phys.addConstraint(makeConstraint(cornerPid, hubPid, Math.hypot(h.x - c.x, h.y - c.y), 0.5, chassis.id));
    };
    axle(chassis.pids[3], w1.hub);
    axle(chassis.pids[2], w2.hub);
    return { chassis, w1, w2 };
  }

  function removePart(part) {
    for (const motor of motors) {
      if (motor.part === part.id) motor.on = false;
    }
    // Remove this part's particles (highest index first so indices stay valid).
    const pids = [...part.pids].sort((a, b) => b - a);
    for (const pid of pids) phys.removeParticle(pid);
    parts.delete(part.id);
  }

  function nearestParticle(x, y, maxDist) {
    let best = -1;
    let bestD = maxDist;
    for (let i = 0; i < phys.particles.length; i += 1) {
      const p = phys.particles[i];
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function partAt(x, y) {
    let best = null;
    let bestD = 48;
    for (const part of parts.values()) {
      for (const pid of part.pids) {
        const p = phys.particles[pid];
        if (!p) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) {
          bestD = d;
          best = part;
        }
      }
    }
    return best;
  }

  function grabAt(x, y) {
    const index = nearestParticle(x, y, 60);
    if (index < 0) return false;
    grabbed = { index, x, y };
    return true;
  }

  function moveGrab(x, y, vx, vy) {
    if (!grabbed) return;
    grabbed.x = x;
    grabbed.y = y;
    grabbed.vx = vx;
    grabbed.vy = vy;
  }

  function releaseGrab() {
    grabbed = null;
  }

  function explodeAt(x, y) {
    const snapped = phys.explode(x, y, 170, 1400);
    flashes.push({ x, y, r: 12, life: 1 });
    for (let i = 0; i < 26; i += 1) {
      const a = random() * Math.PI * 2;
      const s = 120 + random() * 380;
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, life: 0.5 + random() * 0.5, max: 1 });
    }
    chaos += 12 + snapped * 4;
    return snapped;
  }

  function averageSpeed() {
    let sum = 0;
    let n = 0;
    for (const p of phys.particles) {
      sum += Math.hypot(p.x - p.ox, p.y - p.oy);
      n += 1;
    }
    return n === 0 ? 0 : sum / n;
  }

  function standingFraction() {
    let total = 0;
    let alive = 0;
    for (const c of phys.constraints) {
      total += 1;
      if (!c.broken) alive += 1;
    }
    return total === 0 ? 1 : alive / total;
  }

  function step(dt) {
    if (grabbed) {
      const p = phys.particles[grabbed.index];
      if (p) {
        // Pin the particle to the cursor, keeping the flick velocity so a
        // fast drag throws the part when released.
        p.x = grabbed.x;
        p.y = grabbed.y;
        p.ox = grabbed.x - (grabbed.vx || 0) * dt;
        p.oy = grabbed.y - (grabbed.vy || 0) * dt;
      }
    }
    phys.step(dt, motors);
    // New breaks and hard hits feed the chaos meter.
    const newBreaks = phys.breaks - lastBreaks;
    const newImpacts = phys.impacts - lastImpacts;
    lastBreaks = phys.breaks;
    lastImpacts = phys.impacts;
    if (newBreaks > 0) {
      chaos += newBreaks * 6;
      for (let i = 0; i < newBreaks * 4; i += 1) {
        const c = phys.constraints[Math.floor(random() * phys.constraints.length)];
        if (!c || !c.broken) continue;
        const a = phys.particles[c.a];
        if (a) sparks.push({ x: a.x, y: a.y, vx: (random() - 0.5) * 200, vy: -random() * 200, life: 0.4, max: 0.4 });
      }
    }
    if (newImpacts > 0) chaos += Math.min(newImpacts, 4);
    chaos = Math.max(0, chaos - dt * 1.5);
    maxChaos = Math.max(maxChaos, chaos);
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 900 * dt;
      if (s.life <= 0 || s.y > GROUND_Y) sparks.splice(i, 1);
    }
    for (let i = flashes.length - 1; i >= 0; i -= 1) {
      const f = flashes[i];
      f.life -= dt * 2.2;
      f.r += 520 * dt;
      if (f.life <= 0) flashes.splice(i, 1);
    }
  }

  /** The opening scene: tower, cart on the ramp, wrecking ball swinging. */
  function buildDemo() {
    clear();
    // Tower of crates, right of centre: rows stacked with an 8 px gap between
    // crates (corner particles touch at 6 px, so nothing overlaps at spawn).
    // Each column is mortared together — the box above is constrained to the
    // box below, so the tower stands still until something hits it hard.
    const baseX = 1010;
    const columns = [];
    for (let col = 0; col < 3; col += 1) {
      const colBoxes = [];
      for (let row = 0; row < 4; row += 1) {
        const y = GROUND_Y - 29 - row * 66;
        const wobble = (random() - 0.5) * 3;
        colBoxes.push(addBox(baseX - 66 + col * 66 + wobble, y, 58, 58));
      }
      columns.push(colBoxes);
    }
    for (const colBoxes of columns) {
      for (let row = 1; row < colBoxes.length; row += 1) {
        const upper = colBoxes[row];
        const lower = colBoxes[row - 1];
        for (const [u, l] of [[3, 0], [2, 1]]) {
          const a = phys.particles[upper.pids[u]];
          const b = phys.particles[lower.pids[l]];
          // Mortar: strong (maxStrain 1.5) so the tower stands under its own
          // weight — a bomb still snaps it outright (explode() breaks
          // constraints directly), and a hard hit can topple the whole tower.
          phys.addConstraint(makeConstraint(upper.pids[u], lower.pids[l], Math.hypot(b.x - a.x, b.y - a.y), 1.5, upper.id));
        }
      }
      // Mortar between neighbours in the same row, so the tower is one grid.
      for (let row = 0; row < colBoxes.length; row += 1) {
        const box = colBoxes[row];
        const left = columns[columns.indexOf(colBoxes) - 1]?.[row];
        if (!left) continue;
        for (const [u, l] of [[0, 1], [3, 2]]) {
          const a = phys.particles[box.pids[u]];
          const b = phys.particles[left.pids[l]];
          phys.addConstraint(makeConstraint(box.pids[u], left.pids[l], Math.hypot(b.x - a.x, b.y - a.y), 1.5, box.id));
        }
      }
    }
    // A ball resting on top of the tower, waiting to be knocked off.
    addBall(baseX, GROUND_Y - 4 * 66 - 16, 16);
    // Cart just past the crest of the ramp, motor on: gravity and the motor
    // both drive it down the hill toward the tower. Ramp at x=360 is y~656.
    addCart(360, 636);
    // Wrecking ball hanging from a pinned point, dropped off-centre so it
    // swings across the middle of the scene — its arc stops short of the tower.
    const anchor = phys.addParticle(makeParticle(700, 140, 6, 0));
    const ballPid = phys.addParticle(makeParticle(790, 300, 26, 1));
    phys.addConstraint(makeConstraint(anchor, ballPid, 190, 0.9, 0));
    register({ kind: 'ball', pids: [ballPid], color: '#5a7fd6', r: 26, pinned: true });
    phys.particles[anchor].hidden = true;
  }

  function clear() {
    phys.particles.length = 0;
    phys.constraints.length = 0;
    motors.length = 0;
    sparks.length = 0;
    flashes.length = 0;
    parts.clear();
    chaos = 0;
    lastBreaks = 0;
    lastImpacts = 0;
    phys.resetCounters();
    grabbed = null;
  }

  function reset() {
    clear();
    maxChaos = 0;
    nextPartId = 1;
    buildDemo();
  }

  return {
    phys,
    parts,
    sparks,
    flashes,
    motors,
    addBeam,
    addBox,
    addBall,
    addWheel,
    addCart,
    removePart,
    partAt,
    grabAt,
    moveGrab,
    releaseGrab,
    explodeAt,
    averageSpeed,
    standingFraction,
    buildDemo,
    clear,
    reset,
    step,
    setGravity(scale) {
      phys.setGravity(scale);
    },
    get chaos() {
      return chaos;
    },
    get maxChaos() {
      return maxChaos;
    },
    get breaks() {
      return phys.breaks;
    },
  };
}

export { STEP };
