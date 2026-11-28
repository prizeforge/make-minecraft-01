// Block catalogue for Skyfall Isles. Every block is original to this game: no names,
// textures or palettes taken from any other voxel game. Tiles are named into the
// procedural atlas built by mesh.js (atlas.js draws each tile from these names).
export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const LEAVES = 5;
export const SAND = 6;
export const PLANK = 7;
export const BRICK = 8;
export const SHARD = 9;
export const GLOWCAP = 10;
export const GLOWSTEM = 11;
export const GLOOMGRASS = 12;
export const GLOOMSTONE = 13;

// [top tile, side tile, bottom tile] per block id, index = block id.
export const BLOCK_TILES = {
  [GRASS]: ['grass_top', 'grass_side', 'dirt'],
  [DIRT]: ['dirt', 'dirt', 'dirt'],
  [STONE]: ['stone', 'stone', 'stone'],
  [WOOD]: ['wood_top', 'wood_side', 'wood_top'],
  [LEAVES]: ['leaves', 'leaves', 'leaves'],
  [SAND]: ['sand', 'sand', 'sand'],
  [PLANK]: ['plank', 'plank', 'plank'],
  [BRICK]: ['brick', 'brick', 'brick'],
  [SHARD]: ['shard', 'shard', 'shard'],
  [GLOWCAP]: ['glowcap', 'glowcap', 'glowcap'],
  [GLOWSTEM]: ['glowstem', 'glowstem', 'glowstem'],
  [GLOOMGRASS]: ['gloom_top', 'gloom_side', 'gloomstone'],
  [GLOOMSTONE]: ['gloomstone', 'gloomstone', 'gloomstone'],
};

export const BLOCK_NAMES = {
  [GRASS]: 'Meadow Grass',
  [DIRT]: 'Dirt',
  [STONE]: 'Stone',
  [WOOD]: 'Skywood Log',
  [LEAVES]: 'Skywood Leaves',
  [SAND]: 'Sand',
  [PLANK]: 'Skywood Plank',
  [BRICK]: 'Cloudbrick',
  [SHARD]: 'Sunshard',
  [GLOWCAP]: 'Glowcap',
  [GLOWSTEM]: 'Glowstem',
  [GLOOMGRASS]: 'Gloomgrass',
  [GLOOMSTONE]: 'Gloomstone',
};

// Blocks the player may pick up and place from the hotbar, in slot order.
export const HOTBAR_BLOCKS = [GRASS, DIRT, STONE, WOOD, PLANK, SAND, BRICK, LEAVES];

// A shard block is a goal pickup, not building material.
export function isShardBlock(id) {
  return id === SHARD;
}

// Solid blocks collide and hide neighbouring faces. Shards are solid too.
export function isSolid(id) {
  return id !== AIR;
}

// Blocks that never drop inventory when broken (trees on the under-isle regrow
// from glowstems, shards are the goal).
export function dropsInventory(id) {
  return id !== AIR && id !== SHARD;
}
