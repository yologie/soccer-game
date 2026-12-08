// Final Menit 90 — constants: pitch layout, teams, timing, tuning.
// One job: every number the rest of the game shares lives here.

export const VIEW = { width: 1280, height: 720 };

// The pitch, in canvas pixels. Goals sit just outside the touchlines.
export const PITCH = {
  left: 70,
  right: 1210,
  top: 100,
  bottom: 620,
  centreX: 640,
  centreY: 360,
  goalHalf: 55, // half the goal-mouth height
  goalDepth: 24,
  lineWidth: 3,
};

// Garuda attacks the right-hand goal; Macan attacks the left-hand goal.
export const TEAMS = {
  garuda: { name: 'Garuda FC', short: 'GAR', color: '#d21f2b', trim: '#ffffff', attackX: PITCH.right },
  macan: { name: 'Macan FC', short: 'MAC', color: '#1d4fd7', trim: '#ffd23f', attackX: PITCH.left },
};

export const TIMING = {
  kickoffSeconds: 90 * 60, // the clock reads 90:00 at kick-off
  fullTimeSeconds: 92 * 60, // the whistle blows at 92:00
  goalCelebrationSeconds: 2.8, // how long the goal scene holds before the result
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 205,
  sprintSpeed: 295,
  accel: 2400, // px/s^2 toward the wanted velocity
  tackleRadius: 17,
  pickupRadius: 19,
  staminaDrain: 22, // per second while sprinting
  staminaRegen: 12, // per second while not sprinting
  staminaFloor: 15, // below this, sprint locks until stamina recovers
  staminaUnlock: 32,
};

export const BALL = {
  radius: 7,
  friction: 1.7, // exponential damping per second while loose
  dribbleGap: 17, // ball sits this far ahead of its owner while dribbling
  dribbleGapSprint: 26,
  passSpeed: 540,
  shotMinSpeed: 520,
  shotMaxSpeed: 1180,
  shotChargeSeconds: 0.85, // hold Space this long for a full-power shot
  shotFarDistance: 470, // shooting from further out is a weak clearance
  clearanceSpeed: 380,
};

export const KEEPER = {
  speed: 430, // dive speed across the goal mouth
  saveRadius: 30, // ball within this of the keeper at the line is saved
  reactionDistance: 520, // shots from inside this range trigger a dive
  diveError: 34, // keeper's aim error grows with shot power (px)
};

export const STEP = 1 / 60; // fixed simulation step, seconds

// Derived goal-mouth edges, so world and render never recompute them.
PITCH.goalTop = PITCH.centreY - PITCH.goalHalf;
PITCH.goalBottom = PITCH.centreY + PITCH.goalHalf;

/** Clamp a value into [lo, hi]; shared by world, input and render. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Distance between two points. */
export function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}


/** Small seeded RNG (mulberry32) so screenshot scenes are deterministic. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
