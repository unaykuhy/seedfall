// SEEDFALL — entry point: boots world, renderer, effects, audio, UI; runs the
// game loop and state machine (title / playing / won / lost). ?shot=NAME&seed=N
// stages scenes for screenshots and sets window.__shotReady.

import { BLOCK, SEED_TYPES, BLOCK_NAMES, PALETTES, World, BEACON_SLOTS, ISLANDS } from './world.js';
import { Renderer } from './renderer.js';
import { Effects } from './effects.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed')) || 1337;

const canvas = document.getElementById('game');
function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
const ui = new UI(document.getElementById('hud'));
const world = new World(SEED);
const renderer = new Renderer(canvas, world, SEED);
const fx = new Effects(renderer.gl, world);
const audio = new Audio();
const game = new Game(world, fx, audio);

let player = null;
let selected = 0;
let lastTime = 0;

function spawnPlayer() {
  const is = ISLANDS[0];
  const y = world.surfaceY(is.cx, is.cz);
  player = new Player(world, { x: is.cx, y: y + 1, z: is.cz });
  player.yaw = Math.PI * 0.75; // look toward the far islands
}

function startRun() {
  game.reset();
  spawnPlayer();
  selected = 0;
  game.state = 'playing';
  audio.resume();
}

// ---- targeting: voxel raycast from the eye --------------------------------------
function raycast() {
  const eye = player.eye();
  const cy = Math.cos(eye.yaw), sy = Math.sin(eye.yaw);
  const cp = Math.cos(eye.pitch), sp = Math.sin(eye.pitch);
  const dx = -sy * cp, dy = sp, dz = -cy * cp;
  let x = Math.floor(eye.x), y = Math.floor(eye.y), z = Math.floor(eye.z);
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
  const tdx = Math.abs(1 / dx), tdy = Math.abs(1 / dy), tdz = Math.abs(1 / dz);
  let tmx = dx > 0 ? (x + 1 - eye.x) * tdx : (eye.x - x) * tdx;
  let tmy = dy > 0 ? (y + 1 - eye.y) * tdy : (eye.y - y) * tdy;
  let tmz = dz > 0 ? (z + 1 - eye.z) * tdz : (eye.z - z) * tdz;
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < 90; i++) {
    const t = world.get(x, y, z);
    if (t !== BLOCK.AIR) return { x, y, z, nx, ny, nz, type: t };
    if (tmx < tmy && tmx < tmz) { x += stepX; tmx += tdx; nx = -stepX; ny = 0; nz = 0; }
    else if (tmy < tmz) { y += stepY; tmy += tdy; nx = 0; ny = -stepY; nz = 0; }
    else { z += stepZ; tmz += tdz; nx = 0; ny = 0; nz = -stepZ; }
  }
  return null;
}

function onMine() {
  if (game.state !== 'playing' || !player) return;
  const hit = raycast();
  if (hit) game.mine(hit.x, hit.y, hit.z);
}

function onPlant() {
  if (game.state !== 'playing' || !player) return;
  const hit = raycast();
  if (hit && SEED_TYPES[selected]) game.plant(hit, SEED_TYPES[selected]);
}

const input = new Input(canvas, {
  start: () => { audio.resume(); if (game.state === 'title') startRun(); },
  mine: onMine,
  plant: onPlant,
  select: (i) => { selected = Math.max(0, Math.min(3, i)); },
  restart: () => { if (game.state !== 'title') startRun(); },
  mute: () => { const m = audio.toggleMute(); ui.setMuted(m); },
  pause: () => {},
  look: (dx, dy) => { if (player && game.state === 'playing') player.look(dx, dy); },
});

// ---- frame ---------------------------------------------------------------------
const SKY_TOP = [0.45, 0.68, 0.95];
const FOG = [0.72, 0.82, 0.94];

function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - lastTime) / 1000 || 0.016);
  lastTime = t;

  if (game.state === 'playing' && player) {
    player.keys = input.keys;
    player.update(dt);
    game.update(dt);
    audio.drone(game.blightProximity());
    if (player.fell) {
      game.state = 'lost';
      game.loseReason = 'You fell into the void.';
      audio.lose();
      audio.stopDrone();
    }
  } else {
    audio.stopDrone();
  }
  renderer.update(dt);
  fx.step(dt);

  for (const [x, z] of fx.takeDirty()) renderer.markDirty(x, z);
  renderer.flushDirty();

  const cam = game.state === 'playing' && player
    ? player.eye()
    : { x: ISLANDS[0].cx + 14, y: 8, z: ISLANDS[0].cz + 14, yaw: Math.PI * 0.9, pitch: -0.15 };
  renderer.setCamera(cam.x, cam.z);
  renderer.beginScene(cam, FOG, canvas.width / canvas.height);
  renderer.drawWorld(FOG);

  if (game.state === 'playing' && player) {
    const hit = raycast();
    if (hit && hit.type !== BLOCK.BEACON) fx.setHighlight(hit.x, hit.y, hit.z);
    else fx.clearHighlight();
  } else fx.clearHighlight();

  fx.render(renderer.proj, renderer.viewM, FOG, game.growing);

  ui.render({
    state: game.state,
    loseReason: game.loseReason,
    seeds: SEED_TYPES.map((s) => ({ type: s, name: BLOCK_NAMES[s], count: game.seeds[s] || 0 })),
    selected,
    beacons: game.filledCount(),
    blight: game.blightProximity(),
    blightRings: game.blightRings,
    growing: game.growing.length,
  });
}

// ---- screenshot staging ----------------------------------------------------------
// Delegates scene arrangement to shots.js; this wrapper only prepares the run
// (seed counts, hooks wired to the live game) and the ?shot= dispatch.
window.__shotReady = false;
function stageScene() {
  const shot = params.get('shot');
  if (!shot) { window.__shotReady = true; return; }
  startRun();
  game.blightRings = shot === 'hero' ? 6 : 3;
  game.seeds[BLOCK.EMBERBLOOM] = 4;
  game.seeds[BLOCK.GLOWQUARTZ] = 3;
  game.seeds[BLOCK.MOSSCAP] = 2;
  game.seeds[BLOCK.DRIFTSTONE] = 5;
  stageShot(shot, game, {
    place: (x, y, z, type) => { world.set(x, y, z, type); fx.dirty(x, z); },
    startGrowth: (x, y, z, type, stage) => {
      world.set(x, y, z, BLOCK.AIR); // growth stages render from fx, not world cells
      game.growing.push({ x, y, z, stage, timer: 1.35, type });
    },
    fillBeacon: (i) => { game.beacons[i].filled = true; },
  });
  if (shot === 'title') player = null; // fall back to the cinematic camera
  else if (player) {
    // aim the first-person camera at each shot's staged scene. bridge/hero step
    // +3/+2 toward the staging line and level the pitch to -0.03 so the grown
    // bridge, the beacon pad and the sprouts share one frame (was -0.1, which
    // hung the bridge on the horizon between empty sky and near ground).
    const AIM = { hero: Math.PI * 1.25, bridge: Math.PI * 1.25, blight: Math.PI * 0.25, sprouts: Math.PI * 1.25 };
    if (AIM[shot] !== undefined) {
      player.yaw = AIM[shot];
      if (shot === 'bridge' || shot === 'hero') {
        player.pitch = -0.03;
        player.x += 3;
        player.z += 2;
      } else {
        player.pitch = -0.1;
      }
    }
  }
  window.__shotReady = true;
}
stageScene();
renderer.buildAll(); // initial chunk meshes; later edits flow through fx dirty chunks
requestAnimationFrame(frame);
