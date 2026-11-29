// SEEDFALL — first-person player: WASD movement, jump, gravity, per-axis AABB
// collision against the voxel world, pointer-lock mouse look, eye-level camera.

import { VIEW_DISTANCE } from './renderer.js';

const WIDTH = 0.6;   // player box
const HEIGHT = 1.8;
const EYE = 1.62;
const SPEED = 6.0;
const JUMP = 8.2;
const GRAVITY = 24.0;

export class Player {
  constructor(world, spawn) {
    this.world = world;
    this.x = spawn.x + 0.5;
    this.y = spawn.y + 0.1;
    this.z = spawn.z + 0.5;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0;      // radians, 0 = -z
    this.pitch = 0;
    this.onGround = false;
    this.keys = {};
    this.fell = false; // fell into the void -> run lost
  }

  look(dx, dy) {
    this.yaw -= dx * 0.0026;
    this.pitch -= dy * 0.0026;
    const lim = Math.PI / 2 - 0.01;
    this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
  }

  eye() { return { x: this.x, y: this.y + EYE, z: this.z, yaw: this.yaw, pitch: this.pitch }; }

  solid(x, y, z) { return this.world.get(Math.floor(x), Math.floor(y), Math.floor(z)) !== 0; }

  collides(px, py, pz) {
    const r = WIDTH / 2;
    const x0 = Math.floor(px - r), x1 = Math.floor(px + r);
    const y0 = Math.floor(py), y1 = Math.floor(py + HEIGHT);
    const z0 = Math.floor(pz - r), z1 = Math.floor(pz + r);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++)
          if (this.world.get(x, y, z) !== 0) return true;
    return false;
  }

  update(dt) {
    // wish direction from keys, in camera space
    const k = this.keys;
    let fx = 0, fz = 0;
    if (k.KeyW) fz += 1;
    if (k.KeyS) fz -= 1;
    if (k.KeyA) fx -= 1;
    if (k.KeyD) fx += 1;
    const len = Math.hypot(fx, fz) || 1;
    fx /= len; fz /= len;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const wx = (sy * fz + cy * fx) * SPEED;
    const wz = (-cy * fz + sy * fx) * SPEED;

    // smooth horizontal velocity
    const accel = this.onGround ? 14 : 6;
    this.vx += (wx - this.vx) * Math.min(1, accel * dt);
    this.vz += (wz - this.vz) * Math.min(1, accel * dt);

    if (k.Space && this.onGround) {
      this.vy = JUMP;
      this.onGround = false;
    }
    this.vy -= GRAVITY * dt;
    if (this.vy < -40) this.vy = -40;

    // move and collide per axis
    const tryMove = (dx, dy, dz) => {
      if (!this.collides(this.x + dx, this.y + dy, this.z + dz)) {
        this.x += dx; this.y += dy; this.z += dz;
        return true;
      }
      return false;
    };

    if (!tryMove(this.vx * dt, 0, 0)) this.vx = 0;
    if (!tryMove(0, 0, this.vz * dt)) this.vz = 0;

    this.onGround = false;
    if (!tryMove(0, this.vy * dt, 0)) {
      if (this.vy < 0) this.onGround = true;
      this.vy = 0;
    }
    // small step-up assist: rise over 1-block ledges when walking into them
    if (this.onGround && (Math.abs(this.vx) > 0.5 || Math.abs(this.vz) > 0.5)) {
      if (this.collides(this.x, this.y + 0.05, this.z) && !this.collides(this.x, this.y + 1.05, this.z)) {
        this.y += 1.0;
      }
    }

    // void: below y -24 the islands are gone
    if (this.y < -24) this.fell = true;
  }
}
