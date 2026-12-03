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
// Silhouettes differ on purpose: Vex is long and sleek, Juno short
// and wide, Pip a chunky tourer — told apart at a glance, and each
// carries its racing number on the roof.
export const CARS = [
  { name: 'Ember', num: 7, color: '#ff7a1a', roof: '#ffd23e', top: 566, accel: 540, grip: 3.4, len: 46, wid: 22, skill: 1.0 },
  { name: 'Vex', num: 3, color: '#19b8c4', roof: '#0e6e78', top: 552, accel: 520, grip: 3.2, len: 52, wid: 21, skill: 0.97 },
  { name: 'Juno', num: 5, color: '#8b5cf6', roof: '#4c1d95', top: 540, accel: 505, grip: 3.5, len: 43, wid: 25, skill: 0.95 },
  { name: 'Pip', num: 9, color: '#84cc16', roof: '#3f6212', top: 528, accel: 495, grip: 3.1, len: 49, wid: 23, skill: 0.92 },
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

// Nitro: drifting charges the meter, Shift spends it. It rewards
// the handbrake instead of only punishing it — slide through the
// corner, fire down the straight.
export const NITRO = {
  max: 100,
  start: 35,
  // Charge gained per second while properly sideways.
  driftGain: 36,
  drain: 44,
  kick: 235,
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

// Golden-hour palette: the whole scene is lit by a low sun, so the
// grass runs warm olive, the asphalt carries a plum warmth and the
// curbs glow cream and ember-red.
export const COLORS = {
  grass: '#62682f',
  grassDark: '#59602c',
  grassLight: '#767c3c',
  grassWarm: '#8a7c36',
  dirt: '#9a7a4e',
  asphalt: '#413e4b',
  asphaltEdge: '#2f2c38',
  asphaltSheen: 'rgba(255,190,110,0.07)',
  curbA: '#f2ead8',
  curbB: '#d84a2f',
  startLine: '#f5f5f0',
  tree: '#33502e',
  treeShade: '#274025',
  treeLit: '#5d7031',
  rock: '#8a7a68',
  lampGlow: '#ffd9a0',
  hud: '#ffffff',
  hudDim: '#d8d8d8',
};
