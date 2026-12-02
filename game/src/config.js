// Ember Ridge Rush — tuning and world constants.
// One clear job: every number the rest of the game shares lives here,
// so a balance change is one edit, not a hunt through the code.

export const VIEW = { width: 1280, height: 720 };

export const RACE = {
  laps: 3,
  countdownMs: 3000,
  // A lap counts only after the car has passed the 75% mark of the lap,
  // so cutting across the infield can never fake a lap.
  lapGate: 0.75,
};

export const TRACK = {
  // Closed loop, driven clockwise. The start/finish straight is the
  // bottom edge, from the last point back to the first.
  controlPoints: [
    [420, 1560], [330, 1150], [380, 700], [620, 380],
    [1080, 260], [1650, 300], [2180, 480], [2450, 880],
    [2420, 1280], [2150, 1620], [1620, 1720], [1180, 1580],
    [900, 1720],
  ],
  halfWidth: 62,
  // How far apart the baked centreline samples sit, in pixels.
  sampleStep: 6,
};

// Player and rivals. Top speed in px/s; the rivals differ so each
// car plays differently and the field stays close for a whole race.
export const CARS = [
  { name: 'Ember', color: '#ff7a1a', roof: '#ffd23e', top: 566, accel: 540, grip: 3.4, len: 46, wid: 22, skill: 1.0 },
  { name: 'Vex', color: '#19b8c4', roof: '#0e6e78', top: 552, accel: 520, grip: 3.2, len: 48, wid: 22, skill: 0.97 },
  { name: 'Juno', color: '#8b5cf6', roof: '#4c1d95', top: 540, accel: 505, grip: 3.5, len: 44, wid: 24, skill: 0.95 },
  { name: 'Pip', color: '#84cc16', roof: '#3f6212', top: 528, accel: 495, grip: 3.1, len: 50, wid: 23, skill: 0.92 },
];

export const PHYSICS = {
  brake: 900,
  reverseTop: 200,
  drag: 0.28,
  grassDrag: 1.6,
  grassTop: 230,
  steerRate: 2.9,
  // Steering bites less as speed rises, so fast corners need braking.
  steerFalloff: 0.55,
  driftGrip: 1.15,
  // Holding the handbrake (Space) trades grip for a slide.
  handbrakeGrip: 0.55,
};

export const BOOST = {
  // Two pads on the long straights, as [s along track, lateral offset].
  pads: [
    { s: 0.16, off: 0 },
    { s: 0.62, off: 0 },
  ],
  padHalfLen: 46,
  padHalfWid: 30,
  kick: 260,
  seconds: 1.25,
  cooldown: 3.0,
};

export const COLORS = {
  grass: '#5d7a3a',
  grassDark: '#54703a',
  grassLight: '#68854a',
  dirt: '#8a6f4d',
  asphalt: '#3a3f46',
  asphaltEdge: '#2c3036',
  curbA: '#e8e4da',
  curbB: '#c0392b',
  startLine: '#f5f5f0',
  tree: '#2f5d33',
  treeShade: '#24492a',
  rock: '#7d7468',
  hud: '#ffffff',
  hudDim: '#d8d8d8',
};
