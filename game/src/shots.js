// Final Menit 90 — deterministic ?shot= scenes for screenshots.
// One job: put the real world into each named scene (1 kickoff, 2 dribble,
// 3 shot, 4 goal) by playing the real rules forward, so every screenshot is
// a frame a short game really produces, and the same seed always gives it.

import { PITCH, STEP } from './config.js';
import { createWorld, resetKickoff, stepWorld, shootAt, PHASE_PLAY, PHASE_GOAL, raka, keeperOf } from './world.js';

const IDLE = { mx: 0, my: 0, sprint: false, pass: false, shootRelease: false, shootPower: 0, shootAimY: 0, target: null };

function stepFrames(world, intent, frames) {
  for (let i = 0; i < frames; i += 1) stepWorld(world, intent, STEP);
}

function place(player, x, y) {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
}

function byId(world, id) {
  return world.players.find((p) => p.id === id);
}

/** The scenes the game can stage, in screenshot order. */
export const SHOT_NAMES = { 1: 'kickoff', 2: 'dribble', 3: 'shot', 4: 'goal' };

/**
 * Stage the named scene and return the world, ready to draw.
 * shot=1 kickoff, shot=2 dribble, shot=3 shot, shot=4 goal; anything else is 1.
 */
export function stageShot(name, seed) {
  const world = createWorld(seed || 1);
  world.phase = PHASE_PLAY;
  // NOTE: resetKickoff rebuilds the players array, so Raka must be fetched
  // AFTER any resetKickoff call in each branch, never once up front.

  if (name === '2') {
    // 90:47 — Raka has beaten the halfway line, a Macan defender on his heels.
    world.clock = 47;
    resetKickoff(world, 'garuda');
    world.phase = PHASE_PLAY;
    const r = raka(world);
    place(r, 870, 300);
    place(byId(world, 'g8'), 700, 230);
    place(byId(world, 'g10'), 720, 470);
    place(byId(world, 'g4'), 560, 360);
    place(byId(world, 'm5'), 828, 332);
    place(byId(world, 'm7'), 980, 250);
    place(byId(world, 'm11'), 990, 460);
    place(byId(world, 'm9'), 1020, 360);
    world.ball.owner = r;
    stepFrames(world, { ...IDLE, mx: 1, my: 0.15 }, 22);
    world.clock = 47;
    return world;
  }

  if (name === '3') {
    // 91:23 — Raka has just released a full-power shot at the top corner;
    // the keeper is mid-dive, the ball still in flight.
    world.clock = 83;
    resetKickoff(world, 'garuda');
    world.phase = PHASE_PLAY;
    const r = raka(world);
    place(r, 950, 330);
    place(byId(world, 'g8'), 820, 250);
    place(byId(world, 'g10'), 840, 480);
    place(byId(world, 'm5'), 900, 380);
    place(byId(world, 'm7'), 1000, 300);
    place(byId(world, 'm9'), 700, 360);
    world.ball.owner = r;
    world.ball.x = r.x + 17;
    world.ball.y = r.y;
    shootAt(world, r, 1, -0.9); // top corner, full power
    // The keeper reads the flight and dives; freeze him mid-dive.
    const gk = keeperOf(world, 'macan');
    gk.diveY = PITCH.centreY - 40;
    stepFrames(world, IDLE, 6);
    world.clock = 83;
    return world;
  }

  if (name === '4') {
    // 91:38 — the winner. A real shot through the real rules, keeper beaten,
    // ball in the net, confetti falling, "GOOOL!" on the screen.
    world.clock = 98;
    resetKickoff(world, 'garuda');
    world.phase = PHASE_PLAY;
    const r = raka(world);
    place(r, 1000, 345);
    place(byId(world, 'g8'), 860, 250);
    place(byId(world, 'g10'), 880, 480);
    place(byId(world, 'm5'), 960, 400);
    const gk = keeperOf(world, 'macan');
    place(gk, PITCH.right - 22, PITCH.goalBottom - 6); // rooted to the wrong corner
    gk.diveY = PITCH.goalBottom - 6;
    world.ball.owner = r;
    world.ball.x = r.x + 17;
    world.ball.y = r.y;
    shootAt(world, r, 1, -0.85); // top corner, full power
    let guard = 0;
    while (world.phase !== PHASE_GOAL && guard < 90) {
      stepWorld(world, IDLE, STEP);
      guard += 1;
    }
    stepFrames(world, IDLE, 36); // let the confetti fall a little
    world.clock = 98;
    return world;
  }

  // shot=1 (and anything unknown): 90:00, kick-off, both teams in formation.
  // Only a few settle frames: a longer idle lets Macan's striker press Raka
  // and steal the ball before the picture is taken.
  stepFrames(world, IDLE, 6);
  world.clock = 0;
  return world;
}
