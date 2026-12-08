// Final Menit 90 — game loop and wiring.
// One job: own the canvas, the clock and the frame; everything else is a module.

import { VIEW, STEP } from './config.js';
import { createWorld, stepWorld, PHASE_TITLE, PHASE_PLAY, PHASE_GOAL, PHASE_OVER, raka } from './world.js';
import { createInput, readIntent, handleClick, hoveredTeammate, chargePower } from './input.js';
import { drawScene } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const input = createInput(canvas);
const audio = createAudio();

let world;
let shotMode = false;
if (shotName) {
  // Screenshot mode: stage the scene, render it, signal readiness.
  shotMode = true;
  world = stageShot(shotName, seed);
} else {
  world = createWorld((Date.now() % 100000) | 0);
}

/** Drain the world's event queue into sounds. */
function playEvents() {
  for (const ev of world.events) {
    if (ev.type === 'kick' || ev.type === 'shoot') audio.kick(0.7);
    else if (ev.type === 'pass' || ev.type === 'receive') audio.pass();
    else if (ev.type === 'goal') { audio.cheer(); audio.whistle(2); }
    else if (ev.type === 'save') audio.save();
    else if (ev.type === 'post') audio.post();
    else if (ev.type === 'whistle') audio.whistle(world.phase === PHASE_OVER ? 3 : 1);
  }
  world.events.length = 0;
}

/** Start the match from the title screen, or restart it from the result. */
function startMatch() {
  audio.unlock();
  audio.click();
  const fresh = createWorld((Date.now() % 100000) | 0);
  fresh.phase = PHASE_PLAY;
  world = fresh;
  audio.whistle(1);
}

let last = performance.now();
let acc = 0;
let framesDrawn = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (shotMode) {
    // A still scene: a few settle steps for confetti, then one draw per frame.
    acc += dt;
    while (acc >= STEP) {
      if (world.phase === PHASE_GOAL) stepWorld(world, { mx: 0, my: 0, sprint: false, pass: false, shootRelease: false, shootPower: 0, shootAimY: 0, target: null }, STEP);
      acc -= STEP;
    }
    drawScene(ctx, world, { power: 0, hoverMate: null });
    framesDrawn += 1;
    if (framesDrawn === 3) window.__shotReady = true;
    requestAnimationFrame(frame);
    return;
  }

  // A click is a gesture: unlock audio on it, before handleClick consumes it.
  if (input.click) audio.unlock();
  handleClick(input, world);
  // Start/restart only counts on the title or result screen. A click during
  // play or the goal celebration is a move order, never a restart: discard
  // the queued start there so it cannot fire the moment the result shows.
  if (world.phase === PHASE_TITLE || world.phase === PHASE_OVER) {
    if (input.startQueued || input.restartQueued) {
      input.startQueued = false;
      input.restartQueued = false;
      startMatch();
    }
  } else {
    input.startQueued = false;
    input.restartQueued = false;
  }

  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    if (world.phase === PHASE_PLAY || world.phase === PHASE_GOAL) {
      const intent = readIntent(input, world.ball.owner === raka(world));
      stepWorld(world, intent, STEP);
      playEvents();
    }
    acc -= STEP;
    steps += 1;
  }
  if (steps === 5) acc = 0; // a long hitch never avalanches into catch-up steps

  const ui = {
    power: chargePower(input),
    hoverMate: hoveredTeammate(input, world),
  };
  drawScene(ctx, world, ui);
  requestAnimationFrame(frame);
}

// Debug handle for playtests: phase, clock, score, ball and Raka.
window.__soccer = {
  get state() { return world; },
  get phase() { return world.phase; },
  get clock() { return world.clock; },
  get score() { return [world.scoreGar, world.scoreMac]; },
  get ball() { return { x: Math.round(world.ball.x), y: Math.round(world.ball.y), owner: world.ball.owner ? world.ball.owner.id : null }; },
};

requestAnimationFrame(frame);
