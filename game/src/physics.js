// A tiny verlet physics core, written for this game: point masses joined by
// breakable distance constraints, circle-vs-circle and circle-vs-segment
// collision, a flat ground and walls. No library; everything here is ours.
import { GRAVITY, GROUND_Y, VIEW_H, VIEW_W } from './config.js';

/** A point mass. `inv` is 1/mass (0 = pinned in place). */
export function makeParticle(x, y, r, inv) {
  return { x, y, ox: x, oy: y, r, inv, gx: 0, gy: 0 };
}

/**
 * A distance constraint between two particles. `maxStrain` is how far past its
 * rest length it may stretch before it snaps; `part` is the owning part id.
 */
export function makeConstraint(a, b, rest, maxStrain, part) {
  return { a, b, rest, maxStrain, part, broken: false, strain: 0 };
}

export function createPhysics() {
  const particles = [];
  const constraints = [];
  const segments = []; // static colliders {x1,y1,x2,y2}
  let breaks = 0;
  let impacts = 0; // hard hits, for sound + chaos
  let gravityScale = 1;

  function setGravity(scale) {
    gravityScale = scale;
  }

  function addParticle(p) {
    particles.push(p);
    return particles.length - 1;
  }

  function addConstraint(c) {
    constraints.push(c);
    return constraints.length - 1;
  }

  function addSegment(x1, y1, x2, y2) {
    segments.push({ x1, y1, x2, y2 });
  }

  function removeParticle(index) {
    particles.splice(index, 1);
    // Particle indices shift: rewrite every constraint's endpoints.
    for (let i = constraints.length - 1; i >= 0; i -= 1) {
      const c = constraints[i];
      if (c.a === index || c.b === index) constraints.splice(i, 1);
      else {
        if (c.a > index) c.a -= 1;
        if (c.b > index) c.b -= 1;
      }
    }
    return true;
  }

  function integrate(dt) {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.inv === 0) continue;
      const vx = (p.x - p.ox) * 0.995;
      const vy = (p.y - p.oy) * 0.995;
      p.ox = p.x;
      p.oy = p.y;
      p.x += vx + p.gx * dt * dt;
      p.y += vy + (p.gy + GRAVITY * gravityScale) * dt * dt;
      p.gx = 0;
      p.gy = 0;
    }
  }

  function solveConstraints() {
    for (let iter = 0; iter < 3; iter += 1) {
      for (let i = 0; i < constraints.length; i += 1) {
        const c = constraints[i];
        if (c.broken) continue;
        const a = particles[c.a];
        const b = particles[c.b];
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const strain = (dist - c.rest) / c.rest;
        c.strain = strain;
        if (strain > c.maxStrain) {
          c.broken = true;
          breaks += 1;
          continue;
        }
        const diff = (dist - c.rest) / dist;
        const sum = a.inv + b.inv;
        if (sum === 0) continue;
        const fa = (a.inv / sum) * diff;
        const fb = (b.inv / sum) * diff;
        a.x += dx * fa;
        a.y += dy * fa;
        b.x -= dx * fb;
        b.y -= dy * fb;
      }
    }
  }

  function collide() {
    // Ground and walls.
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.inv === 0) continue;
      const vy = p.y - p.oy;
      if (p.y + p.r > GROUND_Y) {
        if (vy > 9) impacts += 1;
        p.y = GROUND_Y - p.r;
        p.oy = p.y + vy * 0.35; // bounce a little, lose the rest
      }
      if (p.x - p.r < 0) {
        p.x = p.r;
        p.ox = p.x + (p.x - p.ox) * -0.3;
      } else if (p.x + p.r > VIEW_W) {
        p.x = VIEW_W - p.r;
        p.ox = p.x + (p.x - p.ox) * -0.3;
      }
      if (p.y - p.r < 0) {
        p.y = p.r;
        p.oy = p.y;
      }
    }
    // Static segments (the ramp). A particle is always pushed to the ramp's
    // upper side (the normal with negative y): pushing away from the line in
    // whichever direction the particle happens to be would let a fast
    // particle tunnel through to the underside and keep falling.
    for (let s = 0; s < segments.length; s += 1) {
      const seg = segments[s];
      const sx = seg.x2 - seg.x1;
      const sy = seg.y2 - seg.y1;
      const len = Math.hypot(sx, sy) || 1;
      // Up-pointing normal: perpendicular to the segment, y component negative.
      let nx = -sy / len;
      let ny = sx / len;
      if (ny > 0) {
        nx = -nx;
        ny = -ny;
      }
      const len2 = sx * sx + sy * sy || 1;
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        if (p.inv === 0) continue;
        let t = ((p.x - seg.x1) * sx + (p.y - seg.y1) * sy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = seg.x1 + sx * t;
        const cy = seg.y1 + sy * t;
        // Only particles actually touching the segment are pushed, and only
        // to the ramp's upper side: the signed distance along the normal is
        // meaningless for a particle far past the segment's end, so the
        // Euclidean distance to the closest point gates the push.
        const dx = p.x - cx;
        const dy = p.y - cy;
        const d = Math.hypot(dx, dy);
        if (d < p.r) {
          const signed = dx * nx + dy * ny;
          p.x += nx * (p.r - signed);
          p.y += ny * (p.r - signed);
        }
      }
    }
    // Particle vs particle.
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        const sum = a.inv + b.inv;
        if (sum === 0) continue;
        const fa = (a.inv / sum) * push;
        const fb = (b.inv / sum) * push;
        a.x -= dx * fa;
        a.y -= dy * fa;
        b.x += dx * fb;
        b.y += dy * fb;
      }
    }
  }

  /** Radial blast: shove particles away and snap constraints near the centre. */
  function explode(x, y, radius, power) {
    let snapped = 0;
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.inv === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 1) continue;
      const f = (power * (1 - d / radius)) / 60;
      p.ox -= (dx / d) * f;
      p.oy -= (dy / d) * f;
    }
    for (let i = 0; i < constraints.length; i += 1) {
      const c = constraints[i];
      if (c.broken) continue;
      const a = particles[c.a];
      const b = particles[c.b];
      if (!a || !b) continue;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius * 0.8) {
        c.broken = true;
        breaks += 1;
        snapped += 1;
      }
    }
    return snapped;
  }

  function step(dt, motors) {
    // Motors spin wheel rims: rotate rim particles around the hub a touch.
    for (let m = 0; m < motors.length; m += 1) {
      const motor = motors[m];
      if (!motor.on) continue;
      const hub = particles[motor.hub];
      if (!hub) continue;
      const da = motor.speed * dt;
      const cos = Math.cos(da);
      const sin = Math.sin(da);
      for (let k = 0; k < motor.rim.length; k += 1) {
        const p = particles[motor.rim[k]];
        if (!p) continue;
        const dx = p.x - hub.x;
        const dy = p.y - hub.y;
        p.x = hub.x + dx * cos - dy * sin;
        p.y = hub.y + dx * sin + dy * cos;
      }
    }
    integrate(dt);
    solveConstraints();
    collide();
    solveConstraints();
  }

  return {
    particles,
    constraints,
    segments,
    addParticle,
    addConstraint,
    addSegment,
    removeParticle,
    explode,
    setGravity,
    step,
    get breaks() {
      return breaks;
    },
    get impacts() {
      return impacts;
    },
    resetCounters() {
      breaks = 0;
      impacts = 0;
    },
  };
}

export { VIEW_H, VIEW_W };
