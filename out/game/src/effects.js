// SEEDFALL — visual effects on top of the core renderer: mining and growth
// particle bursts, growth-stage sprout quads, the white highlight outline on
// the targeted block, drifting clouds. No libraries.

import { PALETTES } from './world.js';
import { CHUNK, VIEW_DISTANCE } from './renderer.js';

const LINE_VSH = `
attribute vec3 aPos; uniform mat4 uProj; uniform mat4 uView;
void main() { gl_Position = uProj * uView * vec4(aPos, 1.0); }`;

const LINE_FSH = `
precision mediump float; uniform vec4 uColor;
void main() { gl_FragColor = uColor; }`;

const PT_VSH = `
attribute vec3 aPos; attribute vec3 aCol; attribute float aSize;
uniform mat4 uProj; uniform mat4 uView; varying vec3 vCol; varying float vFog;
void main() {
  vec4 eye = uView * vec4(aPos, 1.0);
  gl_Position = uProj * eye;
  gl_PointSize = aSize;
  vCol = aCol; vFog = clamp(length(eye.xyz) / ${VIEW_DISTANCE}.0, 0.0, 1.0);
}`;

const PT_FSH = `
precision mediump float; varying vec3 vCol; varying float vFog; uniform vec3 uFog;
void main() { gl_FragColor = vec4(mix(vCol, uFog, smoothstep(0.5, 1.0, vFog)), 1.0); }`;

