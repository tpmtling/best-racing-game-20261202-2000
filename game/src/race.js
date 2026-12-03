// The race: screens, timing, positions and particles. It owns no
// drawing and no keys — render.js draws it, input.js feeds it.

import { RACE, NITRO } from './config.js';
import { makeCar, stepCar, autopilot } from './cars.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

export function makeRace(track, specs, playerIndex, seed) {
  const cars = specs.map((spec, i) => makeCar(track, spec, i, specs.length));
  const race = {
    track,
    cars,
    player: cars[playerIndex],
    screen: SCREEN_TITLE,
    seed,
    time: 0,
    countdownLeft: RACE.countdownMs,
    camera: { x: cars[playerIndex].x, y: cars[playerIndex].y },
    particles: [],
    messages: [],
    results: null,
    // A slow cinematic pan of the track behind the title screen.
    titlePan: 0,
    // Golden hour deepening into dusk as the race runs: 0 is the
    // title's late afternoon, 1 is floodlit evening.
    dusk: 0.3,
    // Decaying gold flash fired the moment the player gains a place.
    passFlash: 0,
    lastPlayerRank: null,
    muted: false,
  };
  return race;
}

export function startCountdown(race) {
  race.screen = SCREEN_COUNTDOWN;
  race.countdownLeft = RACE.countdownMs;
  race.time = 0;
  for (const car of race.cars) {
    car.lapStart = 0;
    car.lap = 1;
    car.lapTimes = [];
    car.bestLap = null;
    car.finished = false;
    car.finishTime = null;
    car.totalProgress = 0;
    car.speed = 0;
    car.vx = 0;
    car.vy = 0;
    car.nitro = NITRO.start;
    car.nitroOn = false;
  }
  race.dusk = 0.3;
  race.passFlash = 0;
  race.lastPlayerRank = null;
}

export function togglePause(race) {
  if (race.screen === SCREEN_RACE) race.screen = SCREEN_PAUSED;
  else if (race.screen === SCREEN_PAUSED) race.screen = SCREEN_RACE;
}

export function restartRace(race) {
  const specs = race.cars.map((c) => c.spec);
  const fresh = makeRace(race.track, specs, 0, race.seed);
  fresh.muted = race.muted;
  Object.assign(race, fresh);
  startCountdown(race);
}

// Positions: most total progress first; a finished car keeps its
// finishing order ahead of everyone still racing.
export function positions(race) {
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  const rank = new Map();
  order.forEach((car, i) => rank.set(car, i + 1));
  return rank;
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function spawnParticles(race, car, dt) {
  const speed = car.speed;
  if (car.drift > 0.3 && speed > 160) {
    // A proper slide throws a thick plume: three puffs a step, fat
    // and slow to clear, so the drift reads in a still frame.
    const puffs = car.drift > 0.55 ? 3 : 2;
    for (let i = 0; i < puffs; i += 1) {
      race.particles.push({
        x: car.x - Math.cos(car.angle) * 20 + (Math.random() - 0.5) * 20,
        y: car.y - Math.sin(car.angle) * 20 + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40,
        life: 0.85,
        max: 0.85,
        size: 8 + Math.random() * 10,
        kind: 'smoke',
      });
    }
  }
  if (car.offTrack && speed > 120) {
    race.particles.push({
      x: car.x + (Math.random() - 0.5) * 26,
      y: car.y + (Math.random() - 0.5) * 26,
      vx: (Math.random() - 0.5) * 60,
      vy: (Math.random() - 0.5) * 60,
      life: 0.5,
      max: 0.5,
      size: 4 + Math.random() * 5,
      kind: 'dust',
    });
  }
  if (car.boostLeft > 0) {
    race.particles.push({
      x: car.x - Math.cos(car.angle) * 26,
      y: car.y - Math.sin(car.angle) * 26,
      vx: -Math.cos(car.angle) * 120 + (Math.random() - 0.5) * 30,
      vy: -Math.sin(car.angle) * 120 + (Math.random() - 0.5) * 30,
      life: 0.4,
      max: 0.4,
      size: 5 + Math.random() * 6,
      kind: 'spark',
    });
  }
}

function stepParticles(race, dt) {
  for (const p of race.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
  if (race.particles.length > 420) race.particles.splice(0, race.particles.length - 420);
}

// One fixed step of the race. `drive` is the player's input; the
// rivals drive themselves.
export function stepRace(race, drive, dt) {
  if (race.screen === SCREEN_TITLE) {
    race.titlePan += dt;
    // AI cars circulate behind the title so the backdrop is alive.
    for (const car of race.cars) {
      stepCar(race.track, car, autopilot(race.track, car, race.cars, dt), dt, 0);
    }
    stepParticles(race, dt);
    return;
  }
  if (race.screen === SCREEN_COUNTDOWN) {
    race.countdownLeft -= dt * 1000;
    if (race.countdownLeft <= 0) {
      race.screen = SCREEN_RACE;
      race.time = 0;
      for (const car of race.cars) car.lapStart = 0;
    }
    return;
  }
  if (race.screen !== SCREEN_RACE) {
    stepParticles(race, dt);
    return;
  }
  race.time += dt;
  // The light fades over roughly the first two minutes of racing.
  race.dusk = Math.min(1, 0.3 + race.time / 160);
  if (race.passFlash > 0) race.passFlash = Math.max(0, race.passFlash - dt * 0.9);
  for (const car of race.cars) {
    const input = car === race.player ? drive : autopilot(race.track, car, race.cars, dt);
    stepCar(race.track, car, input, dt, race.time);
    spawnParticles(race, car, dt);
    if (!car.finished && car.lap > RACE.laps) {
      car.finished = true;
      car.finishTime = race.time;
      if (car === race.player) {
        for (let i = 0; i < 90; i += 1) {
          race.particles.push({
            x: car.x + (Math.random() - 0.5) * 220,
            y: car.y + (Math.random() - 0.5) * 160,
            vx: (Math.random() - 0.5) * 160,
            vy: -40 - Math.random() * 120,
            life: 1.4,
            max: 1.4,
            size: 5 + Math.random() * 7,
            kind: 'confetti',
            hue: Math.floor(Math.random() * 360),
          });
        }
      }
    }
  }
  // The race ends when the player finishes, or when every rival has
  // finished ahead of them.
  const rank = positions(race);
  // Gaining a place fires the gold overtake flash.
  const myRank = rank.get(race.player);
  if (race.lastPlayerRank !== null && myRank < race.lastPlayerRank) race.passFlash = 1;
  race.lastPlayerRank = myRank;
  const playerDone = race.player.finished;
  const allDone = race.cars.every((c) => c.finished);
  if (playerDone || allDone) {
    race.screen = SCREEN_RESULTS;
    const order = [...race.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    race.results = {
      order,
      playerRank: rank.get(race.player),
      time: race.player.finishTime,
    };
  }
  stepParticles(race, dt);

  // Camera: ease toward the player, looking a little ahead of speed.
  const look = 0.22;
  const tx = race.player.x + Math.cos(race.player.angle) * race.player.speed * look;
  const ty = race.player.y + Math.sin(race.player.angle) * race.player.speed * look;
  race.camera.x += (tx - race.camera.x) * Math.min(1, dt * 4.5);
  race.camera.y += (ty - race.camera.y) * Math.min(1, dt * 4.5);
}
