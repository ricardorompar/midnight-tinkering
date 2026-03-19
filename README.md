# Crossy Road — Browser Edition

A Crossy Road-style browser game built with vanilla HTML5 Canvas and JavaScript (ES Modules). No dependencies, no build step — just open `index.html` and play.

## Gameplay

- Hop your frog across roads and rivers to score points
- Avoid cars on roads
- Ride logs across water — fall in and it's game over
- Score increases for every new row reached
- Lanes are infinitely generated ahead of you

## Controls

| Action | Keys |
|--------|------|
| Hop Up | Arrow Up / W |
| Hop Down | Arrow Down / S |
| Hop Left | Arrow Left / A |
| Hop Right | Arrow Right / D |

On mobile, use the on-screen D-pad.

## Play Online

Deployed on GitHub Pages: `https://<your-username>.github.io/crossy-road/`

## Run Locally

No build step required:

```bash
# Option 1: Python
python3 -m http.server 8080
# Then open http://localhost:8080

# Option 2: Node
npx serve .
# Then open the provided URL

# Option 3: VS Code
# Install the "Live Server" extension and click "Go Live"
```

> **Note**: The game uses ES Modules, so it must be served over HTTP — opening `index.html` directly from the filesystem (`file://`) will not work due to CORS restrictions on module imports.

## Project Structure

```
crossy-road/
├── index.html              # Entry point + HTML shell
├── styles/
│   └── main.css            # All styles (game, HUD, screens)
├── src/
│   ├── game.js             # Game loop, state machine, collision
│   ├── entities.js         # Player / frog with hop animation
│   ├── lanes.js            # Lane & obstacle (car/log) generation
│   ├── renderer.js         # Camera, background, particle effects
│   └── input.js            # Keyboard + touch input with queue
├── .github/
│   └── workflows/
│       └── deploy.yml      # GitHub Pages auto-deploy
├── .gitignore
└── README.md
```

## Deploy to GitHub Pages

### Automatic (GitHub Actions)

1. Push this repo to GitHub
2. Go to **Settings → Pages**
3. Set **Source** to `GitHub Actions`
4. Push to `main` — the workflow in `.github/workflows/deploy.yml` handles the rest

The game will be live at `https://<username>.github.io/<repo-name>/`

### Manual

1. Go to **Settings → Pages**
2. Set **Source** to `Deploy from a branch`
3. Select `main` branch, `/ (root)` folder
4. Save — GitHub will deploy automatically within a minute

## Tech Stack

- **Rendering**: HTML5 Canvas 2D API
- **Language**: Vanilla JavaScript (ES2020 modules)
- **Persistence**: `localStorage` for best score
- **Deployment**: GitHub Pages via GitHub Actions
- **Dependencies**: None

## Features

- Procedurally generated infinite lanes (grass, road, water)
- Smooth hop animation with squash & stretch
- Arc trajectory during jumps
- Car & log collision detection with forgiving hit-boxes
- Log riding — player drifts with the log current
- Particle effects on death (explosion vs. splash)
- Smooth camera follow (upward scroll only)
- Mobile touch controls
- Best score persisted in localStorage
- New best indicator on game over screen
- `roundRect` polyfill for older browsers
