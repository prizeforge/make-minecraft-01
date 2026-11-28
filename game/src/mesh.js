// Chunk meshing for Skyfall Isles. The world is cut into 16x16-column chunks; each
// chunk becomes one static triangle mesh of the block faces that touch air, with a
// small inset on the UVs so neighbouring tiles never bleed into each other. A block
// edit rebuilds only its own chunk. Shading is baked per face: tops bright, sides
// mid, bottoms dark, so the two islands read at a glance.
import { AIR, BLOCK_TILES, isSolid } from './blocks.js';
import { TILE_UV } from './atlas.js';
import { WORLD_X, WORLD_Y, WORLD_Z } from './world.js';

export const CHUNK = 16;

const INSET = 0.5 / 256;

// One face of a cube: the four corner offsets (in block-local space) and the
// direction the face points. Corners are wound counter-clockwise seen from outside.
const FACES = [
  { dir: [1, 0, 0], shade: 0.82, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], tile: 1 },
  { dir: [-1, 0, 0], shade: 0.82, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], tile: 1 },
  { dir: [0, 1, 0], shade: 1.0, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], tile: 0 },
  { dir: [0, -1, 0], shade: 0.68, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], tile: 2 },
  { dir: [0, 0, 1], shade: 0.92, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], tile: 1 },
  { dir: [0, 0, -1], shade: 0.72, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], tile: 1 },
];

// Corner UVs in the same order as the corners above: (0,0) bottom-left of the tile.
const CORNER_UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

export class MeshBuilder {
  constructor(world) {
    this.world = world;
    this.chunkCols = WORLD_X / CHUNK;
    this.chunkRows = WORLD_Z / CHUNK;
  }

  chunkKey(cx, cz) {
    return cz * this.chunkCols + cx;
  }

  // Rebuild one chunk into flat arrays the renderer uploads to a VBO.
  buildChunk(cx, cz) {
    const positions = [];
    const uvs = [];
    const shades = [];
    const indices = [];
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;
    let vertex = 0;
    for (let y = 0; y < WORLD_Y; y += 1) {
      for (let z = z0; z < z0 + CHUNK; z += 1) {
        for (let x = x0; x < x0 + CHUNK; x += 1) {
          const id = this.world.get(x, y, z);
          if (id === AIR) continue;
          const tiles = BLOCK_TILES[id];
          if (!tiles) continue;
          for (const face of FACES) {
            const nx = x + face.dir[0];
            const ny = y + face.dir[1];
            const nz = z + face.dir[2];
            if (isSolid(this.world.get(nx, ny, nz))) continue;
            const tile = TILE_UV[tiles[face.tile]];
            for (let c = 0; c < 4; c += 1) {
              const corner = face.corners[c];
              positions.push(x + corner[0], y + corner[1], z + corner[2]);
              const [cu, cv] = CORNER_UV[c];
              uvs.push(
                tile.u0 + INSET + cu * (tile.u1 - tile.u0 - INSET * 2),
                tile.v0 + INSET + cv * (tile.v1 - tile.v0 - INSET * 2),
              );
              shades.push(face.shade);
            }
            indices.push(vertex, vertex + 1, vertex + 2, vertex, vertex + 2, vertex + 3);
            vertex += 4;
          }
        }
      }
    }
    return {
      positions: new Float32Array(positions),
      uvs: new Float32Array(uvs),
      shades: new Float32Array(shades),
      indices: new Uint32Array(indices),
      count: indices.length,
    };
  }
}
