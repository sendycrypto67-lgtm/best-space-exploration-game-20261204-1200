# Starlight Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/sendycrypto67-lgtm/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/sendycrypto67-lgtm/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starlight Survey** is a complete space exploration game for the [make.fun bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200): fly the survey vessel **SS Kestrel** across the **Halcyon Reach**, scan and survey nine original worlds, mind your fuel, dodge the asteroid belts, and find the three hidden signals — each one changes how you fly.

## How to play

Serve `game/` with any static server and open it in a desktop browser:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

No build step, no network requests, no assets to download. Keyboard and mouse.

| Key | Action |
| --- | --- |
| WASD / arrows | Thrust (the ship drifts — thrust is a decision, not a rail) |
| SPACE | Brake |
| SHIFT | Boost (burns fuel faster) |
| E | Scan a world, then survey it; investigate a hidden signal; sell cargo while docked |
| Click a world / the minimap | Set course — a nav line shows distance and ETA |
| J | Jump drive, once you find the Silent Beacon (15 fuel) |
| P | Pause · M | Mute · R | Fly again |

## The game

- **Nine worlds worth reaching** — Thalassa, Ferrum, Verdant, Cinder, Glacies, Aurelia, Umbra, Zephyr and Nimbus — each with its own look, resource and survey value. A scan reveals the resource; a survey banks the credits, fills the cargo hold, and writes the find into the expedition log. Surveys are never quite routine: a rich vein pays half the value again, rough terrain costs hull.
- **The sector moves** — every world drifts slowly on its own orbit around its home point, so the layout and the best route change as you fly; faint orbital paths show where each world is headed. Skirt the sun's corona and your hull burns.
- **Fuel is the route decision** — thrust burns it, stations refuel and repair, and the gas giant Zephyr lets you scoop hydrogen in its turbulence. Run dry far from help and the expedition ends adrift.
- **Cargo is the second route decision** — each survey loads the hold with that world's resource (16u capacity). Sell at Haven Station for the base rate, or haul the load to far-off Relay Outpost for +25%.
- **Time matters** — solar flares arrive on a schedule and chew through hull; surveying all nine worlds fast earns a time bonus.
- **Discoveries change the next move** — the Silent Beacon grants a jump drive, the Cartographer's Vault grants a deep scanner, the Aegis Wreck halves asteroid damage.
- **Hazards** — two drifting asteroid belts, solar flares, and a hull that does not forgive.
- **Full loop** — title, play, pause, mission lost, and sector complete with a score breakdown; the best score is kept between visits.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/` — the playable game as static files: `index.html` plus `src/` modules, one clear job each (`config`, `random`, `world`, `input`, `audio`, `render`, `shots`, `main`).
- `screenshots/` — four real renders of the game's own code, staged by `?shot=` with a fixed seed (`shots.json` lists them).
- `LICENSE` — MIT.

## Screenshots

1. `1-survey.jpg` — the cover: scanning Ferrum mid-expedition, HUD, cargo and flare countdown live.
2. `2-discovery.jpg` — the Aegis Wreck found, Ablative Shield acquired, one world already surveyed, scanning Aurelia.
3. `3-complete.jpg` — sector complete: all nine worlds surveyed.
4. `4-title.jpg` — the title over Haven Station.

Screenshots are staged deterministically: `?shot=<name>&seed=7` plays the real rules forward with an autopilot (`game/src/shots.js`), so every frame is what a real game looks like.
