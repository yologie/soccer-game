// Final Menit 90 — game state, ball physics, keeper AI, win/draw logic.
// One job: the match itself. Rendering, input and sound live elsewhere.

import { VIEW, PITCH, TEAMS, TIMING, PLAYER, BALL, KEEPER, STEP, makeRng, clamp, dist } from './config.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OVER = 'over';

/** A player on the pitch. */
function makePlayer(id, team, num, name, role, x, y, isRaka) {
  return {
    id, team, num, name, role, x, y, vx: 0, vy: 0,
    homeX: x, homeY: y, faceX: team === 'garuda' ? 1 : -1, faceY: 0,
    stamina: 100, sprintLocked: false, isRaka: !!isRaka,
    diveY: null, // keeper only: the line it is diving to
  };
}

/** Fresh world: 1–1 at 90:00, Garuda kicking off, Raka on the ball. */
export function createWorld(seed) {
  const state = {
    rng: makeRng(seed || 1),
    seed: seed || 1,
    phase: PHASE_TITLE,
    result: null, // 'win' | 'draw' | 'loss' once the match ends
    clock: 0, // seconds since 90:00
    scoreGar: 1,
    scoreMac: 1,
    players: [],
    ball: { x: PITCH.centreX, y: PITCH.centreY, vx: 0, vy: 0, owner: null, trail: [] },
    possession: 'garuda',
    hint: '',
    hintTimer: 0,
    confetti: [],
    crowd: 0.3, // 0..1, crowd excitement
    goalTimer: 0,
    lastScorer: null,
    lastShooter: null, // who took the shot that is in flight (for the goal line)
    goalScorerName: '',
    tackleCooldown: 0,
    shotInFlight: false,
    shotTeam: null,
    passTarget: null, // the teammate a pass is travelling to
    events: [], // drained by main.js each frame: { type, ... }
  };
  resetKickoff(state, 'garuda');
  return state;
}

/** Line both teams up for a kick-off; `team` takes the ball at the centre spot. */
export function resetKickoff(state, team) {
  const c = PITCH;
  state.players = [
    makePlayer('g1', 'garuda', 1, 'Bagas', 'gk', c.left + 26, c.centreY, false),
    makePlayer('g4', 'garuda', 4, 'Dimas', 'df', c.left + 310, c.centreY, false),
    makePlayer('g8', 'garuda', 8, 'Fajar', 'mf', c.centreX - 120, c.centreY - 80, false),
    makePlayer('g10', 'garuda', 10, 'Ilham', 'mf', c.centreX - 120, c.centreY + 80, false),
    makePlayer('g9', 'garuda', 9, 'Raka', 'fw', c.centreX - 42, c.centreY, true),
    makePlayer('m1', 'macan', 1, 'Reno', 'gk', c.right - 26, c.centreY, false),
    makePlayer('m5', 'macan', 5, 'Bara', 'df', c.right - 290, c.centreY, false),
    makePlayer('m7', 'macan', 7, 'Kris', 'mf', c.centreX + 140, c.centreY - 80, false),
    makePlayer('m11', 'macan', 11, 'Sena', 'mf', c.centreX + 140, c.centreY + 80, false),
    makePlayer('m9', 'macan', 9, 'Arka', 'fw', c.centreX + 42, c.centreY, true),
  ];
  const kicker = team === 'garuda'
    ? state.players.find((p) => p.id === 'g9')
    : state.players.find((p) => p.id === 'm9');
  state.ball.x = c.centreX;
  state.ball.y = c.centreY;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.owner = kicker;
  state.ball.trail = [];
  state.possession = team;
  state.shotInFlight = false;
  state.shotTeam = null;
  for (const p of state.players) { p.vx = 0; p.vy = 0; p.diveY = null; }
}

export function raka(state) {
  return state.players.find((p) => p.isRaka);
}

export function keeperOf(state, team) {
  return state.players.find((p) => p.team === team && p.role === 'gk');
}

function setHint(state, text) {
  state.hint = text;
  state.hintTimer = 2.6;
}

