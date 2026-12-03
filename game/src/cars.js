// Cars: one body of physics for the player and the rivals, plus the
// autopilot that drives the rivals (and the screenshot scenes).

import { CARS, PHYSICS, TRACK, BOOST, NITRO } from './config.js';
import { nearestSample, sampleAt } from './track.js';

export function makeCar(track, spec, gridSlot, totalCars) {
  // Staggered grid just AFTER the start line: two columns, slot 0 at
  // the front. Starting past the line means the first crossing only
  // counts after a full loop (the lap gate demands 75% first), so no
  // lap is ever given away for the 26 px to the line.
  const col = gridSlot % 2;
  const row = Math.floor(gridSlot / 2);
  const at = sampleAt(track, 26 + row * 34);
  const car = {
    spec,
    x: at.x + at.nx * (col === 0 ? -26 : 26),
    y: at.y + at.ny * (col === 0 ? -26 : 26),
    angle: Math.atan2(at.ty, at.tx),
    speed: 0,
    // Velocity split, rebuilt each step: forward along the nose,
    // lateral across it. Grip eats the lateral part.
    vx: 0,
    vy: 0,
    lap: 1,
    progress: 0,
    totalProgress: 0,
    sampleIndex: 0,
    lateral: 0,
    offTrack: false,
    finished: false,
    finishTime: null,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    boostLeft: 0,
    boostCooldown: 0,
    nitro: NITRO.start,
    nitroOn: false,
    drift: 0,
    lastLapS: track.samples[at.index].s,
    passedGate: false,
    spin: 0,
  };
  return car;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// One physics step. `drive` is { throttle: -1..1, steer: -1..1,
// handbrake: bool } — the player builds it from keys, the AI from
// the racing line.
export function stepCar(track, car, drive, dt, now) {
  const spec = car.spec;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;
  let forward = car.vx * fx + car.vy * fy;
  let lateral = car.vx * rx + car.vy * ry;

  const onGrass = car.offTrack;
  // Nitro: Shift spends the meter for a second, higher top speed.
  // Drifting sideways at speed is what refills it.
  car.nitroOn = !!drive.nitro && car.nitro > 0 && !onGrass && forward > 60;
  if (car.nitroOn) car.nitro = Math.max(0, car.nitro - NITRO.drain * dt);
  else if (car.drift > 0.3 && Math.abs(forward) > 160) {
    car.nitro = Math.min(NITRO.max, car.nitro + NITRO.driftGain * dt);
  }
  const top = car.boostLeft > 0
    ? spec.top + BOOST.kick
    : car.nitroOn
      ? spec.top + NITRO.kick
      : onGrass ? Math.min(spec.top, PHYSICS.grassTop) : spec.top;

  if (drive.throttle > 0 && forward < top) {
    forward += spec.accel * drive.throttle * dt * (forward < 0 ? 2.2 : 1);
  } else if (drive.throttle < 0) {
    if (forward > 4) forward -= PHYSICS.brake * dt;
    else forward = Math.max(forward + spec.accel * 0.45 * drive.throttle * dt, -PHYSICS.reverseTop);
  }
  // Drag and rolling resistance, heavier on grass.
  const drag = PHYSICS.drag + (onGrass ? PHYSICS.grassDrag : 0);
  forward -= forward * drag * dt;
  if (Math.abs(forward) < 3 && drive.throttle === 0) forward = 0;

  // Steering: sharper at low speed, lazier at full tilt, and the
  // nose only turns while the car is moving.
  const speedFactor = clamp(Math.abs(forward) / spec.top, 0, 1);
  const steerAuthority = 1 - PHYSICS.steerFalloff * speedFactor;
  const turn = drive.steer * PHYSICS.steerRate * steerAuthority * (forward >= 0 ? 1 : -1);
  car.angle += turn * clamp(Math.abs(forward) / 120, 0, 1) * dt;

  // Grip: the lateral slide decays fast on asphalt, slowly while
  // drifting, so a slide reads and costs speed.
  const grip = drive.handbrake
    ? PHYSICS.handbrakeGrip
    : car.drift > 0.25 ? PHYSICS.driftGrip : spec.grip;
  lateral *= Math.exp(-grip * dt);
  car.drift = clamp(Math.abs(lateral) / 260, 0, 1);

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = nfx * forward + nrx * lateral;
  car.vy = nfy * forward + nry * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Boost timers.
  if (car.boostLeft > 0) car.boostLeft -= dt;
  if (car.boostCooldown > 0) car.boostCooldown -= dt;

  // Where am I on the track, and am I still on the asphalt?
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.lateral = near.lateral;
  car.offTrack = Math.abs(near.lateral) > TRACK.halfWidth + 8;

  // Lap progress: the sample index only moves forward along the loop
  // in small steps. The lap gate (75% of the lap) plus a start-line
  // crossing is what counts a lap, so cutting the infield never
  // fakes one.
  const prev = car.lastLapS;
  const wrappedS = near.s;
  if (wrappedS > track.length * 0.75) car.passedGate = true;
  if (car.passedGate && wrappedS < track.length * 0.2 && prev > track.length * 0.8) {
    // Crossed the line after the gate: a lap is done.
    car.lap += 1;
    car.passedGate = false;
    const lapTime = now - car.lapStart;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = now;
  }
  car.lastLapS = wrappedS;
  car.progress = wrappedS;
  car.totalProgress = (car.lap - 1) * track.length + Math.max(0, wrappedS);

  // Boost pads: a rectangular patch on the centreline; rolling over
  // one with the cooldown clear fires the kick.
  if (car.boostCooldown <= 0) {
    for (const pad of track.pads) {
      const dx = car.x - pad.x;
      const dy = car.y - pad.y;
      const along = dx * Math.cos(pad.angle) + dy * Math.sin(pad.angle);
      const across = -dx * Math.sin(pad.angle) + dy * Math.cos(pad.angle);
      if (Math.abs(along) < BOOST.padHalfLen && Math.abs(across) < BOOST.padHalfWid) {
        car.boostLeft = BOOST.seconds;
        car.boostCooldown = BOOST.cooldown;
        break;
      }
    }
  }
  return car;
}

// The autopilot: aim at a point ahead on the racing line, brake for
// the corner after it, and keep a little room from the car in front.
// `pace` scales the corner-speed target: 1 is the race line, above 1
// is a braver line (used by the finish screenshot's hero run).
export function autopilot(track, car, others, dt, pace = 1) {
  const look = 150 + car.speed * 0.45;
  const ahead = sampleAt(track, car.progress + look);
  const dx = ahead.x - car.x;
  const dy = ahead.y - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = clamp(diff * 2.4, -1, 1);

  // Corner speed: how much the line turns in the next stretch sets
  // the target; a hairpin means braking early, a sweeper does not.
  const near = sampleAt(track, car.progress + 90);
  const far = sampleAt(track, car.progress + 260);
  const turnNow = Math.abs(angleDiff(Math.atan2(far.ty, far.tx), Math.atan2(near.ty, near.tx)));
  const cornerTop = car.spec.top * (turnNow > 0.55 ? 0.52 : turnNow > 0.3 ? 0.74 : 1) * pace;
  let throttle = car.speed < cornerTop * car.spec.skill ? 1 : 0;
  if (Math.abs(diff) > 1.1 && car.speed > 200) throttle = -0.6;

  // Don't ram the car ahead: lift when closing fast.
  for (const other of others) {
    if (other === car || other.finished) continue;
    const ox = other.x - car.x;
    const oy = other.y - car.y;
    const dist = Math.hypot(ox, oy);
    if (dist < 95) {
      const aheadOfMe = ox * Math.cos(car.angle) + oy * Math.sin(car.angle);
      if (aheadOfMe > 0 && dist < 70) throttle = Math.min(throttle, 0.25);
    }
  }
  // Rivals spend nitro the way the player is taught to: meter mostly
  // full and a gentle stretch of road ahead.
  const nitro = car.nitro > 55 && turnNow < 0.3 && Math.abs(diff) < 0.35;
  return { throttle, steer, handbrake: false, nitro };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function carSpecs() {
  return CARS;
}
