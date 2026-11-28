// WebGL renderer for Skyfall Isles: one shader for the voxel chunks, one tiny
// colour shader for the sun, the moon, the clouds and the block outline. No library,
// no network: the texture is the procedural atlas canvas, uploaded once.
import { buildAtlas } from './atlas.js';
import { MeshBuilder, CHUNK } from './mesh.js';
import { WORLD_X, WORLD_Z } from './world.js';

const VERT = `
attribute vec3 aPos;
attribute vec2 aUv;
attribute float aShade;
uniform mat4 uMvp;
varying vec2 vUv;
varying float vShade;
varying float vDepth;
void main() {
  vec4 p = uMvp * vec4(aPos, 1.0);
  gl_Position = p;
  vUv = aUv;
  vShade = aShade;
  vDepth = p.w;
}`;

const FRAG = `
precision mediump float;
uniform sampler2D uTex;
uniform vec3 uFogColor;
uniform vec2 uFogRange;
uniform vec3 uTint;
varying vec2 vUv;
varying float vShade;
varying float vDepth;
void main() {
  vec4 tex = texture2D(uTex, vUv);
  vec3 col = tex.rgb * vShade * uTint;
  float f = clamp((vDepth - uFogRange.x) / (uFogRange.y - uFogRange.x), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFogColor, f), 1.0);
}`;

const COLOR_VERT = `
attribute vec3 aPos;
uniform mat4 uMvp;
void main() { gl_Position = uMvp * vec4(aPos, 1.0); }`;

const COLOR_FRAG = `
precision mediump float;
uniform vec4 uColor;
void main() { gl_FragColor = uColor; }`;

function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

function mat4LookAt(eye, center, up) {
  const zx = eye[0] - center[0];
  const zy = eye[1] - center[1];
  const zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  const z = [zx / len, zy / len, zz / len];
  let xx = up[1] * z[2] - up[2] * z[1];
  let xy = up[2] * z[0] - up[0] * z[2];
  let xz = up[0] * z[1] - up[1] * z[0];
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = z[1] * xx - z[2] * xy;
  const yy = z[2] * xz - z[0] * xx;
  const yz = z[0] * xy - z[1] * xz;
  const out = new Float32Array(16);
  out[0] = xx; out[1] = yx; out[2] = z[0]; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = z[1]; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = z[2]; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]);
  out[15] = 1;
  return out;
}

function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

const DAY_SKY = [0.52, 0.76, 0.94];
const DUSK_SKY = [0.16, 0.12, 0.32];
const DAY_TINT = [1.0, 1.0, 1.0];
const DUSK_TINT = [0.72, 0.66, 0.95];

