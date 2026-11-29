// SEEDFALL — core rules: mining yields seeds, seeds are planted on block faces
// and grow through 3 stages (~4 s), the Blight spreads inward from island
// edges, and 5 beacon slots must be filled to win. Lose on Blight reaching an
// unfinished slot or falling into the void.

import { BLOCK, SEED_TYPES, BLOCK_NAMES, PALETTES, BEACON_SLOTS, ISLANDS } from './world.js';
import { CHUNK } from './renderer.js';

export const STAGES = ['sprout', 'sapling', 'solid'];
const GROW_TIME = 1.35; // per stage, 3 stages ≈ 4 s
const BLIGHT_STEP = 1.1; // seconds per Blight ring advance
const START_SEEDS = 3;

export class Game {
  constructor(world, fx, audio) {
    this.world = world;
    this.fx = fx;       // effects (particles, outline)
    this.audio = audio; // procedural sound
    this.reset();
  }

  reset() {
    // clear grown blocks & blight from a previous run
    for (const [k, t] of [...this.world.data]) {
      if (t === BLOCK.BLIGHT) {
        const [x, y, z] = k.split(',').map(Number);
        this.world.set(x, y, z, BLOCK.AIR);
      }
    }
    this.seeds = { [BLOCK.EMBERBLOOM]: START_SEEDS, [BLOCK.GLOWQUARTZ]: 0, [BLOCK.MOSSCAP]: 0, [BLOCK.DRIFTSTONE]: 0 };
    this.growing = [];   // {x,y,z,stage,timer,type,face}
    this.blightTimer = 0;
    this.blightRings = 0;
    this.blightEdge = new Map(); // island index -> current edge cells
    for (let i = 0; i < ISLANDS.length; i++) this.blightEdge.set(i, this.islandEdge(i));
    this.beacons = BEACON_SLOTS.map(() => ({ filled: false, block: 0 }));
    this.state = 'title'; // title | playing | won | lost
    this.loseReason = '';
    this.time = 0;
  }

  islandEdge(islandIdx) {
    // the outermost solid ring cells of an island
    const is = ISLANDS[islandIdx];
    const cells = [];
    for (const [k, t] of this.world.data) {
      if (t !== is.type) continue;
      const [x, y, z] = k.split(',').map(Number);
      if (y !== is.y) continue;
      let outer = false;
      for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        if (this.world.get(x + dx, y, z + dz) === BLOCK.AIR) { outer = true; break; }
      }
      if (outer) cells.push([x, y, z]);
    }
    return cells;
  }

  // ---- mining ------------------------------------------------------------
  mine(x, y, z) {
    const t = this.world.get(x, y, z);
    if (t === BLOCK.AIR || t === BLOCK.BEACON || t === BLOCK.BLIGHT) return null;
    if (t === BLOCK.BEACON) return null;
    this.world.set(x, y, z, BLOCK.AIR);
    const type = SEED_TYPES.includes(t) ? t : BLOCK.DRIFTSTONE;
    this.seeds[type] = (this.seeds[type] || 0) + 1;
    this.fx.burst(x, y, z, PALETTES[type].top);
    this.audio.thunk();
    this.markAreaDirty(x, z);
    return type;
  }

  // ---- planting & growth --------------------------------------------------
  plant(hit, seedType) {
    // hit: {x,y,z, nx,ny,nz} targeted block + face normal
    if ((this.seeds[seedType] || 0) <= 0) { this.audio.deny(); return false; }
    const px = hit.x + hit.nx, py = hit.y + hit.ny, pz = hit.z + hit.nz;
    if (this.world.get(px, py, pz) !== BLOCK.AIR) { this.audio.deny(); return false; }
    if (!SEED_TYPES.includes(seedType)) return false;
    this.seeds[seedType]--;
    this.growing.push({ x: px, y: py, z: pz, stage: 0, timer: GROW_TIME, type: seedType });
    this.audio.pop();
    return true;
  }

  stepGrowth(dt) {
    for (const g of this.growing) {
      g.timer -= dt;
      if (g.timer <= 0 && g.stage < 2) {
        g.stage++;
        g.timer = GROW_TIME;
        this.audio.rustle();
      } else if (g.timer <= 0 && g.stage === 2) {
        g.done = true;
        this.world.set(g.x, g.y, g.z, g.type);
        this.fx.burst(g.x, g.y, g.z, PALETTES[g.type].top, 20);
        this.audio.shimmer();
        this.markAreaDirty(g.x, g.z);
        this.checkBeacon(g.x, g.y, g.z, g.type);
      }
    }
    this.growing = this.growing.filter((g) => !g.done);
  }

  // ---- beacon goal ---------------------------------------------------------
  checkBeacon(x, y, z, type) {
    BEACON_SLOTS.forEach((s, i) => {
      if (!this.beacons[i].filled && s.x === x && s.y === y && s.z === z && s.want === type) {
        this.beacons[i].filled = true;
        this.beacons[i].block = type;
        this.audio.beacon();
      }
    });
    if (this.beacons.every((b) => b.filled)) {
      this.state = 'won';
      this.audio.win();
    }
  }

  filledCount() { return this.beacons.filter((b) => b.filled).length; }

  // ---- blight ----------------------------------------------------------------
  stepBlight(dt) {
    if (this.state !== 'playing') return;
    this.blightTimer += dt;
    if (this.blightTimer < BLIGHT_STEP) return;
    this.blightTimer = 0;
    this.blightRings++;
    const next = new Map();
    for (const [idx, cells] of this.blightEdge) {
      const spread = [];
      for (const [x, y, z] of cells) {
        if (this.world.get(x, y, z) === BLOCK.BLIGHT) continue;
        this.world.set(x, y, z, BLOCK.BLIGHT);
        this.markAreaDirty(x, z);
        for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nx = x + dx, nz = z + dz, t = this.world.get(nx, y, nz);
          if (t !== BLOCK.AIR && t !== BLOCK.BLIGHT) spread.push([nx, y, nz]);
        }
        // blight kills sprouts it reaches
        this.growing = this.growing.filter((g) => !(g.x === x && g.y === y && g.z === z));
        // unfinished beacon slot consumed by blight -> lose
        BEACON_SLOTS.forEach((s, i) => {
          if (!this.beacons[i].filled && s.x === x && s.y === y && s.z === z) {
            this.state = 'lost';
            this.loseReason = 'The Blight swallowed a beacon slot.';
            this.audio.lose();
          }
        });
      }
      next.set(idx, spread);
    }
    this.blightEdge = next;
  }

  blightProximity() {
    // 0..1, how close the blight has crept toward the island centres
    const is = ISLANDS[0];
    return Math.min(1, this.blightRings * 1 / (is.r - 1));
  }

  markAreaDirty(x, z) {
    this.fx.dirty(x, z);
  }

  // called by the main loop
  update(dt) {
    if (this.state !== 'playing') return;
    this.time += dt;
    this.stepGrowth(dt);
    this.stepBlight(dt);
  }
}

export { SEED_TYPES, BLOCK_NAMES, BEACON_SLOTS, ISLANDS };
