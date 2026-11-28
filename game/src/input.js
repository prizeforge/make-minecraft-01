// Keyboard and mouse input for Skyfall Isles. WASD moves, Space jumps, Shift sprints,
// number keys pick a hotbar slot, G flips gravity, R restarts, and the mouse looks
// around once the canvas holds the pointer lock. Clicking the canvas asks for the
// lock; Esc releases it and the game pauses.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.lookDX = 0;
    this.lookDY = 0;
    this.breakQueued = false;
    this.placeQueued = false;
    this.onLockChange = null;
    this.onAction = null; // (action: 'flip' | 'restart' | 'pause' | 'slot', value?) => void
    this.locked = false;

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyG') this.onAction?.('flip');
      if (e.code === 'KeyR') this.onAction?.('restart');
      if (e.code.startsWith('Digit')) {
        const slot = Number(e.code.slice(5)) - 1;
        if (slot >= 0 && slot < 8) this.onAction?.('slot', slot);
      }
      if (e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.lookDX += e.movementX;
      this.lookDY += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.onLockChange?.(this.locked);
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.locked) {
        this.requestLock();
        return;
      }
      if (e.button === 0) this.breakQueued = true;
      if (e.button === 2) this.placeQueued = true;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  requestLock() {
    this.canvas.requestPointerLock?.();
  }

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // The movement state for this frame. Jump reads the live key, so holding Space
  // keeps hopping; look deltas are consumed once per frame.
  poll() {
    const state = {
      forward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      back: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      jump: this.keys.has('Space'),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      lookDX: this.lookDX,
      lookDY: this.lookDY,
      breakBlock: this.breakQueued,
      placeBlock: this.placeQueued,
    };
    this.lookDX = 0;
    this.lookDY = 0;
    this.breakQueued = false;
    this.placeQueued = false;
    return state;
  }
}
