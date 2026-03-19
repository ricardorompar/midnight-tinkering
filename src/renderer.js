// ===== RENDERER =====
// Handles camera, background, particle effects, and orchestrates draw calls.

import { TILE, COLS } from './lanes.js';
import { lerp } from './math.js';

const WORLD_W = COLS * TILE;   // total world pixel width

// Sky gradient stops by "height" feel
const SKY_COLORS = [
  { stop: 0,   color: '#87CEEB' },
  { stop: 0.4, color: '#b0e0ff' },
  { stop: 1,   color: '#e8f8ff' },
];

export class Renderer {
  constructor(canvas) {
    this.canvas  = canvas;
    this.ctx     = canvas.getContext('2d');
    this.cameraY = 0;       // world Y at screen top
    this._targetCameraY = 0;

    // Particle system
    this._particles = [];

    // Stars / clouds for background ambience
    this._clouds = this._genClouds(12);
  }

  // ---- Public API ----

  resize(w, h) {
    this.canvas.width  = w;
    this.canvas.height = h;
  }

  /**
   * Smoothly follow the player upward.
   * @param {number} playerWorldY - player's current world Y
   * @param {number} canvasH
   */
  updateCamera(playerWorldY, canvasH, dt) {
    // Target: keep player at ~40% from top
    this._targetCameraY = playerWorldY - canvasH * 0.58;
    // Smooth lerp — only scroll up, never force scroll down
    if (this._targetCameraY < this.cameraY) {
      this.cameraY = lerp(this.cameraY, this._targetCameraY, Math.min(1, dt * 8));
    } else {
      // Gently drift back if player backs up
      this.cameraY = lerp(this.cameraY, this._targetCameraY, Math.min(1, dt * 4));
    }
  }

  spawnDeathParticles(worldX, worldY, type) {
    const count = type === 'car' ? 20 : 12;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 80 + Math.random() * 160;
      this._particles.push({
        x:     worldX,
        y:     worldY,
        vx:    Math.cos(angle) * speed,
        vy:    Math.sin(angle) * speed - (type === 'car' ? 120 : 40),
        size:  4 + Math.random() * 8,
        life:  1,
        decay: 1.5 + Math.random(),
        color: type === 'car'
          ? `hsl(${Math.random() * 30 + 10}, 90%, 55%)`
          : type === 'scroll'
            ? `hsl(0, 0%, ${50 + Math.random() * 30}%)`
            : `hsl(${Math.random() * 40 + 180}, 70%, 65%)`,
      });
    }
  }

  draw(laneManager, player, canvasW, canvasH, dt = 0) {
    const ctx = this.ctx;

    // Background
    this._drawBackground(ctx, canvasW, canvasH, dt);

    // Lanes (grass, road, water + obstacles)
    laneManager.draw(ctx, this.cameraY, canvasW, canvasH);

    // Grid cell highlight where player is (subtle)
    this._drawCellHighlight(ctx, player, canvasH);

    // Player
    player.draw(ctx, this.cameraY);

    // Particles
    this._drawParticles(ctx);

    // Screen flash on death
    if (player.dead && player.deathAnim < 0.4) {
      ctx.fillStyle = `rgba(255,80,80,${(0.4 - player.deathAnim) * 1.5})`;
      ctx.fillRect(0, 0, canvasW, canvasH);
    }
  }

  updateParticles(dt) {
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.x    += p.vx * dt;
      p.y    += p.vy * dt;
      p.vy   += 280 * dt; // gravity
      p.life -= p.decay * dt;
      if (p.life <= 0) this._particles.splice(i, 1);
    }
  }

  // ---- Private ----

  _drawBackground(ctx, w, h, dt) {
    // Solid sky gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    for (const s of SKY_COLORS) {
      grad.addColorStop(s.stop, s.color);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Clouds — advance and wrap
    for (const c of this._clouds) {
      c.x += c.vx * dt;
      if (c.x > w + 200) c.x = -200;
      this._drawCloud(ctx, c.x, c.y * h, c.scale, c.alpha);
    }
  }

  _genClouds(n) {
    return Array.from({ length: n }, () => ({
      x:     Math.random() * (this.canvas.width || 704),
      y:     Math.random() * 0.35,
      scale: 0.5 + Math.random() * 1.2,
      alpha: 0.4 + Math.random() * 0.4,
      vx:    Math.random() * 15 + 10,
    }));
  }

  _drawCloud(ctx, x, y, scale, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle   = '#fff';
    const r = 22 * scale;
    ctx.beginPath();
    ctx.arc(x,         y,     r * 0.8, 0, Math.PI * 2);
    ctx.arc(x + r,     y - r * 0.2, r, 0, Math.PI * 2);
    ctx.arc(x + r*2,   y,     r * 0.75, 0, Math.PI * 2);
    ctx.arc(x + r*0.8, y + r * 0.35, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawCellHighlight(ctx, player, canvasH) {
    if (player.dead) return;
    const sx = player.worldX - TILE / 2;
    const sy = -player.row * TILE - this.cameraY;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(sx, sy, TILE, TILE);
  }

  _drawParticles(ctx) {
    for (const p of this._particles) {
      const sy = p.y - this.cameraY;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle   = p.color;
      ctx.beginPath();
      ctx.arc(p.x, sy, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

