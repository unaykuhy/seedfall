// SEEDFALL — world block types, seed palette and per-block texture painting.
// Every texture is painted on a canvas at startup; no image is ever loaded.

export const BLOCK = {
  AIR: 0,
  EMBERBLOOM: 1,
  GLOWQUARTZ: 2,
  MOSSCAP: 3,
  DRIFTSTONE: 4,
  BLIGHT: 5,
  BEACON: 6,
};

export const SEED_TYPES = [BLOCK.EMBERBLOOM, BLOCK.GLOWQUARTZ, BLOCK.MOSSCAP, BLOCK.DRIFTSTONE];

export const BLOCK_NAMES = {
  [BLOCK.EMBERBLOOM]: 'Emberbloom',
  [BLOCK.GLOWQUARTZ]: 'Glowquartz',
  [BLOCK.MOSSCAP]: 'Mosscap',
  [BLOCK.DRIFTSTONE]: 'Driftstone',
  [BLOCK.BLIGHT]: 'Blight',
  [BLOCK.BEACON]: 'Beacon',
};

// Per-island palettes (top, side, deep tints) — one block type per island.
export const PALETTES = {
  [BLOCK.EMBERBLOOM]: { top: '#ff9a3c', mid: '#e2662a', deep: '#a33417', glow: 0.55 },
  [BLOCK.GLOWQUARTZ]: { top: '#8ffcff', mid: '#3fd7e8', deep: '#1b7fa8', glow: 0.85 },
  [BLOCK.MOSSCAP]: { top: '#8fe063', mid: '#4fae3c', deep: '#2b6f2c', glow: 0.1 },
  [BLOCK.DRIFTSTONE]: { top: '#cfd4dc', mid: '#9aa2ae', deep: '#666e7a', glow: 0.0 },
  [BLOCK.BLIGHT]: { top: '#3a1f52', mid: '#241238', deep: '#150a22', glow: 0.25 },
  [BLOCK.BEACON]: { top: '#fff6c9', mid: '#ffd257', deep: '#c98a1b', glow: 0.9 },
};

// ---- deterministic value noise -------------------------------------------------

export function makeRng(seed) {
  let s = seed >>> 0;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = (h ^ (h >> 13)) * 1274126177 | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, seed, octaves = 3) {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * f, y * f, seed + i * 101) * amp;
    amp *= 0.5; f *= 2;
  }
  return sum;
}

// ---- procedural pixel textures -------------------------------------------------
// One 16x16 tile per (block, face-class, variation). Face classes: 0 top, 1 side, 2 bottom.

export const TEX_SIZE = 16;
export const TEX_VARIANTS = 4;

export function buildAtlas(atlasCanvas, seed) {
  const types = [BLOCK.EMBERBLOOM, BLOCK.GLOWQUARTZ, BLOCK.MOSSCAP, BLOCK.DRIFTSTONE, BLOCK.BLIGHT, BLOCK.BEACON];
  const ctx = atlasCanvas.getContext('2d');
  const perRow = types.length * 3; // 3 face classes per type in one row
  atlasCanvas.width = perRow * TEX_SIZE;
  atlasCanvas.height = TEX_VARIANTS * TEX_SIZE;

  const tile = document.createElement('canvas');
  tile.width = TEX_SIZE; tile.height = TEX_SIZE;
  const tctx = tile.getContext('2d');

  for (let v = 0; v < TEX_VARIANTS; v++) {
    for (let ti = 0; ti < types.length; ti++) {
      const type = types[ti];
      const pal = PALETTES[type];
      for (let fc = 0; fc < 3; fc++) {
        const col = fc === 0 ? pal.top : fc === 2 ? pal.deep : pal.mid;
        tctx.fillStyle = col;
        tctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
        const rng = makeRng(seed + type * 7919 + fc * 104729 + v * 15485863);
        // speckle variation between blocks of the same type
        const speckles = 22 + (rng() * 16 | 0);
        for (let i = 0; i < speckles; i++) {
          const x = rng() * TEX_SIZE | 0, y = rng() * TEX_SIZE | 0;
          const shade = rng();
          if (type === BLOCK.GLOWQUARTZ) {
            // faceted crystal shards with bright cores
            tctx.fillStyle = shade > 0.72 ? '#e9ffff' : shade > 0.4 ? '#bdf7ff' : pal.deep;
          } else if (type === BLOCK.EMBERBLOOM) {
            // ember cracks that read as glowing veins
            tctx.fillStyle = shade > 0.78 ? '#ffd76a' : shade > 0.45 ? '#c14a1e' : pal.deep;
          } else if (type === BLOCK.MOSSCAP) {
            tctx.fillStyle = shade > 0.75 ? '#c8f79a' : shade > 0.4 ? '#3d8f33' : pal.deep;
          } else if (type === BLOCK.DRIFTSTONE) {
            tctx.fillStyle = shade > 0.75 ? '#eef1f5' : shade > 0.4 ? '#878f9c' : '#545b66';
          } else if (type === BLOCK.BLIGHT) {
            tctx.fillStyle = shade > 0.7 ? '#6b3fa0' : shade > 0.4 ? '#1c0d2e' : '#2d1650';
          } else {
            tctx.fillStyle = shade > 0.75 ? '#fffbe0' : shade > 0.4 ? '#e0a92f' : pal.deep;
          }
          tctx.fillRect(x, y, 1 + (rng() * 2 | 0), 1);
        }
        // top faces get a faint grass-like fringe, sides a darker bottom lip
        if (fc === 0) {
          tctx.globalAlpha = 0.35;
          tctx.fillStyle = '#ffffff';
          for (let x = 0; x < TEX_SIZE; x++) if (rng() > 0.6) tctx.fillRect(x, 0, 1, 1);
          tctx.globalAlpha = 1;
        }
        if (fc === 1) {
          tctx.globalAlpha = 0.3;
          tctx.fillStyle = '#000000';
          tctx.fillRect(0, TEX_SIZE - 2, TEX_SIZE, 2);
          tctx.globalAlpha = 1;
        }
        const dx = (ti * 3 + fc) * TEX_SIZE;
        ctx.clearRect(dx, v * TEX_SIZE, TEX_SIZE, TEX_SIZE);
        ctx.drawImage(tile, dx, v * TEX_SIZE);
      }
    }
  }
  return {
    perRow,
    // u0,v0,u1,v1 for a block face, variant in [0,TEX_VARIANTS)
    uv(type, faceClass, variant) {
      const ti = types.indexOf(type);
      const u = ((ti * 3 + faceClass) / perRow);
      const uu = ((ti * 3 + faceClass + 1) / perRow);
      const v = variant / TEX_VARIANTS;
      const vv = (variant + 1) / TEX_VARIANTS;
      return [u, v, uu, vv];
    },
  };
}