function hexRGB(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

const CUBE_EDGES = [
  [0,0,0,1,0,0],[1,0,0,1,0,1],[1,0,1,0,0,1],[0,0,1,0,0,0],
  [0,1,0,1,1,0],[1,1,0,1,1,1],[1,1,1,0,1,1],[0,1,1,0,1,0],
  [0,0,0,0,1,0],[1,0,0,1,1,0],[1,0,1,1,1,1],[0,0,1,0,1,1],
];

export class Effects {
  constructor(gl, world) {
    this.gl = gl;
    this.world = world;
    this.particles = [];
    this.lineProg = this._program(LINE_VSH, LINE_FSH);
    this.ptProg = this._program(PT_VSH, PT_FSH);
    this.lineVBO = gl.createBuffer();
    this.ptVBO = gl.createBuffer();
    this.clouds = [];
    let s = 97;
    const rand = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (let i = 0; i < 16; i++) {
      this.clouds.push({
        x: (rand() - 0.5) * 240, y: 32 + rand() * 14, z: (rand() - 0.5) * 240,
        w: 12 + rand() * 22, d: 8 + rand() * 16, sp: 0.4 + rand() * 0.6,
      });
    }
    this.cloudVBO = gl.createBuffer();
    this.time = 0;
    this.dirtyChunks = new Set();
  }

  _program(vs, fs) {
    const gl = this.gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('fx shader: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('fx link: ' + gl.getProgramInfoLog(p));
    p.a = {}; p.u = {};
    const na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
    for (let i = 0; i < na; i++) { const inf = gl.getActiveAttrib(p, i); p.a[inf.name] = gl.getAttribLocation(p, inf.name); }
    const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < nu; i++) { const inf = gl.getActiveUniform(p, i); p.u[inf.name.replace('[0]', '')] = gl.getUniformLocation(p, inf.name); }
    return p;
  }

  dirty(x, z) {
    this.dirtyChunks.add(Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK));
  }
  takeDirty() {
    const d = [...this.dirtyChunks];
    this.dirtyChunks.clear();
    return d;
  }

  // particle burst: mining (brown/grey debris of the block) or growth completion
  burst(x, y, z, hexColor, n = 14) {
    const c = hexRGB(hexColor);
    let s = ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791) ^ (n * 2654435761)) >>> 0;
    const rand = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (let i = 0; i < n; i++) {
      const life = 0.45 + rand() * 0.5;
      this.particles.push({
        x: x + 0.5 + (rand() - 0.5) * 0.7, y: y + 0.5 + (rand() - 0.5) * 0.7, z: z + 0.5 + (rand() - 0.5) * 0.7,
        vx: (rand() - 0.5) * 3.4, vy: rand() * 3.6 + 0.8, vz: (rand() - 0.5) * 3.4,
        life, max: life,
        r: Math.min(1, c[0] * (0.75 + rand() * 0.5)),
        g: Math.min(1, c[1] * (0.75 + rand() * 0.5)),
        b: Math.min(1, c[2] * (0.75 + rand() * 0.5)),
        size: 3.5 + rand() * 4.5,
      });
    }
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
  }

  step(dt) {
    this.time += dt;
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= 9.5 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const c of this.clouds) {
      c.x += c.sp * dt;
      if (c.x > 140) c.x = -140;
    }
  }

  setHighlight(x, y, z) { this.highlight = { x, y, z }; }
  clearHighlight() { this.highlight = null; }

  _drawLines(verts, colorRGB, alpha, proj, viewM) {
    const gl = this.gl, p = this.lineProg;
    if (verts.length === 0) return;
    gl.useProgram(p);
    gl.uniformMatrix4fv(p.u.uProj, false, proj);
    gl.uniformMatrix4fv(p.u.uView, false, viewM);
    gl.uniform4f(p.u.uColor, colorRGB[0], colorRGB[1], colorRGB[2], alpha);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineVBO);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(p.a.aPos);
    gl.vertexAttribPointer(p.a.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.LINES, 0, verts.length / 3);
  }

  // proj/view from renderer.beginScene; growingList: game.growing; fogRGB for particles
  render(proj, viewM, fogRGB, growingList) {
    const gl = this.gl;

    // clouds: thin white slabs far above, additive-ish
    const cv = [];
    for (const c of this.clouds) {
      const x0 = c.x - c.w / 2, x1 = c.x + c.w / 2, z0 = c.z - c.d / 2, z1 = c.z + c.d / 2, y = c.y;
      cv.push(x0,y,z0, x1,y,z0, x1,y,z1, x0,y,z0, x1,y,z1, x0,y,z1);
    }
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    this._drawLines([], [0,0,0], 0, proj, viewM); // no-op keep program state minimal
    const p2 = this.lineProg;
    gl.useProgram(p2);
    gl.uniformMatrix4fv(p2.u.uProj, false, proj);
    gl.uniformMatrix4fv(p2.u.uView, false, viewM);
    gl.uniform4f(p2.u.uColor, 1, 1, 1, 0.22);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudVBO);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cv), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(p2.a.aPos);
    gl.vertexAttribPointer(p2.a.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, cv.length / 3);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);

    // highlight outline: bright white cube edges around the targeted block
    if (this.highlight) {
      const { x, y, z } = this.highlight;
      const verts = [];
      for (const e of CUBE_EDGES) {
        verts.push(x + e[0], y + e[1], z + e[2], x + e[3], y + e[4], z + e[5]);
      }
      gl.disable(gl.DEPTH_TEST); // always visible
      this._drawLines(verts, [1, 1, 1], 1.0, proj, viewM);
      gl.enable(gl.DEPTH_TEST);
    }

    // particles: point sprites
    if (this.particles.length > 0) {
      const p = this.ptProg;
      const buf = [];
      for (const pt of this.particles) {
        buf.push(pt.x, pt.y, pt.z, pt.r, pt.g, pt.b, pt.size * (pt.life / pt.max) + 2);
      }
      gl.useProgram(p);
      gl.uniformMatrix4fv(p.u.uProj, false, proj);
      gl.uniformMatrix4fv(p.u.uView, false, viewM);
      gl.uniform3fv(p.u.uFog, fogRGB);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ptVBO);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(buf), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(p.a.aPos);
      gl.vertexAttribPointer(p.a.aPos, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(p.a.aCol);
      gl.vertexAttribPointer(p.a.aCol, 3, gl.FLOAT, false, 28, 12);
      gl.enableVertexAttribArray(p.a.aSize);
      gl.vertexAttribPointer(p.a.aSize, 1, gl.FLOAT, false, 28, 24);
      gl.drawArrays(gl.POINTS, 0, this.particles.length);
    }

    // sprouts: small quads (billboard-ish upright crosses) for growing stages
    if (growingList && growingList.length > 0) {
      const verts = [];
      for (const g of growingList) {
        const sc = g.stage === 0 ? 0.3 : 0.6;
        const cxp = g.x + 0.5, czp = g.z + 0.5, base = g.y;
        const c = hexRGB(PALETTES[g.type].top);
        // two crossed quads as triangle pairs (line-based cheap stand-in: 4 posts)
        verts.push(
          cxp - sc, base, czp - sc, cxp + sc, base, czp + sc,
          cxp + sc, base, czp - sc, cxp - sc, base, czp + sc,
          cxp, base, czp - sc, cxp, base, czp + sc,
          cxp - sc, base, czp, cxp + sc, base, czp,
        );
      }
      gl.disable(gl.DEPTH_TEST);
      this._drawLines(verts, [0.4, 1.0, 0.45], 0.9, proj, viewM);
      gl.enable(gl.DEPTH_TEST);
    }
  }
}
