// SEEDFALL — raw WebGL voxel renderer core: shaders, chunk meshing with
// hidden-face culling, ambient occlusion, per-face shading, fog. Particles,
// outline and effects live in effects.js. No libraries, no assets.

import { BLOCK, PALETTES, buildAtlas } from './world.js';

export const VIEW_DISTANCE = 48;
export const CHUNK = 8;
const VERT = 8; // floats per vertex: x y z u v shade glow pad

const VSH = `
attribute vec3 aPos; attribute vec2 aUV; attribute float aShade; attribute float aGlow;
uniform mat4 uProj; uniform mat4 uView; varying vec2 vUV; varying float vShade; varying float vGlow; varying float vFog;
void main() {
  vec4 eye = uView * vec4(aPos, 1.0);
  gl_Position = uProj * eye;
  vUV = aUV; vShade = aShade; vGlow = aGlow;
  vFog = clamp(length(eye.xyz) / ${VIEW_DISTANCE}.0, 0.0, 1.0);
}`;

const FSH = `
precision mediump float;
varying vec2 vUV; varying float vShade; varying float vGlow; varying float vFog;
uniform sampler2D uAtlas; uniform vec3 uFog; uniform float uTime;
void main() {
  vec3 col = texture2D(uAtlas, vUV).rgb * vShade;
  col += vGlow * vec3(0.20, 0.42, 0.48) * (0.65 + 0.35 * sin(uTime * 2.2));
  col = mix(col, uFog, smoothstep(0.5, 1.0, vFog));
  gl_FragColor = vec4(col, 1.0);
}`;

function persp(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*nf,-1, 0,0,2*far*near*nf,0]);
}

function view(px, py, pz, yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const rx = cy, ry = 0, rz = -sy;               // camera right
  const ux = sy * sp, uy = cp, uz = cy * sp;     // camera up
  const fx = -sy * cp, fy = sp, fz = -cy * cp;   // camera forward
  return new Float32Array([
    rx, ux, -fx, 0,  ry, uy, -fy, 0,  rz, uz, -fz, 0,
    -(rx*px + ry*py + rz*pz), -(ux*px + uy*py + uz*pz), (fx*px + fy*py + fz*pz), 1,
  ]);
}

// face: normal, 4 corner offsets (CCW seen from outside), base shade, atlas face class
const FACES = [
  { n: [0, 1, 0],  c: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]], s: 1.0,  fc: 0 },
  { n: [0, -1, 0], c: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]], s: 0.5,  fc: 2 },
  { n: [1, 0, 0],  c: [[1,0,1],[1,1,1],[1,1,0],[1,0,0]], s: 0.8,  fc: 1 },
  { n: [-1, 0, 0], c: [[0,0,0],[0,1,0],[0,1,1],[0,0,1]], s: 0.7,  fc: 1 },
  { n: [0, 0, 1],  c: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]], s: 0.9,  fc: 1 },
  { n: [0, 0, -1], c: [[1,0,0],[1,1,0],[0,1,0],[0,0,0]], s: 0.62, fc: 1 },
];
const CORNER_UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

export class Renderer {
  constructor(canvas, world, seed) {
    this.canvas = canvas;
    this.world = world;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;

    const atlasCanvas = document.createElement('canvas');
    this.atlas = buildAtlas(atlasCanvas, seed >>> 0);
    this.atlasTex = this._texture(atlasCanvas);
    this.prog = this._program(VSH, FSH);

    this.chunkVBO = new Map(); // "cx,cz" -> {vbo, ibo, count}
    this.dirty = new Set();
    this.time = 0;
    this.projections = null;
  }

