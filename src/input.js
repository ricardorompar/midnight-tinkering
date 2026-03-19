// ===== INPUT HANDLER =====
// Manages keyboard and touch input, queues moves so rapid presses
// don't get swallowed when the player is mid-hop.

export class InputHandler {
  constructor() {
    this.queue = [];          // pending hop directions
    this.maxQueue = 4;        // max buffered inputs
    this._keys = new Set();
    this._bound = {};

    this._bound.keydown = this._onKeyDown.bind(this);
    window.addEventListener('keydown', this._bound.keydown);
  }

  // Map key to direction string
  _keyToDir(key) {
    switch (key) {
      case 'ArrowUp':    case 'w': case 'W': return 'up';
      case 'ArrowDown':  case 's': case 'S': return 'down';
      case 'ArrowLeft':  case 'a': case 'A': return 'left';
      case 'ArrowRight': case 'd': case 'D': return 'right';
      default: return null;
    }
  }

  _onKeyDown(e) {
    const dir = this._keyToDir(e.key);
    if (!dir) return;
    e.preventDefault();
    this._enqueue(dir);
  }

  // Called by touch buttons
  pushDirection(dir) {
    this._enqueue(dir);
  }

  _enqueue(dir) {
    if (this.queue.length < this.maxQueue) {
      this.queue.push(dir);
    }
  }

  // Returns next queued direction or null
  consume() {
    return this.queue.shift() ?? null;
  }

  clearQueue() {
    this.queue = [];
  }

  destroy() {
    window.removeEventListener('keydown', this._bound.keydown);
  }
}
