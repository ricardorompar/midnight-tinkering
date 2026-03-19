// ===== LANE & OBSTACLE GENERATION =====
// Each Lane knows its type, y-position in world space, and owns
// its own obstacles (cars or logs).

// ---- Constants ----
export const TILE  = 64;   // pixels per grid cell (world space)
export const COLS  = 11;   // visible columns; world width = COLS * TILE

// Lane types
export const LANE_GRASS = 'grass';
export const LANE_ROAD  = 'road';
export const LANE_WATER = 'water';

// ---- Colour palettes ----
const GRASS_COLORS  = ['#4a7c59', '#3d6b4a', '#527a5f', '#456b52'];
const ROAD_COLORS   = ['#4a4a55', '#3e3e4a', '#55555f'];
const WATER_COLORS  = ['#1a6b9a', '#155884', '#1e7db5', '#155f8a'];

// Car colour pool
const CAR_COLORS = [
  '#e74c3c', '#e67e22', '#f1c40f', '#2ecc71',
  '#3498db', '#9b59b6', '#1abc9c', '#e91e63',
  '#ff5722', '#00bcd4',
];

// Log colour
const LOG_COLOR      = '#8B5E3C';
const LOG_DARK_COLOR = '#6B4423';

// -----------------------------------------------
// Utility
// -----------------------------------------------
function rng(min, max) {
  return Math.random() * (max - min) + min;
}
function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// -----------------------------------------------
// Car Entity
// -----------------------------------------------
export class Car {
  constructor(laneY, speed, direction, color, width) {
    this.laneY     = laneY;         // world Y of the lane centre
    this.speed     = speed;         // px/sec
    this.dir       = direction;     // 1 = right, -1 = left
    this.color     = color;
    this.w         = width;         // car width in px
    this.h         = TILE * 0.65;   // car height
    // Start just off-screen
    const worldW   = COLS * TILE;
    this.x         = direction > 0 ? -width - rng(0, worldW) : worldW + rng(0, worldW);
    this.y         = laneY - this.h / 2;
  }

  update(dt) {
    this.x += this.speed * this.dir * dt;
    const worldW = COLS * TILE;
    // Wrap around
    if (this.dir > 0 && this.x > worldW + this.w + 20) {
      this.x = -this.w - rng(20, 80);
    } else if (this.dir < 0 && this.x < -this.w - 20) {
      this.x = worldW + rng(20, 80);
    }
  }

  // Axis-aligned bounding box (shrunk slightly for forgiveness)
  getBounds() {
    const margin = 6;
    return {
      x: this.x + margin,
      y: this.y + margin,
      w: this.w - margin * 2,
      h: this.h - margin * 2,
    };
  }
}

// -----------------------------------------------
// Log Entity
// -----------------------------------------------
export class Log {
  constructor(laneY, speed, direction, width) {
    this.laneY  = laneY;
    this.speed  = speed;
    this.dir    = direction;
    this.w      = width;
    this.h      = TILE * 0.72;
    const worldW = COLS * TILE;
    this.x      = direction > 0 ? -width - rng(0, worldW * 0.5) : worldW + rng(0, worldW * 0.5);
    this.y      = laneY - this.h / 2;
  }

  update(dt) {
    this.x += this.speed * this.dir * dt;
    const worldW = COLS * TILE;
    if (this.dir > 0 && this.x > worldW + this.w + 20) {
      this.x = -this.w - rng(40, 120);
    } else if (this.dir < 0 && this.x < -this.w - 20) {
      this.x = worldW + rng(40, 120);
    }
  }

  getBounds() {
    const margin = 6;
    return {
      x: this.x + margin,
      y: this.y + margin,
      w: this.w - margin * 2,
      h: this.h - margin * 2,
    };
  }
}

// -----------------------------------------------
// Lane
// -----------------------------------------------
export class Lane {
  /**
   * @param {string} type  - LANE_GRASS | LANE_ROAD | LANE_WATER
   * @param {number} index - row index (0 = start row, increases going "up" / north)
   */
  constructor(type, index) {
    this.type    = type;
    this.index   = index;
    // World Y: row 0 is at y=0, higher rows have smaller (more negative) y
    this.worldY  = -index * TILE;
    this.color   = this._pickColor();
    this.obstacles = [];
    this._buildObstacles();
  }

