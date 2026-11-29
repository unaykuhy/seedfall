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
      break;

    case 'sprouts':
      // sprout + sapling mid-growth plus finished blocks near the spawn island
      hooks.startGrowth(2, 1, 3, BLOCK.EMBERBLOOM, 0);
      hooks.startGrowth(3, 1, 4, BLOCK.EMBERBLOOM, 1);
      hooks.place(4, 1, 3, BLOCK.EMBERBLOOM);
      hooks.startGrowth(2, 1, 5, BLOCK.MOSSCAP, 0);
      break;

    case 'bridge':
      // a grown Driftstone bridge arcing off the spawn island toward Quartz Reach
      for (let i = 0; i < 7; i++) hooks.place(6 + i, 1 + (i > 3 ? 1 : 0), 2, BLOCK.DRIFTSTONE);
      game.blightRings = 3;
      break;

    case 'hero': {
      // one dense frame: bridge + beacon 4/5 + all growth stages + blight + HUD
      for (let i = 0; i < 9; i++) hooks.place(4 + i, 1, 2, BLOCK.DRIFTSTONE);
      hooks.place(13, 2, 2, BLOCK.GLOWQUARTZ);
      hooks.startGrowth(5, 2, 3, BLOCK.GLOWQUARTZ, 0);
      hooks.startGrowth(7, 2, 1, BLOCK.EMBERBLOOM, 1);
      hooks.place(9, 2, 4, BLOCK.MOSSCAP);
      hooks.fillBeacon(0); hooks.fillBeacon(1); hooks.fillBeacon(2); hooks.fillBeacon(3);
      game.blightRings = 6;
      game.seeds[BLOCK.EMBERBLOOM] = 2;
      game.seeds[BLOCK.GLOWQUARTZ] = 1;
      game.seeds[BLOCK.MOSSCAP] = 3;
      game.seeds[BLOCK.DRIFTSTONE] = 4;
      // a sprout at all three growth stages: seedling, sapling, solid block
      hooks.startGrowth(6, 2, 4, BLOCK.EMBERBLOOM, 0);
      hooks.startGrowth(8, 2, 3, BLOCK.GLOWQUARTZ, 1);
      hooks.place(10, 2, 4, BLOCK.MOSSCAP);
      break;
    }

    case 'blight':
      // the Blight has taken the spawn island's edge and is creeping inward
      for (let i = 0; i < 12; i++) hooks.place(-9 + i, 0, -8, BLOCK.BLIGHT);
      for (let i = 0; i < 10; i++) hooks.place(-8 + i, 0, -7, BLOCK.BLIGHT);
      for (let i = 0; i < 7; i++) hooks.place(-6 + i, 0, -6, BLOCK.BLIGHT);
      hooks.startGrowth(-2, 1, -4, BLOCK.EMBERBLOOM, 1); // a sapling still fights
      game.blightRings = 9;
      game.seeds[BLOCK.EMBERBLOOM] = 2;
      game.seeds[BLOCK.DRIFTSTONE] = 3;
      break;

    default:
      break;
  }
  window.__shotReady = true;
}
