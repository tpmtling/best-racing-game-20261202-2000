// Keyboard and mouse: arrows/WASD to drive, Space to handbrake,
// P pause, R restart, M mute, Enter to start. One clear job: turn
// raw key state into the { throttle, steer, handbrake } the race
// steps with, and report edge presses (Enter, P, R, M).

export function makeInput() {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    keys,
    pressed,
    attach() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
        if (!e.repeat) pressed.add(e.code);
        keys.add(e.code);
      });
      window.addEventListener('keyup', (e) => keys.delete(e.code));
      window.addEventListener('blur', () => keys.clear());
    },
    // Edge presses, consumed once per frame.
    consume(code) {
      if (!pressed.has(code)) return false;
      pressed.delete(code);
      return true;
    },
    endFrame() {
      pressed.clear();
    },
    drive() {
      const up = keys.has('ArrowUp') || keys.has('KeyW');
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      return {
        throttle: up ? 1 : down ? -1 : 0,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        handbrake: keys.has('Space'),
        nitro: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      };
    },
    // For the shot scenes and tests: drive without a keyboard.
    scripted(throttle, steer, handbrake, nitro) {
      return { throttle, steer, handbrake: !!handbrake, nitro: !!nitro };
    },
  };
  return input;
}