  _pickColor() {
    switch (this.type) {
      case LANE_GRASS: return pick(GRASS_COLORS);
      case LANE_ROAD:  return pick(ROAD_COLORS);
      case LANE_WATER: return pick(WATER_COLORS);
    }
  }

  _buildObstacles() {
    if (this.type === LANE_ROAD) {
      this._buildCars();
    } else if (this.type === LANE_WATER) {
      this._buildLogs();
    }
  }

  _buildCars() {
    const dir    = Math.random() < 0.5 ? 1 : -1;
    const baseSpeed = rng(120, 260);
    const depthScale = Math.min(1 + this.index * 0.004, 350 / baseSpeed);
    const speed  = Math.min(baseSpeed * depthScale, 350);
    const count  = Math.floor(rng(2, 5));
    const carW   = TILE * rng(1.2, 2.4);
    const color  = pick(CAR_COLORS);
    const laneCenter = this.worldY + TILE / 2;

    for (let i = 0; i < count; i++) {
      const c = new Car(laneCenter, speed * rng(0.85, 1.15), dir, color, carW);
      // Space them out initially
      c.x = dir > 0
        ? -carW - i * rng(180, 320)
        : COLS * TILE + i * rng(180, 320);
      this.obstacles.push(c);
    }
  }

  _buildLogs() {
    const dir    = Math.random() < 0.5 ? 1 : -1;
    const speed  = rng(60, 130);
    const count  = Math.floor(rng(2, 4));
    const logW   = TILE * rng(1.8, 3.2);
    const laneCenter = this.worldY + TILE / 2;

    for (let i = 0; i < count; i++) {
      const l = new Log(laneCenter, speed, dir, logW);
      l.x = dir > 0
        ? -logW - i * rng(200, 380)
        : COLS * TILE + i * rng(200, 380);
      this.obstacles.push(l);
    }
  }

  update(dt) {
    for (const obs of this.obstacles) {
      obs.update(dt);
    }
  }

  // Draw this lane onto the canvas context.
  // cameraY = world Y that maps to screen top
  draw(ctx, cameraY, canvasW, canvasH) {
    const screenY = this.worldY - cameraY;
    if (screenY > canvasH || screenY + TILE < 0) return; // culled

    // Lane background
    ctx.fillStyle = this.color;
    ctx.fillRect(0, screenY, canvasW, TILE);

    // Lane decorations
    if (this.type === LANE_GRASS) {
      this._drawGrassDetails(ctx, screenY, canvasW);
    } else if (this.type === LANE_ROAD) {
      this._drawRoadDetails(ctx, screenY, canvasW);
      this._drawCars(ctx, cameraY, canvasH, canvasW);
    } else if (this.type === LANE_WATER) {
      this._drawWaterDetails(ctx, screenY, canvasW);
      this._drawLogs(ctx, cameraY, canvasH, canvasW);
    }
  }

  _drawGrassDetails(ctx, screenY, canvasW) {
    // Subtle darker stripe at lane bottom
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, screenY + TILE - 4, canvasW, 4);

    // Random-ish tufts (seeded by lane index so they don't shimmer)
    const seed = this.index * 7919;
    const rngS = (n) => ((Math.sin(seed + n) * 43758.5453) % 1 + 1) % 1;

