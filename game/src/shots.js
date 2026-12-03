// Screenshot scenes: deterministic, scripted plays of the real game,
// so each screenshot is a genuine render of the game's own code in a
// browser, never edited or composited. A scene runs the physics
// forward from a fresh race for a fixed number of steps, then the
// caller draws one frame. ?shot=title|cover|drift|battle|finish

import { SCREEN_RACE, SCREEN_RESULTS, startCountdown, stepRace } from './race.js';
import { autopilot } from './cars.js';

const DT = 1 / 60;

function skipCountdown(race) {
  startCountdown(race);
  race.countdownLeft = 0;
  race.screen = SCREEN_RACE;
  race.time = 0;
  for (const car of race.cars) car.lapStart = 0;
}

function drivePlayer(race, seconds, scripted) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i += 1) {
    const input = scripted
      ? scripted(race, i)
      : autopilot(race.track, race.player, race.cars, DT);
    stepRace(race, input, DT);
    if (race.screen !== SCREEN_RACE) break;
  }
}

export function runShot(race, name) {
  if (name === 'title') {
    // Let the title backdrop circulate for a while.
    for (let i = 0; i < 60 * 9; i += 1) stepRace(race, null, DT);
    return;
  }
  if (name === 'cover') {
    skipCountdown(race);
    drivePlayer(race, 20, null);
    return;
  }
  if (name === 'drift') {
    skipCountdown(race);
    // Race cleanly, then flick the car sideways through the next
    // corner: full throttle, a gentle steer, handbrake held briefly,
    // so the slide and its smoke read while the car stays on the road.
    drivePlayer(race, 24, null);
    drivePlayer(race, 0.7, () => ({ throttle: 1, steer: 0.35, handbrake: true }));
    return;
  }
  if (name === 'battle') {
    skipCountdown(race);
    // Run with the pack until it bunches at the bottom of the lap,
    // then throw the car sideways through the group on the handbrake
    // and punch out on nitro: side-by-side cars, a smoke plume and a
    // blue flame in one frame.
    drivePlayer(race, 23.9, null);
    drivePlayer(race, 0.42, () => ({ throttle: 1, steer: 0.2, handbrake: true }));
    return;
  }
  if (name === 'finish') {
    skipCountdown(race);
    // Fast-forward the whole race until the player crosses the line;
    // the player drives the braver line so the results panel shows a
    // win. The rivals drive their usual race line.
    const maxSteps = 60 * 400;
    for (let i = 0; i < maxSteps; i += 1) {
      stepRace(race, autopilot(race.track, race.player, race.cars, DT, 1.15), DT);
      if (race.screen === SCREEN_RESULTS) break;
    }
    return;
  }
  return;
}
