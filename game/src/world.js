// World generation for Skyfall Isles: two floating islands in one sky, grown from a
// single seed. The Sun Isle floats below, grassy and bright; the Gloom Isle hangs
// upside-down above it, its walkable face pointing down at the sky. Between them drift
// a few stray rocks to catch a falling player. Nothing here is random at run time:
// the same seed always builds the same world.
import {
  AIR, GRASS, DIRT, STONE, WOOD, LEAVES, SAND, PLANK, BRICK, SHARD,
  GLOWCAP, GLOWSTEM, GLOOMGRASS, GLOOMSTONE,
} from './blocks.js';
import { makeNoise2D, mulberry32 } from './random.js';

export const WORLD_X = 64;
export const WORLD_Z = 64;
export const WORLD_Y = 56;
export const SHARD_TOTAL = 8;

const CX = WORLD_X / 2;
const CZ = WORLD_Z / 2;

// The Sun Isle's ground sits around this height; the Gloom Isle's walkable face
// (its underside) sits around GLOOM_FACE_Y.
export const SUN_BASE_Y = 26;
export const GLOOM_FACE_Y = 40;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.data = new Uint8Array(WORLD_X * WORLD_Y * WORLD_Z);
    this.shardPositions = [];
    this.spawn = { x: CX + 0.5, y: SUN_BASE_Y + 3, z: CZ + 0.5 };
    this.gloomSpawn = { x: CX + 0.5, y: GLOOM_FACE_Y - 2.6, z: CZ + 0.5 };
    this.generate();
  }

  index(x, y, z) {
    return (y * WORLD_Z + z) * WORLD_X + x;
  }

  inBounds(x, y, z) {
    return x >= 0 && x < WORLD_X && y >= 0 && y < WORLD_Y && z >= 0 && z < WORLD_Z;
  }

  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return AIR;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return false;
    this.data[this.index(x, y, z)] = id;
    return true;
  }

  generate() {
    const noise = makeNoise2D(this.seed);
    const rand = mulberry32(this.seed ^ 0x9e3779b9);
    this.buildSunIsle(noise, rand);
    this.buildGloomIsle(noise, rand);
    this.buildDriftRocks(rand);
    this.plantTrees(rand);
    this.plantGlowshrooms(rand);
    this.placeShards(rand);
  }

  // Distance from the island centre, 0 at the middle, 1 at the rim, >1 outside.
  rim(x, z, radius) {
    const dx = (x + 0.5 - CX) / radius;
    const dz = (z + 0.5 - CZ) / radius;
    return Math.sqrt(dx * dx + dz * dz);
  }

  buildSunIsle(noise, rand) {
    const radius = 27;
    for (let x = 0; x < WORLD_X; x += 1) {
      for (let z = 0; z < WORLD_Z; z += 1) {
        const r = this.rim(x, z, radius);
        if (r > 1) continue;
        // Rolling ground, higher near the middle, sagging toward the rim.
        const hills = noise(x * 0.09, z * 0.09) * 2.2 + noise(x * 0.23 + 40, z * 0.23) * 0.8;
        const top = Math.round(SUN_BASE_Y + hills - r * r * 7);
        // The island tapers to a rocky point underneath.
        const depth = Math.round(3 + (1 - r) * 7 + rand() * 2);
        for (let y = top; y > top - depth; y -= 1) {
          let id = STONE;
          if (y === top) id = r > 0.86 ? SAND : GRASS;
          else if (y > top - 3) id = r > 0.86 ? SAND : DIRT;
          this.set(x, y, z, id);
        }
        // A sandy beach ring where the rim meets the grass.
        if (r > 0.8 && r <= 0.92) this.set(x, top, z, SAND);
      }
    }
    // A small brick ruin near the middle: a reason to walk over and look.
    const rx = Math.floor(CX) - 6;
    const rz = Math.floor(CZ) + 5;
    for (let dx = 0; dx < 4; dx += 1) {
      for (let dz = 0; dz < 3; dz += 1) {
        const top = this.groundTop(rx + dx, rz + dz);
        if (top < 0) continue;
        this.set(rx + dx, top + 1, rz + dz, BRICK);
        if ((dx === 0 || dx === 3) && dz !== 1) this.set(rx + dx, top + 2, rz + dz, BRICK);
      }
    }
    this.set(rx + 1, this.groundTop(rx + 1, rz + 1) + 2, rz + 1, PLANK);
  }

  // The Gloom Isle hangs above, upside down: its body fills upward from its
  // walkable face, and the face itself is bumpy, like a cave ceiling you walk on.
  buildGloomIsle(noise, rand) {
    const radius = 22;
    for (let x = 0; x < WORLD_X; x += 1) {
      for (let z = 0; z < WORLD_Z; z += 1) {
        const r = this.rim(x, z, radius);
        if (r > 1) continue;
        const bumps = noise(x * 0.11 + 90, z * 0.11 + 30) * 1.8;
        const face = Math.round(GLOOM_FACE_Y + bumps + r * r * 4);
        const thickness = Math.round(4 + (1 - r) * 6 + rand() * 2);
        for (let y = face; y < face + thickness && y < WORLD_Y; y += 1) {
          let id = GLOOMSTONE;
          if (y === face) id = GLOOMGRASS;
          else if (y === face + 1 && rand() < 0.25) id = STONE;
          this.set(x, y, z, id);
        }
      }
    }
  }

  // Stray rocks between the isles: a falling player can land on one, and a bold
  // one can hop across them instead of waiting for the flip.
  buildDriftRocks(rand) {
    const spots = [
      [CX - 14, 33, CZ - 6, 3], [CX + 12, 34, CZ + 9, 3], [CX + 2, 32, CZ - 15, 2],
      [CX - 4, 35, CZ + 14, 2], [CX + 18, 33, CZ - 10, 2], [CX - 19, 34, CZ + 3, 2],
    ];
    for (const [sx, sy, sz, size] of spots) {
      for (let dx = -size; dx <= size; dx += 1) {
        for (let dz = -size; dz <= size; dz += 1) {
          if (Math.abs(dx) + Math.abs(dz) > size + 1) continue;
          const top = sy + (rand() < 0.4 ? 1 : 0);
          this.set(Math.round(sx) + dx, top, Math.round(sz) + dz, STONE);
          if (rand() < 0.5) this.set(Math.round(sx) + dx, top - 1, Math.round(sz) + dz, STONE);
        }
      }
      this.set(Math.round(sx), sy + 1, Math.round(sz), GRASS);
    }
  }

  groundTop(x, z) {
    for (let y = WORLD_Y - 1; y >= 0; y -= 1) {
      const id = this.get(x, y, z);
      if (id !== AIR && y < GLOOM_FACE_Y - 2) return y;
    }
    return -1;
  }

  // The lowest block of the Gloom Isle's body at this column: its walkable face.
  // Search upward from above the Sun Isle, matching only gloom blocks, so drift
  // rocks and the Sun Isle itself never answer for the face.
  gloomFace(x, z) {
    for (let y = 34; y < WORLD_Y; y += 1) {
      const id = this.get(x, y, z);
      if (id === GLOOMGRASS || id === GLOOMSTONE) return y;
    }
    return -1;
  }

  plantTrees(rand) {
    let planted = 0;
    let guard = 0;
    while (planted < 7 && guard < 300) {
      guard += 1;
      const x = 6 + Math.floor(rand() * (WORLD_X - 12));
      const z = 6 + Math.floor(rand() * (WORLD_Z - 12));
      if (this.rim(x, z, 24) > 0.8) continue;
      const top = this.groundTop(x, z);
      if (top < 0 || this.get(x, top, z) !== GRASS) continue;
      const height = 4 + Math.floor(rand() * 2);
      for (let y = top + 1; y <= top + height; y += 1) this.set(x, y, z, WOOD);
      for (let dy = height - 1; dy <= height + 1; dy += 1) {
        const spread = dy === height + 1 ? 1 : 2;
        for (let dx = -spread; dx <= spread; dx += 1) {
          for (let dz = -spread; dz <= spread; dz += 1) {
            if (dx === 0 && dz === 0 && dy <= height) continue;
            if (Math.abs(dx) === spread && Math.abs(dz) === spread && rand() < 0.6) continue;
            if (this.get(x + dx, top + dy, z + dz) === AIR) this.set(x + dx, top + dy, z + dz, LEAVES);
          }
        }
      }
      this.set(x, top + height + 2, z, LEAVES);
      planted += 1;
    }
  }

  // Under-isle mushrooms hang downward from the gloom face, glowing faintly.
  plantGlowshrooms(rand) {
    let planted = 0;
    let guard = 0;
    while (planted < 6 && guard < 300) {
      guard += 1;
      const x = 8 + Math.floor(rand() * (WORLD_X - 16));
      const z = 8 + Math.floor(rand() * (WORLD_Z - 16));
      if (this.rim(x, z, 19) > 0.75) continue;
      const face = this.gloomFace(x, z);
      if (face < 0 || this.get(x, face, z) !== GLOOMGRASS) continue;
      const len = 2 + Math.floor(rand() * 2);
      for (let i = 1; i <= len; i += 1) this.set(x, face - i, z, GLOWSTEM);
      this.set(x, face - len - 1, z, GLOWCAP);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (rand() < 0.6) this.set(x + dx, face - len - 1, z + dz, GLOWCAP);
      }
      planted += 1;
    }
  }

  // Eight sunshards: four standing on the Sun Isle, four hanging under the Gloom
  // Isle's face, so half the goal needs flipped gravity to reach.
  placeShards(rand) {
    const spots = [];
    let guard = 0;
    while (spots.length < 4 && guard < 400) {
      guard += 1;
      const x = 5 + Math.floor(rand() * (WORLD_X - 10));
      const z = 5 + Math.floor(rand() * (WORLD_Z - 10));
      if (this.rim(x, z, 24) > 0.85) continue;
      const top = this.groundTop(x, z);
      if (top < 0 || this.get(x, top, z) === AIR) continue;
      if (spots.some(([sx, sz]) => Math.abs(sx - x) + Math.abs(sz - z) < 8)) continue;
      spots.push([x, top + 1, z]);
    }
    guard = 0;
    while (spots.length < 8 && guard < 400) {
      guard += 1;
      const x = 8 + Math.floor(rand() * (WORLD_X - 16));
      const z = 8 + Math.floor(rand() * (WORLD_Z - 16));
      if (this.rim(x, z, 19) > 0.8) continue;
      const face = this.gloomFace(x, z);
      if (face < 0) continue;
      if (spots.some(([sx, , sz]) => Math.abs(sx - x) + Math.abs(sz - z) < 8)) continue;
      spots.push([x, face - 1, z]);
    }
    for (const [x, y, z] of spots) {
      this.set(x, y, z, SHARD);
      this.shardPositions.push([x, y, z]);
    }
  }
}
