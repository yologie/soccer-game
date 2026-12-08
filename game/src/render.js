// Final Menit 90 — painting the pitch, players, ball, crowd and overlays.
// One job: everything the eye sees. It never changes the world, only draws it.

import { VIEW, PITCH, TEAMS, TIMING, PLAYER, BALL, clamp } from './config.js';
import { PHASE_TITLE, PHASE_GOAL, PHASE_OVER, clockText, scoreText, raka } from './world.js';

/** Crowd dots, one per seat block, generated once per world and cached on it. */
function crowdDots(state) {
  if (state._crowdDots) return state._crowdDots;
  const dots = [];
  const rng = state.rng;
  const palette = ['#e8e4d8', '#c9d4e8', '#e8b7b7', '#b7e8c9', '#e8d9a0', '#9fb7e8'];
  for (let x = 30; x < VIEW.width - 20; x += 13) {
    for (const y of [26, 44, 62, 676, 694, 712]) {
      if (rng() < 0.82) dots.push({ x: x + rng() * 8, y: y + rng() * 6, c: palette[Math.floor(rng() * palette.length)], s: 2 + rng() * 2 });
    }
  }
  state._crowdDots = dots;
  return dots;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, state) {
  // Stands: dark bands top and bottom, packed with crowd dots that bounce
  // when the crowd is excited.
  ctx.fillStyle = '#1c2436';
  ctx.fillRect(0, 0, VIEW.width, 78);
  ctx.fillRect(0, 644, VIEW.width, 76);
  ctx.fillStyle = '#232d47';
  ctx.fillRect(0, 78, VIEW.width, 6);
  ctx.fillRect(0, 638, VIEW.width, 6);
  const bounce = state.crowd * 3;
  for (const d of crowdDots(state)) {
    const lift = state.crowd > 0.55 ? Math.abs(Math.sin((d.x * 0.7 + d.y) * 0.13 + performance.now() / 240)) * bounce : 0;
    ctx.fillStyle = d.c;
    ctx.fillRect(d.x, d.y - lift, d.s, d.s);
  }
  // Floodlight glow spilling from the four corners, kept soft so the pitch
  // stays the brightest thing on screen.
  for (const [gx, gy] of [[70, 60], [1210, 60], [70, 660], [1210, 660]]) {
    const g = ctx.createRadialGradient(gx, gy, 6, gx, gy, 210);
    g.addColorStop(0, 'rgba(255, 250, 210, 0.14)');
    g.addColorStop(1, 'rgba(255, 250, 210, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(gx - 210, gy - 210, 420, 420);
  }
}

function drawPitch(ctx) {
  const p = PITCH;
  // Mown stripes.
  for (let i = 0; i < 10; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
    ctx.fillRect(p.left + (i * (p.right - p.left)) / 10, p.top, (p.right - p.left) / 10 + 1, p.bottom - p.top);
  }
  // Touchlines, halfway line, centre circle and spot.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = PITCH.lineWidth;
  ctx.strokeRect(p.left, p.top, p.right - p.left, p.bottom - p.top);
  ctx.beginPath();
  ctx.moveTo(p.centreX, p.top);
  ctx.lineTo(p.centreX, p.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.centreX, p.centreY, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(p.centreX, p.centreY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const [x0, dir] of [[p.left, 1], [p.right, -1]]) {
    ctx.strokeRect(x0, p.centreY - 108, dir * 132, 216);
    ctx.strokeRect(x0, p.centreY - 58, dir * 52, 116);
    ctx.beginPath();
    ctx.arc(x0 + dir * 92, p.centreY, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner flags.
  ctx.fillStyle = '#ffd23f';
  for (const [fx, fy] of [[p.left, p.top], [p.right, p.top], [p.left, p.bottom], [p.right, p.bottom]]) {
    ctx.fillRect(fx - 1, fy - 16, 2, 16);
    ctx.beginPath();
    ctx.moveTo(fx + 1, fy - 16);
    ctx.lineTo(fx + 11, fy - 12);
    ctx.lineTo(fx + 1, fy - 8);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGoals(ctx) {
  const p = PITCH;
  for (const [gx, dir] of [[p.left, -1], [p.right, 1]]) {
    // Net: a pale box behind the line, with a mesh.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx + (dir < 0 ? -PITCH.goalDepth : 0), p.goalTop, PITCH.goalDepth, p.goalBottom - p.goalTop);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let y = p.goalTop; y <= p.goalBottom; y += 11) {
      ctx.beginPath(); ctx.moveTo(gx + (dir < 0 ? -PITCH.goalDepth : 0), y); ctx.lineTo(gx + (dir < 0 ? 0 : PITCH.goalDepth), y); ctx.stroke();
    }
    for (let x = 0; x <= PITCH.goalDepth; x += 8) {
      ctx.beginPath(); ctx.moveTo(gx + dir * x, p.goalTop); ctx.lineTo(gx + dir * x, p.goalBottom); ctx.stroke();
    }
    // Posts and crossbar, bright white.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, p.goalTop);
    ctx.lineTo(gx + dir * PITCH.goalDepth, p.goalTop);
    ctx.lineTo(gx + dir * PITCH.goalDepth, p.goalBottom);
    ctx.lineTo(gx, p.goalBottom);
    ctx.stroke();
  }
}

function drawPlayer(ctx, player, state) {
  const team = TEAMS[player.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + PLAYER.radius - 2, PLAYER.radius * 0.9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Raka's ring, so the eye always finds the striker.
  if (player.isRaka) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shirt.
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.num), player.x, player.y + 0.5);
  // Keeper's gloves: two dots when diving.
  if (player.role === 'gk' && player.diveY !== null) {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(player.x - 8, player.y - 6, 3, 0, Math.PI * 2);
    ctx.arc(player.x + 8, player.y - 6, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  void state;
}

function drawBall(ctx, ball) {
  // Trail when the ball is flying.
  for (let i = 0; i < ball.trail.length; i += 1) {
    const t = ball.trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.10 + (i / ball.trail.length) * 0.25})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL.radius * (0.5 + (i / ball.trail.length) * 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + BALL.radius + 2, BALL.radius * 0.9, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - 4, ball.y - 3, 1.4, 0, Math.PI * 2);
  ctx.arc(ball.x + 4, ball.y - 3, 1.4, 0, Math.PI * 2);
  ctx.arc(ball.x, ball.y + 4, 1.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, state) {
  const w = 340;
  const h = 56;
  const x = (VIEW.width - w) / 2;
  const y = 8;
  ctx.fillStyle = 'rgba(10,14,24,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${scoreText(state)}  •  ${clockText(state)}`, VIEW.width / 2, y + 21);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('FINAL PIALA  •  TAMBAHAN WAKTU', VIEW.width / 2, y + 45);
}

function drawHud(ctx, state, ui) {
  const r = raka(state);
  // Shot power meter above Raka while a shot winds up.
  if (ui.power > 0 && state.ball.owner === r) {
    const w = 64;
    const x = r.x - w / 2;
    const y = r.y - PLAYER.radius - 22;
    ctx.fillStyle = 'rgba(10,14,24,0.8)';
    roundRect(ctx, x - 2, y - 2, w + 4, 12, 5);
    ctx.fill();
    ctx.fillStyle = ui.power > 0.75 ? '#ff5a3c' : ui.power > 0.4 ? '#ffd23f' : '#37c978';
    roundRect(ctx, x, y, w * ui.power, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TEMBAK', r.x, y - 8);
  }
  // Stamina bar, bottom left.
  ctx.fillStyle = 'rgba(10,14,24,0.8)';
  roundRect(ctx, 18, VIEW.height - 34, 170, 20, 6);
  ctx.fill();
  ctx.fillStyle = r.stamina < PLAYER.staminaFloor ? '#ff5a3c' : '#37c978';
  const sw = 110 * clamp(r.stamina / 100, 0, 1);
  roundRect(ctx, 24, VIEW.height - 28, sw, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('STAMINA', 140, VIEW.height - 24);
  // Controls hint, bottom right — parked well inside the edge. A 24px
  // margin read as clipped: the 11px line sits in the crowd-dot band and a
  // seeded dot lands flush against the final "k", so the eye follows the
  // line straight off the frame. 96px of clear dark band ends that read.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('WASD gerak  •  X umpan  •  Spasi tembak', VIEW.width - 96, VIEW.height - 24);
  // Pass lane to the teammate under the mouse.
  if (ui.hoverMate && state.ball.owner === r) {
    ctx.strokeStyle = 'rgba(255,210,63,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(ui.hoverMate.x, ui.hoverMate.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(ui.hoverMate.x, ui.hoverMate.y, PLAYER.radius + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  // One-line hint from the world ("Terlalu jauh…").
  if (state.hint) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,14,24,0.85)';
    const hw = ctx.measureText(state.hint).width + 28;
    roundRect(ctx, (VIEW.width - hw) / 2, VIEW.height - 78, hw, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(state.hint, VIEW.width / 2, VIEW.height - 62);
  }
  void TIMING; // the clock lives in world.js; render only reads it via clockText.
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}

function scrim(ctx, alpha) {
  ctx.fillStyle = `rgba(8,10,18,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function bigText(ctx, text, y, size, color) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, VIEW.width / 2, y);
}

function drawTitle(ctx, state) {
  scrim(ctx, 0.62);
  bigText(ctx, 'FINAL MENIT 90', 250, 64, '#ffffff');
  bigText(ctx, 'Garuda FC vs Macan FC  —  Final Piala, 1–1 di menit 90', 316, 22, '#ffd23f');
  bigText(ctx, 'Kamu Raka, striker nomor 9. Cetak gol kemenangan sebelum peluit 92:00.', 352, 18, 'rgba(255,255,255,0.85)');
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('WASD / panah — gerak      X — umpan      tahan Spasi — tembak      Shift — lari', VIEW.width / 2, 420);
  ctx.fillText('Klik lapangan untuk bergerak, klik rekan untuk mengumpan, klik gawang untuk menembak.', VIEW.width / 2, 446);
  const pulse = 0.65 + Math.sin(performance.now() / 350) * 0.35;
  ctx.fillStyle = `rgba(255,210,63,${pulse})`;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Klik atau tekan Enter untuk kick-off', VIEW.width / 2, 510);
  void state;
}

function drawGoal(ctx, state) {
  drawConfetti(ctx, state);
  bigText(ctx, 'GOOOL!', 200, 72, '#ffd23f');
  const line = state.lastScorer === 'garuda'
    ? `${state.goalScorerName || 'Raka'} mencetak gol!  ${scoreText(state)}`
    : `${state.goalScorerName || 'Arka'} mencetak gol!  ${scoreText(state)}`;
  bigText(ctx, line, 268, 24, '#ffffff');
}

function drawOver(ctx, state) {
  scrim(ctx, 0.55);
  const lines = {
    win: ['GOL! GARUDA JUARA!', `Skor akhir ${scoreText(state)} — Raka pahlawan final!`],
    draw: ['PELUIT PANJANG — IMBANG 1–1', 'Garuda gagal mencetak gol kemenangan di tambahan waktu.'],
    loss: ['PELUIT PANJANG — MACAN MENANG', `Skor akhir ${scoreText(state)} — final ini milik Macan.`],
  };
  const [title, sub] = lines[state.result] || lines.draw;
  bigText(ctx, title, 280, 52, state.result === 'win' ? '#ffd23f' : '#ffffff');
  bigText(ctx, sub, 340, 20, 'rgba(255,255,255,0.85)');
  const pulse = 0.65 + Math.sin(performance.now() / 350) * 0.35;
  ctx.fillStyle = `rgba(255,210,63,${pulse})`;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Tekan R atau klik untuk main lagi', VIEW.width / 2, 420);
}

/** Draw one frame. `ui` carries the frame's input dressing: shot power, hovered mate. */
export function drawScene(ctx, state, ui) {
  drawStands(ctx, state);
  drawPitch(ctx);
  drawGoals(ctx);
  // Players, sorted so lower ones draw over higher ones.
  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, state);
  drawBall(ctx, state.ball);
  drawScoreboard(ctx, state);
  drawHud(ctx, state, ui || {});
  if (state.phase === PHASE_TITLE) drawTitle(ctx, state);
  else if (state.phase === PHASE_GOAL) drawGoal(ctx, state);
  else if (state.phase === PHASE_OVER) drawOver(ctx, state);
}