/** Move a player toward a point at up to `speed`, with acceleration. */
function steer(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) { player.vx *= 0.8; player.vy *= 0.8; return; }
  const wantX = (dx / d) * speed;
  const wantY = (dy / d) * speed;
  player.vx += clamp(wantX - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.vy += clamp(wantY - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  if (Math.abs(player.vx) + Math.abs(player.vy) > 8) {
    const m = Math.hypot(player.vx, player.vy);
    player.faceX = player.vx / m;
    player.faceY = player.vy / m;
  }
}

function clampToPitch(player, margin) {
  player.x = clamp(player.x, PITCH.left + margin, PITCH.right - margin);
  player.y = clamp(player.y, PITCH.top + margin, PITCH.bottom - margin);
}

/** Raka's movement from the intent: keys, or a click-to-move target. */
function moveRaka(state, intent, dt) {
  const r = raka(state);
  let mx = intent.mx || 0;
  let my = intent.my || 0;
  if (intent.target && (mx === 0 && my === 0)) {
    const dx = intent.target.x - r.x;
    const dy = intent.target.y - r.y;
    const d = Math.hypot(dx, dy);
    if (d > 10) { mx = dx / d; my = dy / d; } else { intent.target = null; }
  }
  const wantSprint = intent.sprint && (mx !== 0 || my !== 0);
  if (wantSprint && r.stamina > PLAYER.staminaFloor && !r.sprintLocked) {
    r.stamina = Math.max(0, r.stamina - PLAYER.staminaDrain * dt);
    if (r.stamina <= PLAYER.staminaFloor) r.sprintLocked = true;
  } else {
    r.stamina = Math.min(100, r.stamina + PLAYER.staminaRegen * dt);
    if (r.stamina >= PLAYER.staminaUnlock) r.sprintLocked = false;
  }
  const sprinting = wantSprint && !r.sprintLocked && r.stamina > 0;
  const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  const m = Math.hypot(mx, my);
  if (m > 0) {
    const wantX = (mx / m) * speed;
    const wantY = (my / m) * speed;
    r.vx += clamp(wantX - r.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
    r.vy += clamp(wantY - r.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  } else {
    r.vx *= Math.max(0, 1 - 10 * dt);
    r.vy *= Math.max(0, 1 - 10 * dt);
  }
  r.x += r.vx * dt;
  r.y += r.vy * dt;
  if (Math.abs(r.vx) + Math.abs(r.vy) > 8) {
    const n = Math.hypot(r.vx, r.vy);
    r.faceX = r.vx / n;
    r.faceY = r.vy / n;
  }
  clampToPitch(r, PLAYER.radius);
}

/** Outfield AI: support runs with the ball, pressing without it, shape otherwise. */
function moveOutfield(state, player, dt) {
  const ball = state.ball;
  const hasBall = state.possession === player.team;
  const carrier = ball.owner;
  const attackDir = player.team === 'garuda' ? 1 : -1;
  if (carrier === player) return; // the carrier is steered by its own brain below
  if (hasBall) {
    // Push up into space ahead of the ball, spread across the pitch.
    const lane = (player.homeY - PITCH.centreY) * 0.9;
    const tx = clamp(ball.x + attackDir * 150, PITCH.left + 60, PITCH.right - 60);
    const ty = clamp(PITCH.centreY + lane, PITCH.top + 40, PITCH.bottom - 40);
    steer(player, tx, ty, PLAYER.walkSpeed * 0.72, dt);
  } else if (ball.owner) {
    // Nearest outfield player presses the carrier; the rest drop into shape.
    const pressers = state.players
      .filter((p) => p.team === player.team && p.role !== 'gk' && p !== ball.owner)
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (pressers[0] === player) {
      steer(player, ball.x, ball.y, PLAYER.walkSpeed * 0.98, dt);
    } else {
      steer(player, player.homeX, player.homeY, PLAYER.walkSpeed * 0.6, dt);
    }
  } else {
    steer(player, player.homeX, player.homeY, PLAYER.walkSpeed * 0.6, dt);
  }
  clampToPitch(player, PLAYER.radius);
}

/** The ball carrier that is not Raka: dribble at the goal, shoot in range. */
function moveCarrier(state, player, dt) {
  const goalX = TEAMS[player.team].attackX;
  const goalY = PITCH.centreY + Math.sin(state.clock * 1.7 + player.id.charCodeAt(1)) * 46;
  const dGoal = dist(player.x, player.y, goalX, PITCH.centreY);
  if (dGoal < 270) {
    // In range: shoot. Macan's striker is the danger; Garuda's men finish too.
    const power = player.team === 'macan' ? 0.55 + state.rng() * 0.3 : 0.6 + state.rng() * 0.25;
    shootAt(state, player, power, (state.rng() * 2 - 1) * 0.8);
    return;
  }
  steer(player, goalX, goalY, PLAYER.walkSpeed * 0.92, dt);
  clampToPitch(player, PLAYER.radius);
}

/** Keeper: shuffle on the line tracking the ball; dive when a shot comes in. */
function moveKeeper(state, keeper, dt) {
  const ball = state.ball;
  const ownGoalX = keeper.team === 'garuda' ? PITCH.left : PITCH.right;
  const guardX = keeper.team === 'garuda' ? ownGoalX + 22 : ownGoalX - 22;
  if (state.shotInFlight && state.shotTeam !== keeper.team) {
    const toward = keeper.team === 'garuda' ? ball.vx < 0 : ball.vx > 0;
    const dGoal = Math.abs(ball.x - ownGoalX);
    if (toward && dGoal < KEEPER.reactionDistance) {
      if (keeper.diveY === null) {
        // Predict where the ball crosses the line, with error that grows with power.
        const t = dGoal / Math.max(60, Math.abs(ball.vx));
        const predictedY = ball.y + ball.vy * t;
        const err = (state.rng() * 2 - 1) * KEEPER.diveError;
        keeper.diveY = clamp(predictedY + err, PITCH.goalTop + 12, PITCH.goalBottom - 12);
      }
      steer(keeper, guardX, keeper.diveY, KEEPER.speed, dt);
      clampToPitch(keeper, PLAYER.radius);
      return;
    }
  }
  keeper.diveY = null;
  const trackY = clamp(ball.y, PITCH.goalTop + 8, PITCH.goalBottom - 8);
  steer(keeper, guardX, trackY, PLAYER.walkSpeed * 0.9, dt);
  clampToPitch(keeper, PLAYER.radius);
}

/** Pass the ball from `from` to `to` along the ground. */
export function passTo(state, from, to) {
  const ball = state.ball;
  const dx = to.x - ball.x;
  const dy = to.y - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * BALL.passSpeed;
  ball.vy = (dy / d) * BALL.passSpeed;
  ball.owner = null;
  state.possession = 'loose';
  state.passTarget = to;
  state.events.push({ type: 'pass' });
}

/** Best pass target for Raka: a teammate in the direction he faces, nearest first. */
export function bestPassTarget(state) {
  const r = raka(state);
  const mates = state.players.filter((p) => p.team === 'garuda' && p !== r && p.role !== 'gk');
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - r.x;
    const dy = m.y - r.y;
    const d = Math.hypot(dx, dy) || 1;
    const facing = (dx * r.faceX + dy * r.faceY) / d; // 1 = straight ahead
    const score = facing * 2 - d / 400;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

/** Shoot at the goal `player` attacks. `aimY`: -1 top, 0 centre, 1 bottom of the mouth. */
export function shootAt(state, player, power, aimY) {
  const ball = state.ball;
  const goalX = TEAMS[player.team].attackX;
  const targetY = PITCH.centreY + clamp(aimY, -1, 1) * (PITCH.goalHalf - 16);
  const dx = goalX - ball.x;
  const dy = targetY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const far = Math.abs(dx) > BALL.shotFarDistance && player.isRaka;
  const speed = far
    ? BALL.clearanceSpeed
    : BALL.shotMinSpeed + clamp(power, 0, 1) * (BALL.shotMaxSpeed - BALL.shotMinSpeed);
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.owner = null;
  state.possession = 'loose';
  state.shotInFlight = true;
  state.shotTeam = player.team;
  state.lastShooter = player;
  state.events.push({ type: 'shoot' });
  if (far) setHint(state, 'Terlalu jauh — dekati gawang dulu!');
}

/** A goal goes in: score it, throw confetti, hold the celebration. */
function registerGoal(state, team) {
  if (team === 'garuda') state.scoreGar += 1;
  else state.scoreMac += 1;
  state.lastScorer = team;
  state.goalScorerName = state.lastShooter ? state.lastShooter.name : 'Raka';
  state.phase = PHASE_GOAL;
  state.goalTimer = 0;
  state.crowd = 1;
  state.events.push({ type: 'goal', team });
  const colors = ['#ffd23f', '#d21f2b', '#ffffff', '#1d4fd7', '#37c978'];
  for (let i = 0; i < 130; i += 1) {
    state.confetti.push({
      x: PITCH.centreX + (state.rng() * 2 - 1) * 420,
      y: -10 - state.rng() * 120,
      vx: (state.rng() * 2 - 1) * 40,
      vy: 60 + state.rng() * 120,
      size: 4 + state.rng() * 5,
      color: colors[Math.floor(state.rng() * colors.length)],
      rot: state.rng() * Math.PI,
      vr: (state.rng() * 2 - 1) * 6,
    });
  }
}

/** Tackles: a defender close to the carrier can win the ball. */
function tryTackles(state) {
  if (state.tackleCooldown > 0 || !state.ball.owner) return;
  const carrier = state.ball.owner;
  for (const p of state.players) {
    if (p.team === carrier.team || p.role === 'gk' || p === carrier) continue;
    if (dist(p.x, p.y, carrier.x, carrier.y) < PLAYER.tackleRadius + 6) {
      state.tackleCooldown = 0.9;
      if (state.rng() < 0.75) {
        state.ball.owner = p;
        state.possession = p.team;
        state.events.push({ type: 'tackle' });
      } else {
        // Poked loose: the ball spills away from the carrier.
        const dx = state.ball.x - p.x;
        const dy = state.ball.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        state.ball.vx = (dx / d) * 260;
        state.ball.vy = (dy / d) * 260;
        state.ball.owner = null;
        state.possession = 'loose';
        state.events.push({ type: 'tackle' });
      }
      return;
    }
  }
}

/** One fixed step of the match. `intent` is what input.js read this frame. */
export function stepWorld(state, intent, dt) {
  if (state.hintTimer > 0) {
    state.hintTimer -= dt;
    if (state.hintTimer <= 0) state.hint = '';
  }
  if (state.tackleCooldown > 0) state.tackleCooldown -= dt;
  state.crowd = Math.max(0.3, state.crowd - dt * 0.12);

  // Confetti always falls, even while the goal scene holds.
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
  }
  state.confetti = state.confetti.filter((c) => c.y < VIEW.height + 20);

  if (state.phase === PHASE_GOAL) {
    state.goalTimer += dt;
    // The ball rests in the net; players stand and watch.
    if (state.goalTimer >= TIMING.goalCelebrationSeconds) {
      if (state.lastScorer === 'garuda') {
        state.phase = PHASE_OVER;
        state.result = 'win';
        state.events.push({ type: 'whistle' });
      } else {
        // Macan scored: Garuda kick off again, the clock keeps running.
        resetKickoff(state, 'garuda');
        state.phase = PHASE_PLAY;
      }
    }
    return;
  }
  if (state.phase !== PHASE_PLAY) return;

  // The clock only runs while the ball is in play.
  state.clock += dt;
  if (state.clock >= TIMING.fullTimeSeconds - TIMING.kickoffSeconds) {
    state.phase = PHASE_OVER;
    state.result = state.scoreGar > state.scoreMac ? 'win' : state.scoreGar === state.scoreMac ? 'draw' : 'loss';
    state.events.push({ type: 'whistle' });
    return;
  }

  const r = raka(state);
  moveRaka(state, intent, dt);

  // Raka's actions, on the ball only.
  if (state.ball.owner === r) {
    if (intent.pass) {
      const target = intent.passTarget || bestPassTarget(state);
      if (target) passTo(state, r, target);
    } else if (intent.shootRelease) {
      shootAt(state, r, intent.shootPower || 0.5, intent.shootAimY || 0);
    }
  }

  // Everyone else: carriers dribble, keepers guard, outfielders run or press.
  for (const p of state.players) {
    if (p === r) continue;
    if (p.role === 'gk') moveKeeper(state, p, dt);
    else if (state.ball.owner === p) moveCarrier(state, p, dt);
    else moveOutfield(state, p, dt);
  }

  tryTackles(state);

  // The ball: glued to its owner, or rolling free with friction.
  const ball = state.ball;
  if (ball.owner) {
    const o = ball.owner;
    const gap = (o === r && Math.hypot(o.vx, o.vy) > 260) ? BALL.dribbleGapSprint : BALL.dribbleGap;
    ball.x = o.x + o.faceX * gap;
    ball.y = o.y + o.faceY * gap;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.trail = [];
  } else {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 350) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 9) ball.trail.shift();
    } else if (ball.trail.length > 0) ball.trail.shift();
    // A pass finds its man; a loose ball is anyone's.
    if (state.passTarget && dist(ball.x, ball.y, state.passTarget.x, state.passTarget.y) < PLAYER.pickupRadius + 4) {
      ball.owner = state.passTarget;
      state.possession = state.passTarget.team;
      state.passTarget = null;
      state.events.push({ type: 'receive' });
    } else if (speed < 720) {
      let best = null;
      let bestD = PLAYER.pickupRadius;
      for (const p of state.players) {
        const d = dist(p.x, p.y, ball.x, ball.y);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best) {
        ball.owner = best;
        state.possession = best.team;
        state.passTarget = null;
        state.events.push({ type: 'receive' });
      }
    }
    // Interception: a defender the ball rolls past can cut it out.
    if (state.shotInFlight === false && ball.owner === null) {
      for (const p of state.players) {
        if (p.role === 'gk') continue;
        if (dist(p.x, p.y, ball.x, ball.y) < 13 && state.rng() < 0.5) {
          ball.owner = p;
          state.possession = p.team;
          state.passTarget = null;
          state.events.push({ type: 'intercept' });
          break;
        }
      }
    }
  }

  // Touchlines and posts: the ball stays in play except through a goal mouth.
  const inMouth = ball.y > PITCH.goalTop + 2 && ball.y < PITCH.goalBottom - 2;
  if (ball.x >= PITCH.right && inMouth) {
    // Crossed the right line inside the mouth: is the keeper there?
    const gk = keeperOf(state, 'macan');
    if (state.shotInFlight && gk && dist(gk.x, gk.y, ball.x, ball.y) < KEEPER.saveRadius) {
      ball.vx = -Math.abs(ball.vx) * 0.4;
      ball.vy = (state.rng() * 2 - 1) * 320;
      state.shotInFlight = false;
      state.events.push({ type: 'save' });
      setHint(state, 'Penyelamatan gemilang!');
    } else {
      registerGoal(state, 'garuda');
      return;
    }
  } else if (ball.x <= PITCH.left && inMouth) {
    const gk = keeperOf(state, 'garuda');
    if (state.shotInFlight && gk && dist(gk.x, gk.y, ball.x, ball.y) < KEEPER.saveRadius) {
      ball.vx = Math.abs(ball.vx) * 0.4;
      ball.vy = (state.rng() * 2 - 1) * 320;
      state.shotInFlight = false;
      state.events.push({ type: 'save' });
      setHint(state, 'Bagas menepisnya!');
    } else {
      registerGoal(state, 'macan');
      return;
    }
  }
  if (ball.x > PITCH.right) { ball.x = PITCH.right; ball.vx = -Math.abs(ball.vx) * 0.55; }
  if (ball.x < PITCH.left) { ball.x = PITCH.left; ball.vx = Math.abs(ball.vx) * 0.55; }
  if (ball.y < PITCH.top) { ball.y = PITCH.top; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y > PITCH.bottom) { ball.y = PITCH.bottom; ball.vy = -Math.abs(ball.vy) * 0.55; }
  // Posts: four small circles the ball can ping off.
  for (const px of [PITCH.left, PITCH.right]) {
    for (const py of [PITCH.goalTop, PITCH.goalBottom]) {
      const d = dist(ball.x, ball.y, px, py);
      if (d < BALL.radius + 5 && d > 0.01) {
        const nx = (ball.x - px) / d;
        const ny = (ball.y - py) / d;
        ball.x = px + nx * (BALL.radius + 5);
        ball.y = py + ny * (BALL.radius + 5);
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.7;
          ball.vy *= 0.7;
          state.events.push({ type: 'post' });
        }
      }
    }
  }
}

/** Match clock as "MM:SS", counting up from 90:00. */
export function clockText(state) {
  const total = TIMING.kickoffSeconds + Math.min(state.clock, TIMING.fullTimeSeconds - TIMING.kickoffSeconds);
  const mm = Math.floor(total / 60);
  const ss = Math.floor(total % 60);
  return `${mm}:${ss < 10 ? '0' : ''}${ss}`;
}

/** Scoreboard line: "GAR 1–1 MAC". */
export function scoreText(state) {
  return `GAR ${state.scoreGar}–${state.scoreMac} MAC`;
}