// ---- world ---------------------------------------------------------------------

export const WORLD_SEED_DEFAULT = 1337;

// Islands: each is a blobby column of its own block type, floating in the void.
export const ISLANDS = [
  { name: 'Emberbloom Isle', type: BLOCK.EMBERBLOOM, cx: 0, cz: 0, r: 11, y: 0 },
  { name: 'Quartz Reach', type: BLOCK.GLOWQUARTZ, cx: 34, cz: 6, r: 10, y: 1 },
  { name: 'Mosscap Shelf', type: BLOCK.MOSSCAP, cx: 8, cz: 36, r: 10, y: -1 },
  { name: 'Driftstone Tor', type: BLOCK.DRIFTSTONE, cx: 40, cz: 40, r: 9, y: 2 },
];

// One beacon slot per foreign block type, all on the far island.
export const BEACON_SLOTS = [
  { x: 40, y: 4, z: 37, want: BLOCK.EMBERBLOOM },
  { x: 43, y: 4, z: 40, want: BLOCK.GLOWQUARTZ },
  { x: 37, y: 4, z: 41, want: BLOCK.MOSSCAP },
  { x: 36, y: 4, z: 38, want: BLOCK.DRIFTSTONE },
  { x: 40, y: 4, z: 43, want: BLOCK.DRIFTSTONE },
];

const ISLAND_H = 5;

export class World {
  constructor(seed = WORLD_SEED_DEFAULT) {
    this.seed = seed >>> 0;
    this.data = new Map(); // "x,y,z" -> block type
    this.variant = new Map(); // texture variant per cell
    this.generate();
  }

  key(x, y, z) { return x + ',' + y + ',' + z; }
  get(x, y, z) { return this.data.get(this.key(x, y, z)) ?? BLOCK.AIR; }
  set(x, y, z, t) {
    if (t === BLOCK.AIR) this.data.delete(this.key(x, y, z));
    else this.data.set(this.key(x, y, z), t);
    this.variant.delete(this.key(x, y, z));
  }
  variantOf(x, y, z) {
    const k = this.key(x, y, z);
    let v = this.variant.get(k);
    if (v === undefined) {
      v = (hash2(x * 3 + y * 7, z * 5 - y * 11, this.seed + 99) * TEX_VARIANTS) | 0;
      this.variant.set(k, v);
    }
    return v;
  }

  generate() {
    for (const is of ISLANDS) {
      const r = is.r;
      for (let dx = -r - 2; dx <= r + 2; dx++) {
        for (let dz = -r - 2; dz <= r + 2; dz++) {
          const d = Math.sqrt(dx * dx + dz * dz);
          // edge falloff with noise for a ragged coastline
          const wobble = fbm((is.cx + dx) * 0.35, (is.cz + dz) * 0.35, this.seed, 3);
          const rr = r * (0.78 + 0.3 * wobble);
          if (d > rr) continue;
          const depth = Math.round(ISLAND_H * (1 - 0.55 * (d / rr)) + 1.5 * fbm(dx * 0.8, dz * 0.8, this.seed + 5, 2));
          for (let dy = 0; dy <= Math.max(1, depth); dy++) {
            const x = is.cx + dx, y = is.y - dy, z = is.cz + dz;
            if (this.get(x, y, z) === BLOCK.AIR) this.set(x, y, z, is.type);
          }
        }
      }
    }
    // beacon pads on the far island: a small platform with empty slots carved out
    for (const s of BEACON_SLOTS) {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (this.get(s.x + dx, s.y - 1, s.z + dz) === BLOCK.AIR) this.set(s.x + dx, s.y - 1, s.z + dz, BLOCK.DRIFTSTONE);
      }
      this.set(s.x, s.y, s.z, BLOCK.AIR); // the empty slot itself
    }
  }

  surfaceY(x, z) {
    for (let y = 12; y >= -14; y--) if (this.get(x, y, z) !== BLOCK.AIR) return y;
    return -Infinity;
  }

  isSolid(x, y, z) { return this.get(x, y, z) !== BLOCK.AIR; }
}
