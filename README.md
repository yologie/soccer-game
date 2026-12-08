# Final Menit 90

[![Final Menit 90](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/yologie/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/yologie/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

An original arcade soccer game: the cup final under floodlights, Garuda FC vs
Macan FC, 1–1 in the 90th minute. You are **Raka**, Garuda's number 9. Score
the winner in added time before the final whistle at 92:00 — or watch the
trophy slip away.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network, no build step.

- **WASD / arrow keys** — move Raka. **Shift** — sprint (drains stamina).
- **X** — pass to the teammate ahead of you. Click a teammate to pass to them.
- **Hold Space** — wind up a shot (power meter above Raka); release to shoot.
  Aim top / centre / bottom with W / S while winding up, or click the goal
  to shoot at the spot you clicked. Shooting from your own half is a weak
  clearance, with a hint on screen.
- **Click the pitch** — Raka runs there. Hover a teammate to see the pass lane.
- The keeper dives and can save, parry, or be beaten. Lose the ball and Macan
  counter-attacks — their striker Arka can score too.
- **R** — replay after the final whistle.

A Garuda goal wins the final on the spot. 1–1 at 92:00 is a draw; a Macan
lead is a loss.

## What is in the game

- A floodlit pitch painted in code: mown stripes, touchlines, centre circle,
  penalty boxes, goals with nets, corner flags, crowd stands, floodlight glow.
- Two readable kits: Garuda FC in red, Macan FC in blue. Raka wears a gold
  ring so you always find him; the ball leaves a trail at speed.
- Scoreboard and match clock pinned top-centre, ticking from 90:00.
- Passing, pressing, shooting with power and aim, stamina, keeper AI that
  tracks the ball and dives at shots, tackles and interceptions, confetti on
  a goal.
- Sound is all WebAudio synth: whistles, kick thumps, crowd swells. No audio
  files.

## Structure

- `game/index.html` — page shell, canvas, scoreboard
- `game/src/config.js` — constants, teams, pitch layout, timing
- `game/src/world.js` — game state, ball physics, keeper AI, win/draw logic
- `game/src/input.js` — keys, click-to-move, pass/shoot aiming
- `game/src/render.js` — painting the pitch, players, ball trail, crowd
- `game/src/audio.js` — WebAudio synth sounds
- `game/src/shots.js` — deterministic `?shot=` scenes for screenshots
- `game/src/main.js` — game loop, wiring
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the kit's copy, unchanged

## Screenshots

Four real renders of the game's own code (`?shot=1..4`): kick-off, Raka
dribbling past a defender, the shot with the keeper diving, and the winning
goal with confetti.

## License

MIT — see `LICENSE`.