function lerp3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export class Renderer {
  constructor(canvas, world, seed) {
    this.canvas = canvas;
    this.world = world;
    const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL is not available in this browser.');
    this.gl = gl;
    this.builder = new MeshBuilder(world);
    this.flipAmount = 0;
    this.chunks = new Map();
    this.cloudSeed = seed;

    this.prog = this.makeProgram(VERT, FRAG);
    this.colorProg = this.makeProgram(COLOR_VERT, COLOR_FRAG);
    this.loc = {
      aPos: gl.getAttribLocation(this.prog, 'aPos'),
      aUv: gl.getAttribLocation(this.prog, 'aUv'),
      aShade: gl.getAttribLocation(this.prog, 'aShade'),
      uMvp: gl.getUniformLocation(this.prog, 'uMvp'),
      uTex: gl.getUniformLocation(this.prog, 'uTex'),
      uFogColor: gl.getUniformLocation(this.prog, 'uFogColor'),
      uFogRange: gl.getUniformLocation(this.prog, 'uFogRange'),
      uTint: gl.getUniformLocation(this.prog, 'uTint'),
      cPos: gl.getAttribLocation(this.colorProg, 'aPos'),
      cMvp: gl.getUniformLocation(this.colorProg, 'uMvp'),
      cColor: gl.getUniformLocation(this.colorProg, 'uColor'),
    };

    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buildAtlas(seed));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.colorVbo = gl.createBuffer();
    this.rebuildAll();
    this.resize();
  }

  makeProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vsSrc);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fsSrc);
    gl.compileShader(fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`shader link failed: ${gl.getProgramInfoLog(prog)}`);
    return prog;
  }

  rebuildAll() {
    for (let cz = 0; cz < WORLD_Z / CHUNK; cz += 1) {
      for (let cx = 0; cx < WORLD_X / CHUNK; cx += 1) this.rebuildChunk(cx, cz);
    }
  }

  rebuildChunk(cx, cz) {
    const gl = this.gl;
    const key = `${cx},${cz}`;
    const old = this.chunks.get(key);
    if (old) {
      for (const part of old.parts) {
        gl.deleteBuffer(part.pos);
        gl.deleteBuffer(part.uv);
        gl.deleteBuffer(part.shade);
        gl.deleteBuffer(part.idx);
      }
    }
    const mesh = this.builder.buildChunk(cx, cz);
    // WebGL1 draws Uint16 indices everywhere; Uint32 needs an extension that is
    // not guaranteed, so a chunk is split into parts of at most 60000 vertices.
    const parts = [];
    const vertsPerPart = 60000;
    const totalVerts = mesh.positions.length / 3;
    for (let base = 0; base < totalVerts; base += vertsPerPart) {
      const count = Math.min(vertsPerPart, totalVerts - base);
      const pos = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, pos);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions.subarray(base * 3, (base + count) * 3), gl.STATIC_DRAW);
      const uv = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uv);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs.subarray(base * 2, (base + count) * 2), gl.STATIC_DRAW);
      const shade = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, shade);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.shades.subarray(base, base + count), gl.STATIC_DRAW);
      const idx = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
      // Vertices are emitted face by face, four at a time, so every triangle sits
      // wholly inside one part: keep only the triangles whose vertices are local.
      const raw = mesh.indices;
      const local = [];
      for (let i = 0; i < raw.length; i += 3) {
        if (raw[i] >= base && raw[i] < base + count) {
          local.push(raw[i] - base, raw[i + 1] - base, raw[i + 2] - base);
        }
      }
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(local), gl.STATIC_DRAW);
      parts.push({ pos, uv, shade, idx, count: local.length });
    }
    this.chunks.set(key, { parts, count: mesh.count });
  }

  rebuildChunkAt(x, z) {
    this.rebuildChunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK));
  }

  resize() {
    const w = this.canvas.clientWidth || 1280;
    const h = this.canvas.clientHeight || 720;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.gl.viewport(0, 0, pw, ph);
    this.aspect = pw / ph;
  }

  drawColorQuads(mvp, quads, color) {
    const gl = this.gl;
    gl.useProgram(this.colorProg);
    gl.uniformMatrix4fv(this.loc.cMvp, false, mvp);
    gl.uniform4fv(this.loc.cColor, color);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.colorVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(quads), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(this.loc.cPos);
    gl.vertexAttribPointer(this.loc.cPos, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, quads.length / 3);
  }

  drawColorLines(mvp, lines, color) {
    const gl = this.gl;
    gl.useProgram(this.colorProg);
    gl.uniformMatrix4fv(this.loc.cMvp, false, mvp);
    gl.uniform4fv(this.loc.cColor, color);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.colorVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lines), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(this.loc.cPos);
    gl.vertexAttribPointer(this.loc.cPos, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.LINES, 0, lines.length / 3);
  }

  render(camera, time, highlight) {
    const gl = this.gl;
    this.resize();
    const f = this.flipAmount;
    const sky = lerp3(DAY_SKY, DUSK_SKY, f);
    const tint = lerp3(DAY_TINT, DUSK_TINT, f);
    gl.clearColor(sky[0], sky[1], sky[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    const eye = camera.eye();
    const fwd = camera.forward();
    const center = [eye[0] + fwd[0], eye[1] + fwd[1], eye[2] + fwd[2]];
    const up = camera.flipped ? [0, -1, 0] : [0, 1, 0];
    const view = mat4LookAt(eye, center, up);
    const proj = mat4Perspective((72 * Math.PI) / 180, this.aspect, 0.1, 400);
    const mvp = mat4Multiply(proj, view);

    // Sun in the day sky, a pale moon when gravity is flipped. The quad is built
    // from the camera's own right and up vectors, so it always faces the player.
    const sunDir = f < 0.5 ? [-0.35, 0.75, -0.55] : [0.4, 0.7, 0.5];
    const sunCenter = [eye[0] + sunDir[0] * 320, eye[1] + sunDir[1] * 320, eye[2] + sunDir[2] * 320];
    const up0 = camera.flipped ? [0, -1, 0] : [0, 1, 0];
    let rx = fwd[1] * up0[2] - fwd[2] * up0[1];
    let ry = fwd[2] * up0[0] - fwd[0] * up0[2];
    let rz = fwd[0] * up0[1] - fwd[1] * up0[0];
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    const ux = ry * fwd[2] - rz * fwd[1];
    const uy = rz * fwd[0] - rx * fwd[2];
    const uz = rx * fwd[1] - ry * fwd[0];
    const s = 22;
    const c00 = [sunCenter[0] - rx * s - ux * s, sunCenter[1] - ry * s - uy * s, sunCenter[2] - rz * s - uz * s];
    const c10 = [sunCenter[0] + rx * s - ux * s, sunCenter[1] + ry * s - uy * s, sunCenter[2] + rz * s - uz * s];
    const c11 = [sunCenter[0] + rx * s + ux * s, sunCenter[1] + ry * s + uy * s, sunCenter[2] + rz * s + uz * s];
    const c01 = [sunCenter[0] - rx * s + ux * s, sunCenter[1] - ry * s + uy * s, sunCenter[2] - rz * s + uz * s];
    const sunQuad = [...c00, ...c10, ...c11, ...c00, ...c11, ...c01];
    gl.disable(gl.DEPTH_TEST);
    this.drawColorQuads(mvp, sunQuad, f < 0.5 ? [1.0, 0.85, 0.4, 1] : [0.9, 0.85, 1.0, 1]);
    gl.enable(gl.DEPTH_TEST);

    // Voxel chunks.
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.loc.uMvp, false, mvp);
    gl.uniform3fv(this.loc.uFogColor, sky);
    gl.uniform2f(this.loc.uFogRange, 55, 150);
    gl.uniform3fv(this.loc.uTint, tint);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(this.loc.uTex, 0);
    for (const chunk of this.chunks.values()) {
      if (chunk.count === 0) continue;
      for (const part of chunk.parts) {
        gl.bindBuffer(gl.ARRAY_BUFFER, part.pos);
        gl.enableVertexAttribArray(this.loc.aPos);
        gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, part.uv);
        gl.enableVertexAttribArray(this.loc.aUv);
        gl.vertexAttribPointer(this.loc.aUv, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, part.shade);
        gl.enableVertexAttribArray(this.loc.aShade);
        gl.vertexAttribPointer(this.loc.aShade, 1, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.idx);
        gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_SHORT, 0);
      }
    }

    // Drifting clouds: flat translucent slabs between and above the isles.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const clouds = [];
    for (let i = 0; i < 12; i += 1) {
      const seed = i * 37.7;
      const cx = ((seed * 13.3 + time * (1.1 + (i % 3) * 0.4)) % 140) - 40;
      const cz = ((seed * 7.9) % 110) - 25;
      const cy = i % 2 === 0 ? 36.5 : 52.5;
      const w = 6 + (i % 4) * 2;
      const d = 4 + (i % 3) * 2;
      clouds.push(
        cx - w, cy, cz - d, cx + w, cy, cz - d, cx + w, cy, cz + d,
        cx - w, cy, cz - d, cx + w, cy, cz + d, cx - w, cy, cz + d,
      );
    }
    this.drawColorQuads(mvp, clouds, [1, 1, 1, 0.5]);
    gl.disable(gl.BLEND);

    // Outline around the block the player is looking at.
    if (highlight) {
      const [hx, hy, hz] = highlight;
      const e = 0.002;
      const c = [
        [hx - e, hy - e, hz - e], [hx + 1 + e, hy - e, hz - e], [hx + 1 + e, hy + 1 + e, hz - e], [hx - e, hy + 1 + e, hz - e],
        [hx - e, hy - e, hz + 1 + e], [hx + 1 + e, hy - e, hz + 1 + e], [hx + 1 + e, hy + 1 + e, hz + 1 + e], [hx - e, hy + 1 + e, hz + 1 + e],
      ];
      const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
      const lines = [];
      for (const [a, b] of edges) lines.push(...c[a], ...c[b]);
      this.drawColorLines(mvp, lines, [0.1, 0.1, 0.1, 1]);
    }
  }
}
