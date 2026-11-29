// SEEDFALL — screenshot staging: ?shot=<name>&seed=<n> arranges scenes and
// sets window.__shotReady once the staged frame is live. Shots: title, sprouts
// (growth stages), bridge (grown bridge over the void), hero (one dense frame).

import { BLOCK, SEED_TYPES, BEACON_SLOTS, ISLANDS } from './world.js';

export const SHOTS = [
  { name: '1-title.jpg', query: '?shot=title&seed=1337' },
  { name: '2-sprouts.jpg', query: '?shot=sprouts&seed=1337' },
  { name: '3-bridge.jpg', query: '?shot=bridge&seed=1337' },
  { name: '4-hero.jpg', query: '?shot=hero&seed=1337' },
  { name: '5-blight.jpg', query: '?shot=blight&seed=1337' },
];

/**
 * Stage a shot. Called from main.js right after startRun().
 * hooks: { place(x,y,z,type), startGrowth(x,y,z,type,stage), fillBeacon(i) }
 */
export function stageShot(name, game, hooks) {
  switch (name) {
    case 'title':
      game.state = 'title';
      // "Press Enter to start" contrast is owned by #title-card in index.html
      // (off-limits for this pass). Staging keeps the calm cinematic island
      // backdrop and a neutral HUD-free frame so the card stands on its own.
      game.blightRings = 0;
      game.seeds[BLOCK.EMBERBLOOM] = 3;
      break;

    case 'sprouts':
      // sprout + sapling mid-growth plus finished blocks near the spawn island
      hooks.startGrowth(2, 1, 3, BLOCK.EMBERBLOOM, 0);
      hooks.startGrowth(3, 1, 4, BLOCK.EMBERBLOOM, 1);
      hooks.place(4, 1, 3, BLOCK.EMBERBLOOM);
      hooks.startGrowth(2, 1, 5, BLOCK.MOSSCAP, 0);
      break;

    case 'bridge':
      // Camera: spawn eye yaw PI*1.25 (the +x/+z diagonal), so the z=6 lane
      // toward Quartz Reach sits inside the frame. The bridge runs unbroken
      // from the Emberbloom shoreline (x~11) onto the Quartz shore (x~25):
      for (let x = 11; x <= 25; x++) hooks.place(x, 1, 6, BLOCK.DRIFTSTONE);
      hooks.place(11, 0, 6, BLOCK.DRIFTSTONE);  // strut down onto Emberbloom soil
      hooks.place(25, 1, 6, BLOCK.GLOWQUARTZ);  // root block fused to Quartz Reach
      // sprouts growing on the bridge deck so the "bridge grows" story reads
      hooks.startGrowth(14, 2, 6, BLOCK.MOSSCAP, 0);
      hooks.startGrowth(19, 2, 6, BLOCK.EMBERBLOOM, 1);
      hooks.place(23, 2, 6, BLOCK.DRIFTSTONE);  // freshly grown driftstone block
      game.blightRings = 3;
      game.seeds[BLOCK.EMBERBLOOM] = 4;
      game.seeds[BLOCK.GLOWQUARTZ] = 3;
      game.seeds[BLOCK.MOSSCAP] = 2;
      game.seeds[BLOCK.DRIFTSTONE] = 5;
      break;

    case 'hero': {
      // Camera: spawn eye (0.5, ~2.7, 0.5), yaw PI*1.25 -> looking down the
      // +x/+z diagonal, frame spans azimuth ~ -6..96 degrees. Everything below
      // is placed inside that cone so one frame holds the whole story.
      // 1) grown Driftstone bridge: Emberbloom edge (x~12) to Quartz Reach edge (x~24)
      for (let x = 12; x <= 24; x++) hooks.place(x, 1, 6, BLOCK.DRIFTSTONE);
      hooks.place(13, 0, 6, BLOCK.DRIFTSTONE); // landing strut on Emberbloom side
      hooks.place(24, 1, 6, BLOCK.GLOWQUARTZ); // bridge root on Quartz side
      // 2) visible beacon structure on Quartz Reach: raised 3x3 Driftstone pad
      //    (island top y=1 -> pad y=2) with a filled slot block at y=3
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        hooks.place(28 + dx, 2, 8 + dz, BLOCK.DRIFTSTONE);
      }
      hooks.place(28, 3, 8, BLOCK.EMBERBLOOM);   // filled slot, orange against grey pad
      hooks.place(26, 2, 10, BLOCK.GLOWQUARTZ);  // spare cyan crystal beside the pad
      // 3) three clearly different growth stages, close to the camera
      hooks.startGrowth(3, 1, 4, BLOCK.EMBERBLOOM, 0); // tiny sprout
      hooks.startGrowth(5, 1, 3, BLOCK.EMBERBLOOM, 1); // mid sapling
      hooks.place(7, 1, 4, BLOCK.EMBERBLOOM);          // solid finished block
      hooks.startGrowth(4, 1, 6, BLOCK.MOSSCAP, 0);    // green sprout for palette variety
      // 4) Blight gnawing the spawn island's near edge, inside the frame
      hooks.place(6, 0, 9, BLOCK.BLIGHT);
      hooks.place(5, 0, 9, BLOCK.BLIGHT);
      hooks.place(5, 0, 8, BLOCK.BLIGHT);
      hooks.place(4, 0, 9, BLOCK.BLIGHT);
      hooks.place(6, 0, 10, BLOCK.BLIGHT);
      // 5) beacon 4/5 + seed counts for a full HUD read
      hooks.fillBeacon(0); hooks.fillBeacon(1); hooks.fillBeacon(2); hooks.fillBeacon(3);
      game.blightRings = 6;
      game.seeds[BLOCK.EMBERBLOOM] = 2;
      game.seeds[BLOCK.GLOWQUARTZ] = 1;
      game.seeds[BLOCK.MOSSCAP] = 3;
      game.seeds[BLOCK.DRIFTSTONE] = 4;
      break;
    }

    case 'blight': {
      // Camera: spawn eye yaw PI*0.25 -> looking down the -x/-z diagonal; the
      // frame covers azimuth ~174..276 degrees around the spawn island.
      // Blight patch eating into the island SURFACE (cells at radius 7-9,
      // safely on solid ground, not floating in the void):
      const patch = [
        [-4, -6], [-5, -5], [-6, -4], [-5, -6], [-6, -5],
        [-4, -7], [-7, -4], [-6, -6], [-5, -7], [-7, -5],
        [-6, -7], [-7, -6],
      ];
      for (const [x, z] of patch) hooks.place(x, 0, z, BLOCK.BLIGHT);
      // one sapling still fighting just outside the rot, in frame
      hooks.startGrowth(-2, 1, -3, BLOCK.EMBERBLOOM, 1);
      // beacon context: a raised 3x3 Driftstone pad with one filled slot,
      // standing right beside the Blight front line
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        hooks.place(-5 + dx, 1, -3 + dz, BLOCK.DRIFTSTONE);
      }
      hooks.place(-5, 2, -3, BLOCK.GLOWQUARTZ); // filled slot, cyan against grey pad
      hooks.fillBeacon(1);                      // HUD: beacon 1/5
      game.blightRings = 9;                     // BLIGHT 90% · wave 9 on the HUD
      game.seeds[BLOCK.EMBERBLOOM] = 2;
      game.seeds[BLOCK.DRIFTSTONE] = 3;
      break;
    }

    default:
      break;
  }
  window.__shotReady = true;
}
