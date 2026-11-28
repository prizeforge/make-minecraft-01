// Procedural texture atlas for Skyfall Isles. Every tile is drawn pixel by pixel on a
// small canvas with a seeded random, so the game ships no image files and loads
// nothing from the network. One 256x256 canvas holds a 4x4 grid of 64x64 tiles;
// the mesh code maps each block face to a tile by name.
import { mulberry32 } from './random.js';

export const TILE_SIZE = 64;
export const ATLAS_COLS = 4;
export const TILE_NAMES = [
  'grass_top', 'grass_side', 'dirt', 'stone',
  'wood_top', 'wood_side', 'leaves', 'sand',
  'plank', 'brick', 'shard', 'glowcap',
  'glowstem', 'gloom_top', 'gloom_side', 'gloomstone',
];

export const TILE_UV = {};
TILE_NAMES.forEach((name, i) => {
  const col = i % ATLAS_COLS;
  const row = Math.floor(i / ATLAS_COLS);
  // v is flipped: the renderer uploads the canvas with UNPACK_FLIP_Y_WEBGL, so
  // canvas row 0 (top) lands at v near 1. v0 is the bottom edge of the tile.
  TILE_UV[name] = { u0: col / ATLAS_COLS, v0: 1 - (row + 1) / ATLAS_COLS, u1: (col + 1) / ATLAS_COLS, v1: 1 - row / ATLAS_COLS };
});

function px(ctx, x, y, r, g, b) {
  ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
  ctx.fillRect(x, y, 1, 1);
}

function speckle(ctx, ox, oy, rand, base, vary) {
  for (let y = 0; y < TILE_SIZE; y += 1) {
    for (let x = 0; x < TILE_SIZE; x += 1) {
      const v = (rand() - 0.5) * 2 * vary;
      px(ctx, ox + x, oy + y, base[0] + v, base[1] + v, base[2] + v);
    }
  }
}

