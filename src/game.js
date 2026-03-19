// ===== GAME CORE =====
// Owns the game loop, state machine, collision detection, and UI wiring.

import { InputHandler }            from './input.js';
import { LaneManager, TILE, COLS,
         LANE_GRASS, LANE_ROAD, LANE_WATER } from './lanes.js';
import { Player }                  from './entities.js';
import { Renderer }                from './renderer.js';

// ---- Game states ----
const STATE_START    = 'start';
const STATE_PLAYING  = 'playing';
const STATE_DEAD     = 'dead';      // death animation playing
const STATE_GAMEOVER = 'gameover';  // score screen shown

// How long the death animation runs before showing game-over
const DEATH_ANIM_DURATION = 1.4; // seconds

// Starting column (centre)
const START_COL = Math.floor(COLS / 2);
const START_ROW = 0;

export class Game {
  constructor() {
    // Canvas setup
    this.canvas = document.getElementById('game-canvas');
    this.ctx    = this.canvas.getContext('2d');

    // Core systems
    this.input    = new InputHandler();
    this.lanesMgr = null;
    this.player   = null;
    this.renderer = new Renderer(this.canvas);

    // State
    this.state          = STATE_START;
    this.score          = 0;
    this.bestScore      = parseInt(localStorage.getItem('crossy_best') ?? '0', 10);
    this.deathTimer     = 0;
    this.deathReason    = '';

    // Timing
    this._lastTime = 0;
    this._raf      = null;

    // UI elements
    this._scoreEl     = document.getElementById('score-display');
    this._bestEl      = document.getElementById('best-display');
    this._startScreen = document.getElementById('start-screen');
    this._gameoverScreen = document.getElementById('gameover-screen');
    this._goScoreEl   = document.getElementById('go-score');
    this._goBestEl    = document.getElementById('go-best');
    this._goReasonEl  = document.getElementById('death-reason');
    this._newBestBanner = document.getElementById('new-best-banner');

    // Buttons
    document.getElementById('btn-start').addEventListener('click',   () => this.startGame());
    document.getElementById('btn-restart').addEventListener('click', () => this.startGame());

    // Touch controls
    document.querySelectorAll('.touch-btn').forEach(btn => {
      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.input.pushDirection(btn.dataset.dir);
      }, { passive: false });
      // Also support mouse for desktop testing
      btn.addEventListener('mousedown', () => {
        this.input.pushDirection(btn.dataset.dir);
      });
    });

    // Resize — debounced to avoid thrashing layout during window drag
    this._resizeDebounceTimer = null;
    this._resizeHandler = () => {
      clearTimeout(this._resizeDebounceTimer);
      this._resizeDebounceTimer = setTimeout(() => this._onResize(), 100);
    };
    window.addEventListener('resize', this._resizeHandler);
    this._onResize();

    // Show/hide touch controls based on device
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      document.getElementById('touch-controls').classList.add('visible');
    }

    // Update best score display
    this._updateBestDisplay();

    // Start the render loop immediately (even on start screen)
    this._loop(0);
  }

  // ---- Game lifecycle ----

  startGame() {
    this.input.clearQueue();
    this.score       = 0;
    this.deathTimer  = 0;
    this.deathReason = '';

    // Reset systems
    this.lanesMgr = new LaneManager();
    this.player   = new Player(START_COL, START_ROW);

    // Camera: start at spawn
    this.renderer.cameraY = this.player.worldY - this.canvas.height * 0.58;

    this._setState(STATE_PLAYING);
    this._updateScoreDisplay();
  }

  _setState(s) {
    this.state = s;

    this._startScreen.classList.toggle('hidden', s !== STATE_START);
    this._gameoverScreen.classList.toggle('hidden', s !== STATE_GAMEOVER);
    document.getElementById('hud').style.visibility =
      (s === STATE_PLAYING || s === STATE_DEAD) ? 'visible' : 'hidden';
  }

  // ---- Main loop ----

  _loop(timestamp) {
    this._raf = requestAnimationFrame(this._loop.bind(this));

    const dt = Math.min((timestamp - this._lastTime) / 1000, 0.05);
    this._lastTime = timestamp;

    if (this.state === STATE_PLAYING || this.state === STATE_DEAD) {
      this._update(dt);
    }

    this._draw(dt);
  }

  _update(dt) {
    const p = this.player;

    // Process input
    if (this.state === STATE_PLAYING && !p.dead) {
      const dir = this.input.consume();
      if (dir) {
        p.hop(dir, COLS);
      }
    }

    // Update player
    p.update(dt);

    // Update lanes / obstacles
    this.lanesMgr.update(dt);

    // Ensure new lanes are generated ahead
    this.lanesMgr.ensureUpTo(p.row + 15);
    this.lanesMgr.prune(p.row);

    // Update camera
    this.renderer.updateCamera(p.worldY, this.canvas.height, dt);
    this.renderer.updateParticles(dt);

    // Forward camera pressure — player scrolled off the bottom = die
    if (p.worldY > this.renderer.cameraY + this.canvas.height + TILE) {
      this._killPlayer('scroll');
    }

    // Collision detection (only while playing)
    if (this.state === STATE_PLAYING) {
      this._checkCollisions();
      this._updateScore();
    }

    // Death animation timeout
    if (this.state === STATE_DEAD) {
      this.deathTimer += dt;
      if (this.deathTimer >= DEATH_ANIM_DURATION) {
        this._showGameOver();
      }
    }
  }

  _checkCollisions() {
    const p    = this.player;
    const lane = this.lanesMgr.getLane(p.row);
    if (!lane) return;

    const pb = p.getBounds();

    if (lane.type === LANE_ROAD) {
      p.onLog    = false;
      p.rideVelX = 0;

      for (const car of lane.obstacles) {
        if (rectsOverlap(pb, car.getBounds())) {
          this._killPlayer('car');
          return;
        }
      }

    } else if (lane.type === LANE_WATER) {
      // Must be on a log; check each log
      let riding = false;
      for (const log of lane.obstacles) {
        const lb = log.getBounds();
        if (rectsOverlap(pb, lb)) {
          riding     = true;
          p.rideVelX = log.speed * log.dir;
          break;
        }
      }
      p.onLog = riding;

      // Fell in water? Respect grace window so landing-on-log isn't penalised
      if (!riding && !p.isHopping && p._waterGrace <= 0) {
        this._killPlayer('water');
        return;
      }

      // Carried off-screen by log?
      if (p.col < 0 || p.col >= COLS) {
        this._killPlayer('water');
        return;
      }

    } else {
      // Grass — safe
      p.onLog    = false;
      p.rideVelX = 0;
    }
  }

  _updateScore() {
    const newScore = Math.max(0, this.player.row - START_ROW);
    if (newScore > this.score) {
      this.score = newScore;
      this._updateScoreDisplay();
    }
  }

  _killPlayer(reason) {
    if (this.player.dead) return;
    this.deathReason = reason;
    this.player.die(reason);
    this.renderer.spawnDeathParticles(this.player.worldX, this.player.worldY, reason);
    this._setState(STATE_DEAD);
  }

  _showGameOver() {
    const isNewBest = this.score > this.bestScore;
    if (isNewBest) {
      this.bestScore = this.score;
      localStorage.setItem('crossy_best', String(this.bestScore));
    }

    this._goScoreEl.textContent = this.score;
    this._goBestEl.textContent  = this.bestScore;
    const deathMessages = {
      car:    'Hit by a car!',
      water:  'Fell in the water!',
      scroll: 'Left behind!',
    };
    this._goReasonEl.textContent =
      deathMessages[this.deathReason] ?? 'Game over!';

    this._newBestBanner.style.display = isNewBest ? 'block' : 'none';

    this._updateBestDisplay();
    this._setState(STATE_GAMEOVER);
  }

  // ---- Rendering ----

  _draw(dt) {
    const { width: w, height: h } = this.canvas;

    if (this.state === STATE_START) {
      // Animate a preview behind the start screen
      this.ctx.fillStyle = '#1a6b4e';
      this.ctx.fillRect(0, 0, w, h);
      return;
    }

    this.renderer.draw(this.lanesMgr, this.player, w, h, dt);
  }

  // ---- UI helpers ----

  _updateScoreDisplay() {
    this._scoreEl.textContent = this.score;
    // Trigger pop animation
    this._scoreEl.classList.remove('score-pop');
    // Force reflow so the animation restarts even if called in rapid succession
    void this._scoreEl.offsetWidth;
    this._scoreEl.classList.add('score-pop');
  }

  _updateBestDisplay() {
    this._bestEl.textContent = `BEST: ${this.bestScore}`;
  }

  // ---- Resize ----

  _onResize() {
    const container = document.getElementById('game-container');
    const cw = container.clientWidth;
    const ch = container.clientHeight;

    // Keep a fixed logical width; scale height proportionally
    // Target: 704px wide (11 tiles × 64px)
    const logicalW = COLS * TILE;
    const scale    = Math.min(cw / logicalW, ch / 600, 1.6);
    const displayW = Math.round(logicalW * scale);
    const displayH = Math.round(ch);

    // Canvas sizing is delegated entirely to renderer.resize(); only CSS display
    // dimensions are set here to avoid writing canvas.width/height twice.
    this.canvas.style.width  = `${displayW}px`;
    this.canvas.style.height = `${displayH}px`;

    this.renderer.resize(logicalW, Math.round(ch / scale));
  }
}

// ---- AABB overlap test ----
function rectsOverlap(a, b) {
  return !(
    a.x + a.w <= b.x ||
    b.x + b.w <= a.x ||
    a.y + a.h <= b.y ||
    b.y + b.h <= a.y
  );
}
