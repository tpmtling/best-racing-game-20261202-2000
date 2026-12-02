# Ember Ridge Rush

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/tpmtling/best-racing-game-20261202-2000/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/tpmtling/best-racing-game-20261202-2000/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

An original top-down racing game for the [best racing game bounty](https://make.fun/c/best-racing-game-20261202-2000) on make.fun. It runs in a desktop browser from its own static files, with no network request.

## How to play

Race 3 laps around the Ember Ridge Circuit against Vex, Juno and Pip. Brake early for the hairpin, cut the S-curves, and hit the gold boost pads on the straights.

- **Lap counter, position, timer and best lap** — top of the screen; speed and a boost meter bottom right; a live minimap bottom left.
- **Boost pads** — two gold chevron strips on the straights. Roll over one for a 1.25 s kick.
- **Handbrake drift** — hold `Space` through a corner to slide; the slide reads as tyre smoke, and costs speed if you overcook it.
- **Off track** — grass slows the car hard, so the racing line matters.

**Controls:** ↑ ↓ ← → or W / A / S / D to drive, `Space` to handbrake, `P` to pause, `R` to restart, `M` to mute, `Enter` to start. Engine hum and skid are synthesized live with WebAudio — no audio files.

## Layout

- `game/` — the playable game as static files (`index.html` plus `src/` modules; no libraries, no assets fetched from anywhere).
  - `src/config.js` — tuning and world constants; `src/track.js` — the loop, lap gates and scenery; `src/cars.js` — car physics and the rival autopilot; `src/race.js` — screens, timing, positions; `src/render.js` — all drawing; `src/input.js` — keys; `src/audio.js` — synth sound; `src/shots.js` — deterministic screenshot scenes.
- `screenshots/` — four real renders of the game's own code: the race cover, the title, a drift through the pack, and the results.
- `main.ts` — the entry program (Node 22, standard library only): it copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## Play it locally

Serve `game/` with any static server and open `index.html` in desktop Chrome. For example, from this directory:

```sh
cd game && python3 -m http.server 8080
```

Then open http://localhost:8080. No build step, no install.

## License

MIT — see [LICENSE](LICENSE).
