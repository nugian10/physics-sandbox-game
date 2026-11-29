// Screenshot scenes for ?shot=start|play|end. Each one rebuilds the demo from
// a fixed seed and plays the real physics forward, so the frame is what a
// short session really looks like — never a staged picture.
import { GROUND_Y, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_REPORT, SCREEN_TITLE } from './render.js';

function runSeconds(world, seconds) {
  for (let i = 0; i < seconds / STEP; i += 1) world.step(STEP);
}

/** Stage `world` to the named scene; returns the screen to draw and the best chaos to show. */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // The cart is halfway down the ramp, the tower still stands, the ball swings.
    runSeconds(world, 2.2);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  // The cart reaches the tower, then a bomb goes off at the tower's base.
  runSeconds(world, 5);
  world.explodeAt(1010, GROUND_Y - 110);
  if (name === 'play') {
    runSeconds(world, 2); // mid-collapse: beams snapping, crates flying
    return { screen: SCREEN_PLAY, best: world.maxChaos };
  }
  runSeconds(world, 10); // the dust settles: wreckage report
  return { screen: SCREEN_REPORT, best: world.maxChaos };
}
