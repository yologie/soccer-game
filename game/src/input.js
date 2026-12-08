// Final Menit 90 — keys, click-to-move, pass and shoot aiming.
// One job: turn raw keyboard/mouse events into one intent object per frame.

import { VIEW, BALL, PITCH, clamp } from './config.js';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

/** Attach listeners to `canvas` and the window; returns the live input state. */
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: VIEW.width / 2, y: VIEW.height / 2, inside: false },
    moveTarget: null, // click-to-move destination, in canvas pixels
    charging: false, // Space held: a shot is winding up
    chargeStart: 0,
    passQueued: false, // X pressed since the last frame
    passTarget: null, // teammate clicked while Raka has the ball
    shootQueued: null, // { power, aimY } from a click on the goal
    startQueued: false, // Enter pressed on the title screen
    restartQueued: false, // R pressed on the result screen
    click: null, // last mousedown point, consumed by handleClick
    _canvas: canvas,
  };

  function toCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * VIEW.width,
      y: ((clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    input.keys.add(e.code);
    if (e.code === 'Space' && !input.charging) {
      input.charging = true;
      input.chargeStart = performance.now();
    }
    if (e.code === 'KeyX') input.passQueued = true;
    if (e.code === 'Enter') input.startQueued = true;
    if (e.code === 'KeyR') input.restartQueued = true;
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
    if (e.code === 'Space' && input.charging) {
      input.charging = false;
      const held = (performance.now() - input.chargeStart) / 1000;
      const power = clamp(held / BALL.shotChargeSeconds, 0.15, 1);
      input.shootQueued = { power, aimY: currentAimY(input), fromKey: true };
    }
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.charging = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e.clientX, e.clientY);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.inside = true;
  });
  canvas.addEventListener('mouseleave', () => { input.mouse.inside = false; });
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e.clientX, e.clientY);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.click = p; // main.js reads and clears this each frame
  });

  return input;
}

/** Aim while a shot winds up: W/up = top corner, S/down = bottom corner, else centre. */
function currentAimY(input) {
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) return -1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) return 1;
  return 0;
}

/** Current shot power, 0..1, while Space is held. */
export function chargePower(input) {
  if (!input.charging) return 0;
  const held = (performance.now() - input.chargeStart) / 1000;
  return clamp(held / BALL.shotChargeSeconds, 0, 1);
}

/**
 * Read this frame's intent and consume the one-shot edges (pass, shoot, start,
 * restart). `hasBall` tells the reader whether Raka can pass or shoot at all.
 */
export function readIntent(input, hasBall) {
  let mx = 0;
  let my = 0;
  for (const code of input.keys) {
    const v = MOVE_KEYS[code];
    if (v) { mx += v[0]; my += v[1]; }
  }
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  // Winding up a shot roots Raka to the spot: half speed, aim with W/S.
  if (input.charging && hasBall) { mx *= 0.45; my *= 0.45; }

  const intent = {
    mx, my,
    sprint: input.keys.has('ShiftLeft') || input.keys.has('ShiftRight'),
    target: input.moveTarget,
    pass: false,
    passTarget: null,
    shootRelease: false,
    shootPower: 0,
    shootAimY: 0,
  };
  if (input.passQueued) {
    input.passQueued = false;
    if (hasBall) { intent.pass = true; intent.passTarget = input.passTarget; }
    input.passTarget = null;
  }
  if (input.shootQueued) {
    const shot = input.shootQueued;
    input.shootQueued = null;
    if (hasBall) {
      intent.shootRelease = true;
      intent.shootPower = shot.power;
      intent.shootAimY = shot.aimY;
    }
  }
  return intent;
}

/**
 * Decide what a click means, given the world: a teammate is a pass, the goal
 * mouth is a shot, anywhere else is a move order. Returns nothing; it writes
 * into the input state for readIntent / main to consume.
 */
export function handleClick(input, state) {
  const p = input.click;
  if (!p) return;
  input.click = null;
  // A click anywhere starts the match from the title or result screen.
  if (state.phase !== 'play') {
    input.startQueued = true;
    return;
  }
  const ball = state.ball;
  const r = state.players.find((pl) => pl.isRaka);
  if (ball.owner !== r) {
    input.moveTarget = p;
    return;
  }
  // Clicked a teammate? Pass to them.
  for (const mate of state.players) {
    if (mate.team !== 'garuda' || mate === r || mate.role === 'gk') continue;
    if (Math.hypot(mate.x - p.x, mate.y - p.y) < 26) {
      input.passQueued = true;
      input.passTarget = mate;
      return;
    }
  }
  // Clicked the goal Macan defends? Shoot at it, aimed where the click landed.
  if (p.x > PITCH.right - 130 && p.y > PITCH.goalTop - 30 && p.y < PITCH.goalBottom + 30) {
    const aimY = clamp((p.y - PITCH.centreY) / (PITCH.goalHalf - 10), -1, 1);
    input.shootQueued = { power: 0.85, aimY, fromKey: false };
    return;
  }
  input.moveTarget = p;
}

/** The teammate under the mouse, for the pass-lane hint in render. */
export function hoveredTeammate(input, state) {
  if (!input.mouse.inside) return null;
  const r = state.players.find((pl) => pl.isRaka);
  if (!r || state.ball.owner !== r) return null;
  for (const mate of state.players) {
    if (mate.team !== 'garuda' || mate === r || mate.role === 'gk') continue;
    if (Math.hypot(mate.x - input.mouse.x, mate.y - input.mouse.y) < 26) return mate;
  }
  return null;
}