  _texture(cv) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  _program(vs, fs) {
    const gl = this.gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    p.a = {}; p.u = {};
    const na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
    for (let i = 0; i < na; i++) { const inf = gl.getActiveAttrib(p, i); p.a[inf.name] = gl.getAttribLocation(p, inf.name); }
    const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < nu; i++) { const inf = gl.getActiveUniform(p, i); p.u[inf.name.replace('[0]', '')] = gl.getUniformLocation(p, inf.name); }
    return p;
  }

  markDirty(x, z) {
    this.dirty.add(Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK));
  }

  buildAll() {
    const n = Math.ceil(VIEW_DISTANCE / CHUNK);
    for (let cx = -n; cx <= n; cx++) for (let cz = -n; cz <= n; cz++) this.dirty.add(cx + ',' + cz);
    this.flushDirty();
  }

  flushDirty() {
    const gl = this.gl;
    for (const key of this.dirty) {
      const [cx, cz] = key.split(',').map(Number);
      const mesh = this._mesh(cx, cz);
      let entry = this.chunkVBO.get(key);
      if (!entry) { entry = { vbo: gl.createBuffer(), ibo: gl.createBuffer(), count: 0 }; this.chunkVBO.set(key, entry); }
      entry.count = mesh.idx.length;
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.verts, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
    }
    this.dirty.clear();
  }

  _mesh(cx, cz) {
    const w = this.world, verts = [], idx = [];
    const solid = (x, y, z) => w.get(x, y, z) !== BLOCK.AIR;
    for (let x = cx * CHUNK; x < cx * CHUNK + CHUNK; x++) {
      for (let z = cz * CHUNK; z < cz * CHUNK + CHUNK; z++) {
        for (let y = -18; y < 20; y++) {
          const t = w.get(x, y, z);
          if (t === BLOCK.AIR || t === BLOCK.BEACON) continue;
          const variant = w.variantOf(x, y, z);
          const glow = PALETTES[t] ? PALETTES[t].glow : 0;
          for (const f of FACES) {
            if (solid(x + f.n[0], y + f.n[1], z + f.n[2])) continue; // hidden-face culling
            const [u0, v0, u1, v1] = this.atlas.uv(t, f.fc, variant);
            const base = verts.length / VERT;
            for (let ci = 0; ci < 4; ci++) {
              const c = f.c[ci], uv = CORNER_UV[ci];
              // vertex ambient occlusion from the two plane neighbours + corner
              let n1 = [0, 0, 0], n2 = [0, 0, 0];
              if (f.n[0] !== 0)      { n1 = [0, c[1] ? 1 : -1, 0]; n2 = [0, 0, c[2] ? 1 : -1]; }
              else if (f.n[1] !== 0) { n1 = [c[0] ? 1 : -1, 0, 0]; n2 = [0, 0, c[2] ? 1 : -1]; }
              else                   { n1 = [c[0] ? 1 : -1, 0, 0]; n2 = [0, c[1] ? 1 : -1, 0]; }
              const sideA = solid(x + f.n[0] + n1[0], y + f.n[1] + n1[1], z + f.n[2] + n1[2]);
              const sideB = solid(x + f.n[0] + n2[0], y + f.n[1] + n2[1], z + f.n[2] + n2[2]);
              const corner = solid(x + f.n[0] + n1[0] + n2[0], y + f.n[1] + n1[1] + n2[1], z + f.n[2] + n1[2] + n2[2]);
              const ao = sideA && sideB ? 0.55 : (sideA || sideB || corner) ? 0.78 : 1.0;
              verts.push(x + c[0], y + c[1], z + c[2],
                u0 + (u1 - u0) * uv[0], v0 + (v1 - v0) * uv[1],
                f.s * ao, glow, 0);
            }
            idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }
    return { verts: new Float32Array(verts), idx: new Uint16Array(idx) };
  }

  update(dt) { this.time += dt; }

  // cam: {x,y,z,yaw,pitch}; returns view matrix for other draw passes
  beginScene(cam, fogRGB, aspect) {
    const gl = this.gl;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(fogRGB[0], fogRGB[1], fogRGB[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    this.proj = persp(1.22, aspect, 0.1, VIEW_DISTANCE * 1.2);
    this.viewM = view(cam.x, cam.y, cam.z, cam.yaw, cam.pitch);
    return this.viewM;
  }

  drawWorld(fogRGB) {
    const gl = this.gl, p = this.prog;
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(p.u.uAtlas, 0);
    gl.uniformMatrix4fv(p.u.uProj, false, this.proj);
    gl.uniformMatrix4fv(p.u.uView, false, this.viewM);
    gl.uniform3fv(p.u.uFog, fogRGB);
    gl.uniform1f(p.u.uTime, this.time);
    for (const [key, entry] of this.chunkVBO) {
      const [cx, cz] = key.split(',').map(Number);
      // crude view culling per chunk centre
      const wx = cx * CHUNK + CHUNK / 2 - this.camX, wz = cz * CHUNK + CHUNK / 2 - this.camZ;
      if (wx * wx + wz * wz > (VIEW_DISTANCE + CHUNK) * (VIEW_DISTANCE + CHUNK)) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.vbo);
      gl.enableVertexAttribArray(p.a.aPos);
      gl.vertexAttribPointer(p.a.aPos, 3, gl.FLOAT, false, VERT * 4, 0);
      gl.enableVertexAttribArray(p.a.aUV);
      gl.vertexAttribPointer(p.a.aUV, 2, gl.FLOAT, false, VERT * 4, 12);
      gl.enableVertexAttribArray(p.a.aShade);
      gl.vertexAttribPointer(p.a.aShade, 1, gl.FLOAT, false, VERT * 4, 20);
      gl.enableVertexAttribArray(p.a.aGlow);
      gl.vertexAttribPointer(p.a.aGlow, 1, gl.FLOAT, false, VERT * 4, 24);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.ibo);
      gl.drawElements(gl.TRIANGLES, entry.count, gl.UNSIGNED_SHORT, 0);
    }
  }

  setCamera(x, z) { this.camX = x; this.camZ = z; }
}
