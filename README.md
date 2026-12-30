# Speed Glitch

![Speed Glitch Gameplay](docs/screenshots/hero-gameplay.png)

**Speed Glitch** is a self-contained, 60 FPS pseudo-3D retro arcade highway racer built in vanilla HTML, CSS, and JavaScript with zero external dependencies and zero build step. Pick from five distinct cars with unique top-speed, handling, and corner-drift physics, choose your traffic tier (`Easy`, `Medium`, or `Hard`), weave past rivals for **Near-Miss** combo streaks, charge your **Speed Glitch Boost**, and race across curving highways lined with procedurally generated retro city skylines, shifting day-to-sunset-to-night skies, a live track radar minimap, and synthesized Web Audio chiptune sound effects.

- **Live Demo:** `[Deploy on GitHub Pages or Vercel — link TBD]`

---

## Car Roster

Each car has a distinct acceleration, top-speed, steering/braking, curve-stability, and off-road drift profile:

| Car | Style | Speed | Handling | Drift |
| :--- | :--- | :---: | :---: | :---: |
| **CLASSIC** | Balanced all-rounder | 3 / 5 | 3 / 5 | 3 / 5 |
| **MUSCLE** | Heavy torque & wide slides | 4 / 5 | 2 / 5 | 4 / 5 |
| **SPEED** | Pure top-end velocity | 5 / 5 | 2 / 5 | 2 / 5 |
| **DRIFT** | Razor-sharp corner grip | 2 / 5 | 5 / 5 | 5 / 5 |
| **LUXURY** | Fast & composed touring | 4 / 5 | 4 / 5 | 2 / 5 |

![Speed Glitch Car Selection](docs/screenshots/car-select.png)

---

## Controls

| Key | Action |
| :--- | :--- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / Decelerate |
| `A` / `D` or `←` / `→` | Steer (also navigates car & difficulty selection) |
| `Space` / `Shift` | **Speed Glitch Boost** (hold when charged ≥ 25%) |
| `C` (or click prompt) | Insert Coin / Choose Difficulty |
| `P` / `Esc` | Pause / Resume Race |
| `R` | Quick Restart Race |
| `M` | Mute / Unmute Audio (persisted in `localStorage`) |

---

## Technical Highlights

- **60 FPS Fixed-Timestep Pseudo-3D Engine (`js/game.js`):** OutRun-style road segment projection (`project(camX, camY, camZ)`) running at a smooth `60 FPS` fixed timestep while preserving authentic arcade pacing, distinct `carSpeed` / `carHandling` / `carDrift` physics (centrifugal curve carving, off-road recovery, and passive coasting), 3-frame turn sprites + smooth `±3°` body lean, crash screen shake & `0.8 s` flicker immunity, and anti-blocking traffic AI across three difficulty tiers.
- **Speed Glitch Boost & Near-Miss Combos (`js/game.js`, `js/hud.js`):** Clean high-speed driving (boosted further by high-drift cornering) and close high-speed passes (`NEAR MISS +150` with `2x`, `3x` streak multipliers) charge the HUD Boost gauge; activating **Speed Glitch Boost** (`Space` / `Shift`) triggers an overdrive speed burst, pitched-up engine synth, and retro cyan/magenta edge speed lines on an overlay FX canvas.
- **Procedural 7-Archetype City Renderer (`js/buildings.js`):** Off-screen HTML5 Canvas generator with seeded deterministic randomness and sprite caching across 7 retro architectural archetypes (background skyscrapers, office towers, balcony apartments, storefronts, factories, hotels, and warehouses).
- **Zero-Dependency Web Audio Synth (`js/audio.js`):** Synthesized arcade chiptune theme loop, continuous RPM- and boost-scaled dual-oscillator engine hum, countdown beeps, dual-tone horn, crash crunch SFX, ascending near-miss chimes, boost surge, and finish/time-up fanfares — works 100% offline with persistent mute state.
- **Live Track Radar & Telemetry HUD (`js/minimap.js`, `js/hud.js`):** Real-time canvas minimap plotting upcoming road curvature and rival positions, animated SVG arc speedometer, Boost gauge, vertical track progress bar, and per-difficulty Best Lap, High Score, and Best Streak persistence via `localStorage`.
- **Responsive Arcade Cabinet Framing (`css/game.css`, `css/menu.css`):** Self-scaling `1280×720` playfield that centers cleanly across desktop viewports (`1440×900`, `1280×720`, and smaller screens) with zero overflow.

---

## Project Structure

```text
.
├── index.html                 # Intro & 5-car selection screen
├── game.html                  # Arcade racing cabinet screen
├── css/
│   ├── menu.css               # Intro & car-selection styles
│   └── game.css               # Cabinet, HUD, Boost, minimap & overlay styles
├── js/
│   ├── cars.js                # Car roster, asset manifest & localStorage records
│   ├── buildings.js           # Procedural 7-archetype canvas city generator
│   ├── minimap.js             # Live upcoming-track radar renderer
│   ├── audio.js               # Offline Web Audio API retro arcade synthesizer
│   ├── hud.js                 # Telemetry, Boost bar, Near-Miss toast & overlays
│   ├── menu.js                # Intro & keyboard/mouse car selection controller
│   └── game.js                # 60 FPS pseudo-3D engine, physics, Boost & traffic AI
├── assets/
│   ├── favicon.png
│   ├── cars/player/           # Player car sprites (classic, muscle, speed, drift, luxury)
│   ├── cars/npc/              # Rival traffic sprites
│   └── env/                   # Day/sunset/night skies, palm trees & finish banner
└── docs/screenshots/          # Gameplay & car-selection screenshots
```

---

## Running Locally

No build tools or package installs required. Serve the repository root with any static file server (or open `index.html` directly in your browser):

```bash
# Python 3
python -m http.server 8080

# or Node.js
npx serve .
```

Then open `http://localhost:8080/` in your browser.

---

## Credits

Created by:
- **Beomarc Andrew Cartoneros** ([@NotKaede-11](https://github.com/NotKaede-11))
- **John Miko** ([@quopiem](https://github.com/quopiem))