    for (let c = 0; c < COLS; c++) {
      if (rngS(c * 3) > 0.55) continue;
      const x = c * TILE + rngS(c * 3 + 1) * (TILE - 12) + 4;
      const y = screenY + rngS(c * 3 + 2) * (TILE - 18) + 6;
      const h = 8 + rngS(c) * 8;
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.ellipse(x, y + h, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rngS(c * 5) > 0.5 ? '#2d5a3d' : '#3a6b45';
      // Three blades
      for (let b = -1; b <= 1; b++) {
        ctx.beginPath();
        ctx.moveTo(x + b * 3, y + h);
        ctx.lineTo(x + b * 5 - 2, y);
        ctx.lineTo(x + b * 5 + 2, y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  _drawRoadDetails(ctx, screenY, canvasW) {
    // Side kerbs
    ctx.fillStyle = '#888';
    ctx.fillRect(0, screenY, canvasW, 4);
    ctx.fillRect(0, screenY + TILE - 4, canvasW, 4);

    // Dashed centre line
    ctx.strokeStyle = '#ffff00';
    ctx.lineWidth   = 2;
    ctx.setLineDash([18, 14]);
    ctx.beginPath();
    ctx.moveTo(0, screenY + TILE / 2);
    ctx.lineTo(canvasW, screenY + TILE / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  _drawWaterDetails(ctx, screenY, canvasW) {
    // Wave stripes
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    const waveH = 6;
    const waveStep = 20;
    for (let y = screenY + 10; y < screenY + TILE - waveH; y += waveStep) {
      ctx.fillRect(0, y, canvasW, waveH);
    }
    // Edge darkening
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, screenY, canvasW, 5);
    ctx.fillRect(0, screenY + TILE - 5, canvasW, 5);
  }

  _drawCars(ctx, cameraY, canvasH, canvasW) {
    for (const car of this.obstacles) {
      const sx = car.x;
      const sy = car.y - cameraY;
      if (sx + car.w < -20 || sx > canvasW + 20) continue;
      this._renderCar(ctx, car, sx, sy);
    }
  }

  _renderCar(ctx, car, sx, sy) {
    const w = car.w;
    const h = car.h;
    const r = 8; // corner radius

    // Body shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.roundRect(sx + 4, sy + 4, w, h, r);
    ctx.fill();

    // Car body
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(sx, sy, w, h, r);
    ctx.fill();

    // Roof / cabin highlight
    const roofX = sx + w * 0.22;
    const roofW = w * 0.56;
    const roofY = sy + h * 0.18;
    const roofH = h * 0.42;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.roundRect(roofX, roofY, roofW, roofH, 5);
    ctx.fill();

    // Windshields
    ctx.fillStyle = 'rgba(150,220,255,0.55)';
    // Front
    ctx.beginPath();
    ctx.roundRect(roofX + (car.dir > 0 ? roofW * 0.5 : 0), roofY + 2, roofW * 0.45, roofH - 4, 4);
    ctx.fill();
    // Rear
    ctx.fillStyle = 'rgba(150,220,255,0.35)';
    ctx.beginPath();
    ctx.roundRect(roofX + (car.dir > 0 ? 2 : roofW * 0.5), roofY + 2, roofW * 0.45, roofH - 4, 4);
    ctx.fill();

    // Wheels
    const wheelR = h * 0.22;
    const wheelY = sy + h - wheelR * 0.6;
    const wheelXs = car.dir > 0
      ? [sx + wheelR + 4, sx + w - wheelR - 4]
      : [sx + wheelR + 4, sx + w - wheelR - 4];
    ctx.fillStyle = '#222';
    for (const wx of wheelXs) {
      ctx.beginPath();
      ctx.arc(wx, wheelY, wheelR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#555';
      ctx.beginPath();
      ctx.arc(wx, wheelY, wheelR * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#222';
    }

    // Headlights / taillights
    const lightY = sy + h * 0.55;
    const frontX = car.dir > 0 ? sx + w - 7 : sx + 7;
    const rearX  = car.dir > 0 ? sx + 7     : sx + w - 7;

    // Headlights (yellow)
    ctx.fillStyle = '#fffde0';
    ctx.shadowColor = '#ffe066';
    ctx.shadowBlur  = 8;
    ctx.beginPath();
    ctx.arc(frontX, lightY - 5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(frontX, lightY + 5, 4, 0, Math.PI * 2);
    ctx.fill();

    // Taillights (red)
    ctx.fillStyle = '#ff3333';
    ctx.shadowColor = '#ff0000';
    ctx.beginPath();
    ctx.arc(rearX, lightY - 5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rearX, lightY + 5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur  = 0;
    ctx.shadowColor = 'transparent';
  }

  _drawLogs(ctx, cameraY, canvasH, canvasW) {
    for (const log of this.obstacles) {
      const sx = log.x;
      const sy = log.y - cameraY;
      if (sx + log.w < -20 || sx > canvasW + 20) continue;
      this._renderLog(ctx, log, sx, sy);
    }
  }

  _renderLog(ctx, log, sx, sy) {
    const w = log.w;
    const h = log.h;
    const r = h / 2;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.roundRect(sx + 3, sy + 3, w, h, r);
    ctx.fill();

    // Log body
    ctx.fillStyle = LOG_COLOR;
    ctx.beginPath();
    ctx.roundRect(sx, sy, w, h, r);
    ctx.fill();

    // Wood grain lines
    ctx.strokeStyle = LOG_DARK_COLOR;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    for (let i = 1; i < 3; i++) {
      const lineY = sy + (h / 3) * i;
      ctx.beginPath();
      ctx.moveTo(sx + r, lineY);
      ctx.lineTo(sx + w - r, lineY);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // End caps (tree rings)
    ctx.fillStyle = LOG_DARK_COLOR;
    ctx.beginPath();
    ctx.arc(sx + r, sy + h / 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = LOG_COLOR;
    ctx.beginPath();
    ctx.arc(sx + r, sy + h / 2, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = LOG_DARK_COLOR;
    ctx.beginPath();
    ctx.arc(sx + r, sy + h / 2, r * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = LOG_DARK_COLOR;
    ctx.beginPath();
    ctx.arc(sx + w - r, sy + h / 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = LOG_COLOR;
    ctx.beginPath();
    ctx.arc(sx + w - r, sy + h / 2, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = LOG_DARK_COLOR;
    ctx.beginPath();
    ctx.arc(sx + w - r, sy + h / 2, r * 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Top shine
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(sx + r * 0.8, sy + h * 0.1, w - r * 1.6, h * 0.3, 4);
    ctx.fill();
  }
}

// -----------------------------------------------
// LaneManager — procedurally generates and manages lanes
// -----------------------------------------------
export class LaneManager {
  constructor() {
    this.lanes = new Map(); // index -> Lane

    // Always start with some safe grass rows
    this._lastGenerated = -1;
    this._safeZoneRows  = 4; // initial grass rows at bottom

    // Generate starting area
    for (let i = 0; i < 20; i++) {
      this._generateLane(i);
    }
  }

  // Ensure lanes exist up to `topIndex`
  ensureUpTo(topIndex) {
    for (let i = this._lastGenerated + 1; i <= topIndex + 12; i++) {
      this._generateLane(i);
    }
  }

  _generateLane(index) {
    if (this.lanes.has(index)) return;
    this._lastGenerated = Math.max(this._lastGenerated, index);

    let type;
    if (index < this._safeZoneRows) {
      type = LANE_GRASS;
    } else {
      type = this._pickLaneType(index);
    }

    this.lanes.set(index, new Lane(type, index));
  }

  // Weighted random lane type with no-repeat rules
  _pickLaneType(index) {
    // Keep the first several rows safe (no water or roads near the start)
    if (index <= 5) return LANE_GRASS;

    // Look at recent history to avoid ugly repeats
    const recent = [];
    for (let i = 1; i <= 4; i++) {
      const prev = this.lanes.get(index - i);
      if (prev) recent.push(prev.type);
    }

    const roadCount  = recent.filter(t => t === LANE_ROAD).length;
    const waterCount = recent.filter(t => t === LANE_WATER).length;

    // Prevent more than 3 consecutive roads or 2 consecutive water
    if (roadCount  >= 3) return LANE_GRASS;
    if (waterCount >= 2) return LANE_GRASS;

    // After water, always put a grass buffer
    if (recent[0] === LANE_WATER) return LANE_GRASS;

    // Weighted random
    const r = Math.random();
    if (r < 0.30) return LANE_GRASS;
    if (r < 0.65) return LANE_ROAD;
    return LANE_WATER;
  }

  getLane(index) {
    return this.lanes.get(index);
  }

  update(dt) {
    for (const lane of this.lanes.values()) {
      lane.update(dt);
    }
  }

  // Remove lanes far behind the player to save memory
  prune(playerIndex) {
    for (const [idx] of this.lanes) {
      if (idx < playerIndex - 20) {
        this.lanes.delete(idx);
      }
    }
  }

  draw(ctx, cameraY, canvasW, canvasH) {
    // Draw in order (back to front is fine since lanes don't overlap)
    for (const lane of this.lanes.values()) {
      lane.draw(ctx, cameraY, canvasW, canvasH);
    }
  }
}
