// ===== PLAYER / FROG ENTITY =====
// Handles hop animation, position tracking, and rendering.

import { TILE, COLS, LANE_WATER } from './lanes.js';
import { lerp } from './math.js';

// Player size relative to tile
const PLAYER_SIZE = TILE * 0.72;

// Hop animation duration in seconds
const HOP_DURATION = 0.14;

// Maximum allowed distance the player can move backward (in lane rows)
const MAX_BACKWARD_ROWS = 3;

export class Player {
  /**
   * @param {number} startCol  - starting column (0-indexed)
   * @param {number} startRow  - starting row index
   */
  constructor(startCol, startRow) {
    // Grid position
    this.col = startCol;
    this.row = startRow;

    // World pixel position (centre of cell)
    this.worldX = this._colToWorldX(startCol);
    this.worldY = this._rowToWorldY(startRow);

    // Previous grid pos (for tracking max progress)
    this.maxRow = startRow;

    // Hop animation state
    this.isHopping   = false;
    this.hopProgress = 0;       // 0 → 1
    this.hopFromX    = this.worldX;
    this.hopFromY    = this.worldY;
    this.hopToX      = this.worldX;
    this.hopToY      = this.worldY;
    this.facing      = 'up';    // last direction faced

    // Riding state (set externally by game logic)
    this.onLog       = false;
    this.rideVelX    = 0;       // pixels/sec imparted by log

    // Death state
    this.dead        = false;
    this.deathType   = null;    // 'car' | 'water'
    this.deathAnim   = 0;       // 0 → 1

    // Squash & stretch
    this._squash     = 1;
    this._stretch    = 1;

    // Grace frames to avoid one-frame water death when landing on logs
    this._waterGrace = 0;
  }

  // --- Coordinate helpers ---
  _colToWorldX(col) { return col * TILE + TILE / 2; }
  _rowToWorldY(row) { return -row * TILE + TILE / 2; }

  // --- Public API ---

  /**
   * Request a hop in a direction.
   * Returns false if hop is ignored (mid-hop).
   * @param {'up'|'down'|'left'|'right'} dir
   * @param {number} totalCols
   */
  hop(dir, totalCols) {
    if (this.isHopping || this.dead) return false;

    let newCol = this.col;
    let newRow = this.row;

    switch (dir) {
      case 'up':    newRow += 1; this.facing = 'up';    break;
      case 'down':  newRow -= 1; this.facing = 'down';  break;
      case 'left':  newCol -= 1; this.facing = 'left';  break;
      case 'right': newCol += 1; this.facing = 'right'; break;
    }

    // Clamp row to never go below zero
    newRow = Math.max(0, newRow);

    // Clamp to lane columns
    newCol = Math.max(0, Math.min(totalCols - 1, newCol));

    // Prevent moving too far backward
    if (newRow < this.maxRow - MAX_BACKWARD_ROWS) return false;

    this.col = newCol;
    this.row = newRow;

    this.hopFromX    = this.worldX;
    this.hopFromY    = this.worldY;
    this.hopToX      = this._colToWorldX(newCol);
    this.hopToY      = this._rowToWorldY(newRow);
    this.isHopping   = true;
    this.hopProgress = 0;
    this._squash     = 0.75;  // initial squash on take-off
    this._stretch    = 1.3;

    return true;
  }

  update(dt) {
    if (this.dead) {
      this.deathAnim = Math.min(1, this.deathAnim + dt * 2.5);
      return;
    }

    if (this.isHopping) {
      this.hopProgress += dt / HOP_DURATION;
      if (this.hopProgress >= 1) {
        this.hopProgress = 1;
        const wasHopping = this.isHopping;
        this.isHopping   = false;
        this._squash     = 0.72; // more pronounced landing squash
        this._stretch    = 1.35;
        // Grant a time-based grace window when landing — collision check runs
        // before this frame can detect the log, so allow 80 ms to register ride
        if (wasHopping) {
          this._waterGrace = 0.08;
        }
      }

      // Ease in-out interpolation
      const t  = easeInOut(this.hopProgress);
      this.worldX = lerp(this.hopFromX, this.hopToX, t);
      this.worldY = lerp(this.hopFromY, this.hopToY, t);
    }

    // Recover squash/stretch
    this._squash  = lerp(this._squash,  1, dt * 12);
    this._stretch = lerp(this._stretch, 1, dt * 12);

    // Decrement water grace timer (time-based, not frame-based)
    if (this._waterGrace > 0) {
      this._waterGrace -= dt;
    }

    // Ride log drift
    if (this.onLog) {
      this.worldX += this.rideVelX * dt;
      // Update col to match
      this.col = Math.round((this.worldX - TILE / 2) / TILE);
      // Clamp to world bounds
      this.worldX = Math.max(TILE / 2, Math.min((COLS - 1) * TILE + TILE / 2, this.worldX));
    }

    // Track max row reached
    if (this.row > this.maxRow) {
      this.maxRow = this.row;
    }
  }

  die(type) {
    if (this.dead) return;
    this.dead      = true;
    this.deathType = type;
    this.deathAnim = 0;
  }

