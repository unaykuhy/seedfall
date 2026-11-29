// SEEDFALL — input: keyboard state, pointer lock, mouse look, left click mine,
// right click plant, seed selection 1-4, R restart, M mute, Esc release.

export class Input {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks; // {mine, plant, select, restart, mute, start, pause}
    this.keys = {};
    this.locked = false;

    document.addEventListener('keydown', (e) => {
      if (e.repeat) { e.preventDefault(); return; }
      this.keys[e.code] = true;
      switch (e.code) {
        case 'Enter': hooks.start(); break;
        case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4':
          hooks.select(Number(e.code.slice(5)) - 1); break;
        case 'KeyR': hooks.restart(); break;
        case 'KeyM': hooks.mute(); break;
        case 'Escape': if (this.locked) document.exitPointerLock(); break;
        default: break;
      }
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    document.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) hooks.pause();
    });

    canvas.addEventListener('mousedown', (e) => {
      if (!this.locked) {
        canvas.requestPointerLock();
        return;
      }
      if (e.button === 0) hooks.mine();
      else if (e.button === 2) hooks.plant();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => {
      if (this.locked && hooks.look) hooks.look(e.movementX, e.movementY);
    });
  }

  consumeKeys() {
    const k = this.keys;
    this.keys = {};
    return k;
  }
}
