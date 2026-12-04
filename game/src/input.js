// Keyboard and mouse, read fresh every frame. Movement keys are held state;
// action keys (scan, jump, pause, confirm, mute, restart) are edges: each
// press is delivered exactly once, then cleared by takeActions().
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_JUMP = 8;
export const ACTION_MUTE = 16;
export const ACTION_RESTART = 32;

const MOVE_KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, brake: false, boost: false };
  let actions = 0;
  let click = null;

  function onKeyDown(event) {
    if (event.repeat) return;
    const move = MOVE_KEYS[event.code];
    if (move) {
      held[move] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Space') { held.brake = true; actions |= ACTION_CONFIRM; event.preventDefault(); }
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.boost = true;
    else if (event.code === 'KeyE') actions |= ACTION_SCAN;
    else if (event.code === 'KeyJ') actions |= ACTION_JUMP;
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'KeyR') actions |= ACTION_RESTART;
  }

  function onKeyUp(event) {
    const move = MOVE_KEYS[event.code];
    if (move) held[move] = false;
    else if (event.code === 'Space') held.brake = false;
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.boost = false;
  }

  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function onBlur() {
    held.up = false; held.down = false; held.left = false; held.right = false;
    held.brake = false; held.boost = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    /** Held thrust direction, -1..1 on each axis. */
    direction() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      return { x, y };
    },
    brake() { return held.brake; },
    boost() { return held.boost; },
    /** Edge actions since the last call; clears them. */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    /** The last mouse click in canvas pixels since the last call, or null. */
    takeClick() {
      const out = click;
      click = null;
      return out;
    },
  };
}