  // World bounding box for collision
  getBounds() {
    const half = (PLAYER_SIZE * 0.7) / 2;
    return {
      x: this.worldX - half,
      y: this.worldY - half,
      w: half * 2,
      h: half * 2,
    };
  }

  draw(ctx, cameraY) {
    const sx = this.worldX;
    const sy = this.worldY - cameraY;

    ctx.save();
    ctx.translate(sx, sy);

    if (this.dead) {
      this._drawDead(ctx);
    } else {
      this._drawAlive(ctx);
    }

    ctx.restore();
  }

  _drawAlive(ctx) {
    // Arc height during hop
    let arcOffset = 0;
    if (this.isHopping) {
      arcOffset = Math.sin(this.hopProgress * Math.PI) * TILE * 0.55;
    }

    const sx = this._squash;
    const sy = this._stretch;
    const size = PLAYER_SIZE;

    ctx.save();
    ctx.translate(0, -arcOffset);
    ctx.scale(sx, 1 / sx * sy);

    // Shadow (on ground, not offset by arc)
    ctx.save();
    ctx.translate(0, arcOffset);
    ctx.scale(1, 0.3);
    const shadowAlpha = 0.15 + 0.15 * (1 - this.hopProgress);
    const shadowSize  = size * 0.55 * (1 - arcOffset / (TILE * 0.6) * 0.4);
    ctx.fillStyle = `rgba(0,0,0,${shadowAlpha})`;
    ctx.beginPath();
    ctx.ellipse(0, size / 2, shadowSize, shadowSize * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this._drawFrog(ctx, size);

    ctx.restore();
  }

  _drawFrog(ctx, size) {
    const half = size / 2;
    const bodyColor = '#5dc85d';
    const darkGreen = '#3a8a3a';
    const eyeWhite  = '#fffde0';
    const eyePupil  = '#222';

    // Determine rotation from facing
    let rot = 0;
    switch (this.facing) {
      case 'up':    rot = 0;              break;
      case 'down':  rot = Math.PI;        break;
      case 'left':  rot = -Math.PI / 2;  break;
      case 'right': rot = Math.PI / 2;   break;
    }
    ctx.rotate(rot);

    // Body
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, half * 0.88, half * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();

    // Belly
    ctx.fillStyle = '#a0e8a0';
    ctx.beginPath();
    ctx.ellipse(0, half * 0.1, half * 0.5, half * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Back leg bumps (at bottom when facing up)
    ctx.fillStyle = darkGreen;
    ctx.beginPath();
    ctx.ellipse(-half * 0.6, half * 0.7, half * 0.38, half * 0.25, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse( half * 0.6, half * 0.7, half * 0.38, half * 0.25,  0.4, 0, Math.PI * 2);
    ctx.fill();

    // Front feet (at top)
    ctx.fillStyle = '#4db84d';
    ctx.beginPath();
    ctx.ellipse(-half * 0.55, -half * 0.78, half * 0.28, half * 0.18, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse( half * 0.55, -half * 0.78, half * 0.28, half * 0.18,  0.3, 0, Math.PI * 2);
    ctx.fill();

    // Eye sockets (bumps on top of head)
    ctx.fillStyle = darkGreen;
    ctx.beginPath();
    ctx.arc(-half * 0.38, -half * 0.62, half * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc( half * 0.38, -half * 0.62, half * 0.28, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = eyeWhite;
    ctx.beginPath();
    ctx.arc(-half * 0.38, -half * 0.66, half * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc( half * 0.38, -half * 0.66, half * 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Pupils
    ctx.fillStyle = eyePupil;
    ctx.beginPath();
    ctx.arc(-half * 0.38 + 2, -half * 0.66, half * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc( half * 0.38 + 2, -half * 0.66, half * 0.11, 0, Math.PI * 2);
    ctx.fill();

    // Smile
    ctx.strokeStyle = darkGreen;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -half * 0.25, half * 0.28, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  _drawDead(ctx) {
    const t = this.deathAnim;

    if (this.deathType === 'car') {
      // Spin and fly off
      ctx.rotate(t * Math.PI * 4);
      ctx.scale(1 - t * 0.8, 1 - t * 0.8);
      ctx.globalAlpha = 1 - t * 0.7;
      this._drawFrog(ctx, PLAYER_SIZE * (1 + t * 0.3));
    } else {
      // Sink into water
      ctx.translate(0, t * TILE * 0.5);
      ctx.globalAlpha = 1 - t;
      ctx.scale(1 - t * 0.3, 1 - t * 0.3);
      this._drawFrog(ctx, PLAYER_SIZE);

      // Ripple rings
      ctx.globalAlpha = (1 - t) * 0.6;
      ctx.strokeStyle = 'rgba(150,220,255,0.8)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const rippleT = (t + i * 0.25) % 1;
        ctx.beginPath();
        ctx.arc(0, 0, rippleT * TILE * 0.8, 0, Math.PI * 2);
        ctx.globalAlpha = (1 - rippleT) * 0.5;
        ctx.stroke();
      }
    }
  }
}

// ---- Math helpers ----
function easeInOut(t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; }