function drawTile(ctx, name, ox, oy, rand) {
  switch (name) {
    case 'grass_top': {
      speckle(ctx, ox, oy, rand, [96, 168, 74], 26);
      for (let i = 0; i < 90; i += 1) {
        const x = Math.floor(rand() * TILE_SIZE);
        const y = Math.floor(rand() * TILE_SIZE);
        px(ctx, ox + x, oy + y, 60 + rand() * 40, 130 + rand() * 50, 50);
      }
      break;
    }
    case 'grass_side': {
      speckle(ctx, ox, oy, rand, [134, 96, 62], 18);
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < TILE_SIZE; x += 1) {
          const d = rand();
          const g = d < 0.5 ? [86, 158, 66] : [70, 138, 58];
          px(ctx, ox + x, oy + y, g[0] + (rand() - 0.5) * 20, g[1] + (rand() - 0.5) * 20, g[2]);
        }
      }
      break;
    }
    case 'dirt': {
      speckle(ctx, ox, oy, rand, [134, 96, 62], 22);
      for (let i = 0; i < 26; i += 1) {
        px(ctx, ox + Math.floor(rand() * TILE_SIZE), oy + Math.floor(rand() * TILE_SIZE), 96, 68, 44);
      }
      break;
    }
    case 'stone': {
      speckle(ctx, ox, oy, rand, [128, 128, 130], 12);
      ctx.strokeStyle = 'rgba(90,90,94,0.8)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i += 1) {
        const y = Math.floor(rand() * TILE_SIZE);
        ctx.beginPath();
        ctx.moveTo(ox, oy + y);
        ctx.lineTo(ox + TILE_SIZE, oy + y + Math.floor(rand() * 5) - 2);
        ctx.stroke();
      }
      break;
    }
    case 'wood_top': {
      speckle(ctx, ox, oy, rand, [176, 142, 96], 10);
      ctx.strokeStyle = 'rgba(120,90,52,0.9)';
      for (let r = 30; r > 4; r -= 8) {
        ctx.beginPath();
        ctx.arc(ox + 32, oy + 32, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'wood_side': {
      speckle(ctx, ox, oy, rand, [122, 88, 50], 12);
      for (let x = 0; x < TILE_SIZE; x += 8) {
        ctx.fillStyle = 'rgba(90,62,32,0.55)';
        ctx.fillRect(ox + x, oy, 2, TILE_SIZE);
      }
      break;
    }
    case 'leaves': {
      speckle(ctx, ox, oy, rand, [52, 110, 52], 30);
      for (let i = 0; i < 60; i += 1) {
        px(ctx, ox + Math.floor(rand() * TILE_SIZE), oy + Math.floor(rand() * TILE_SIZE), 24, 60, 26);
      }
      break;
    }
    case 'sand': {
      speckle(ctx, ox, oy, rand, [219, 198, 148], 14);
      break;
    }
    case 'plank': {
      speckle(ctx, ox, oy, rand, [188, 152, 102], 10);
      ctx.fillStyle = 'rgba(120,86,48,0.8)';
      for (let y = 15; y < TILE_SIZE; y += 16) ctx.fillRect(ox, oy + y, TILE_SIZE, 2);
      break;
    }
    case 'brick': {
      speckle(ctx, ox, oy, rand, [168, 104, 88], 10);
      ctx.fillStyle = 'rgba(240,228,210,0.85)';
      for (let y = 0; y < TILE_SIZE; y += 16) ctx.fillRect(ox, oy + y, TILE_SIZE, 2);
      for (let row = 0; row < 4; row += 1) {
        const off = row % 2 === 0 ? 0 : 16;
        for (let x = off; x < TILE_SIZE; x += 32) ctx.fillRect(ox + x, oy + row * 16, 2, 16);
      }
      break;
    }
    case 'shard': {
      speckle(ctx, ox, oy, rand, [250, 196, 60], 18);
      ctx.fillStyle = 'rgba(255,255,220,0.9)';
      ctx.beginPath();
      ctx.moveTo(ox + 32, oy + 4);
      ctx.lineTo(ox + 52, oy + 34);
      ctx.lineTo(ox + 40, oy + 60);
      ctx.lineTo(ox + 24, oy + 60);
      ctx.lineTo(ox + 12, oy + 34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fillRect(ox + 28, oy + 12, 4, 34);
      break;
    }
    case 'glowcap': {
      speckle(ctx, ox, oy, rand, [150, 92, 190], 16);
      for (let i = 0; i < 14; i += 1) {
        px(ctx, ox + Math.floor(rand() * TILE_SIZE), oy + Math.floor(rand() * TILE_SIZE), 235, 210, 255);
      }
      break;
    }
    case 'glowstem': {
      speckle(ctx, ox, oy, rand, [196, 178, 220], 12);
      ctx.fillStyle = 'rgba(150,110,190,0.7)';
      ctx.fillRect(ox + 28, oy, 8, TILE_SIZE);
      break;
    }
    case 'gloom_top': {
      speckle(ctx, ox, oy, rand, [104, 86, 148], 22);
      for (let i = 0; i < 50; i += 1) {
        px(ctx, ox + Math.floor(rand() * TILE_SIZE), oy + Math.floor(rand() * TILE_SIZE), 160, 140, 210);
      }
      break;
    }
    case 'gloom_side': {
      speckle(ctx, ox, oy, rand, [84, 78, 104], 16);
      for (let y = 0; y < 14; y += 1) {
        for (let x = 0; x < TILE_SIZE; x += 1) {
          px(ctx, ox + x, oy + y, 104 + rand() * 30, 86 + rand() * 30, 148 + rand() * 30);
        }
      }
      break;
    }
    case 'gloomstone': {
      speckle(ctx, ox, oy, rand, [112, 105, 132], 12);
      ctx.strokeStyle = 'rgba(60,56,78,0.8)';
      for (let i = 0; i < 4; i += 1) {
        const y = Math.floor(rand() * TILE_SIZE);
        ctx.beginPath();
        ctx.moveTo(ox, oy + y);
        ctx.lineTo(ox + TILE_SIZE, oy + y);
        ctx.stroke();
      }
      break;
    }
    default:
      speckle(ctx, ox, oy, rand, [255, 0, 255], 0);
  }
}

// Build the atlas canvas once and hand it to the renderer as a texture.
export function buildAtlas(seed) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE * ATLAS_COLS;
  canvas.height = TILE_SIZE * ATLAS_COLS;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(seed ^ 0x51ab);
  TILE_NAMES.forEach((name, i) => {
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    drawTile(ctx, name, col * TILE_SIZE, row * TILE_SIZE, rand);
  });
  return canvas;
}
