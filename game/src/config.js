// Tumbleworks — world constants. One fixed-step world, 1280x800 logical units,
// rendered to whatever window the browser gives it.
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const GROUND_Y = 724;
export const STEP = 1 / 60;
export const GRAVITY = 1500;
export const BEST_KEY = 'tumbleworks.bestChaos';

// Tools, in toolbar order. Keys 1..7 select them.
export const TOOLS = ['grab', 'beam', 'box', 'ball', 'wheel', 'bomb', 'erase'];
export const TOOL_LABEL = {
  grab: 'Grab',
  beam: 'Beam',
  box: 'Box',
  ball: 'Ball',
  wheel: 'Wheel',
  bomb: 'Bomb',
  erase: 'Erase',
};
export const TOOL_HINT = {
  grab: 'Drag parts around. Flick to throw.',
  beam: 'Drag from one point to another to lay a beam.',
  box: 'Drag a rectangle to build a crate.',
  ball: 'Click to drop a boulder ball.',
  wheel: 'Click to drop a rolling wheel.',
  bomb: 'Click to detonate. Breaks beams nearby.',
  erase: 'Click a part to remove it.',
};

// Colours.
export const COLORS = {
  skyTop: '#8ec9ee',
  skyBottom: '#dceffb',
  hillFar: '#a8d3a0',
  hillNear: '#7fb877',
  ground: '#8a6b46',
  groundTop: '#a5825c',
  ramp: '#6b5a44',
  beam: '#c98f3d',
  beamJoint: '#7a5220',
  crate: '#d8a24a',
  crateEdge: '#8a5f1c',
  ball: '#e05252',
  wheel: '#3d4450',
  wheelHub: '#f2c14e',
  spark: '#ffcf4d',
  ink: '#22303c',
  panel: 'rgba(20, 32, 44, 0.82)',
  accent: '#f2c14e',
};
