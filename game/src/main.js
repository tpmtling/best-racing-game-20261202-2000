// Ember Ridge Rush — boot and main loop. One clear job: own the
// canvas, the frame loop and the keys that change screens; the race
// itself lives in race.js, the drawing in render.js.

import { VIEW, CARS } from './config.js';
import { buildTrack } from './track.js';
import { makeRace, startCountdown, stepRace, togglePause, restartRace, SCREEN_TITLE, SCREEN_RESULTS } from './race.js';
import { makeRenderer } from './render.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { runShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '7');
const shot = params.get('shot');

const track = buildTrack();
const race = makeRace(track, CARS, 0, seed);
const renderer = makeRenderer(canvas);
const input = makeInput();
input.attach();
const audio = makeAudio();

if (shot) {
  // A screenshot scene: run the scripted play, draw one frame, stop.
  // No animation loop, no audio, no keys — the frame is the shot.
  runShot(race, shot);
  renderer.render(race, 0);
} else {
  let last = performance.now();
  let boostWasOn = false;
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    if (input.consume('Enter')) {
      audio.ensure();
      if (race.screen === SCREEN_TITLE) startCountdown(race);
      else if (race.screen === SCREEN_RESULTS) restartRace(race);
    }
    if (input.consume('KeyP')) togglePause(race);
    if (input.consume('KeyR')) restartRace(race);
    if (input.consume('KeyM')) {
      race.muted = !race.muted;
      audio.setMuted(race.muted);
    }
    audio.ensure();
    const drive = input.drive();
    stepRace(race, drive, dt);
    const boosting = race.player.boostLeft > 0;
    if (boosting && !boostWasOn) audio.boost();
    boostWasOn = boosting;
    audio.update(race.player.speed, race.player.spec.top, race.player.drift, race.screen === 'race');
    renderer.render(race, dt);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
