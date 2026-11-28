// Screenshot scenes behind ?shot=start|play|twist|win. Each one starts from the same
// seed and plays the real rules forward with scripted moves, so the same seed always
// gives the same frame: a title vista, a dig-and-build moment, gravity flipped onto
// the Gloom Isle, and the win screen. The page sets window.__shotReady once the
// scene has rendered.
import { MODE_PLAY, MODE_TITLE } from './game.js';
import { PLANK, WOOD, BRICK, STONE, GLOWSTEM, GLOWCAP } from './blocks.js';
import { WORLD_X, WORLD_Z } from './world.js';

const CX = WORLD_X / 2;
const CZ = WORLD_Z / 2;

function lookAt(game, yaw, pitch) {
  game.player.yaw = yaw;
  game.player.pitch = pitch;
}

// A small demo build in front of the player: a plank stair and a wood-and-brick
// lookout, the kind of thing a player makes in their first minutes.
function buildDemo(game) {
  const p = game.player.pos;
  const fwd = game.player.forward();
  const bx = Math.floor(p.x + fwd[0] * 4);
  const bz = Math.floor(p.z + fwd[2] * 4);
  const ground = game.world.groundTop(bx, bz);
  if (ground < 0) return;
  for (let i = 0; i < 3; i += 1) {
    game.setBlock(bx + i, ground + 1 + i, bz, PLANK);
    game.setBlock(bx + i, ground + 1 + i, bz + 1, PLANK);
  }
  game.setBlock(bx + 2, ground + 4, bz, WOOD);
  game.setBlock(bx + 2, ground + 5, bz, WOOD);
  game.setBlock(bx + 1, ground + 6, bz, BRICK);
  game.setBlock(bx + 2, ground + 6, bz, BRICK);
  game.setBlock(bx + 3, ground + 6, bz, BRICK);
  game.setBlock(bx + 2, ground + 6, bz, STONE);
}

export function stageShot(name, game) {
  const world = game.world;
  if (name === 'play' || name === 'twist' || name === 'win') {
    game.mode = MODE_PLAY;
    game.showOverlay(null);
  }

  if (name === 'start') {
    game.mode = MODE_TITLE;
    game.showOverlay('title');
    // From a high corner, looking down at the Sun Isle with the Gloom Isle
    // hanging above it, so the title sits over the whole world.
    game.player.pos = { x: CX + 18, y: 37, z: CZ + 18 };
    lookAt(game, Math.PI * 0.25, -0.32);
    return;
  }

  if (name === 'play') {
    // Stand on the Sun Isle looking at a fresh build, one shard already mined.
    const sun = world.shardPositions
      .filter(([, y]) => y > 30)
      .map(([x, y, z]) => ({ x, y, z, r: Math.hypot(x - CX, z - CZ) }))
      .sort((a, b) => a.r - b.r)[0] || { x: CX, y: 28, z: CZ };
    game.collectShard(sun.x, sun.y, sun.z);
    // The demo build goes on flat ground near the middle, in front of the camera.
    const bx = Math.floor(CX) + 1;
    const bz = Math.floor(CZ) + 4;
    const ground = world.groundTop(bx, bz);
    for (let i = 0; i < 3; i += 1) {
      game.setBlock(bx + i, ground + 1 + i, bz, PLANK);
      game.setBlock(bx + i, ground + 1 + i, bz + 1, PLANK);
    }
    game.setBlock(bx + 2, ground + 4, bz, WOOD);
    game.setBlock(bx + 2, ground + 5, bz, WOOD);
    game.setBlock(bx + 1, ground + 6, bz, BRICK);
    game.setBlock(bx + 2, ground + 6, bz, BRICK);
    game.setBlock(bx + 3, ground + 6, bz, BRICK);
    game.setBlock(bx + 2, ground + 6, bz, STONE);
    // Step back and up so the build, the trees behind it and the Gloom Isle
    // above all sit in frame, with no trunk in the way.
    const pg = world.groundTop(Math.floor(CX) - 5, Math.floor(CZ) + 11);
    game.player.pos = { x: CX - 5, y: pg + 3, z: CZ + 11 };
    game.player.vel = { x: 0, y: 0, z: 0 };
    game.elapsed = 83;
    game.flipTimer = 9;
    // Face the build and the trees behind it.
    lookAt(game, Math.atan2(-(bx - (CX - 5)), -(bz - (CZ + 11))), -0.22);
    return;
  }

  if (name === 'twist') {
    // Flip gravity and stand on the Gloom Isle's underside near its rim, among
    // glowshrooms, one shard already in hand — the Sun Isle far below, the dusk
    // sky around, and the isle's edge in frame so the flip reads at a glance.
    game.player.flipped = true;
    game.flipTarget = 1;
    game.renderer.flipAmount = 1;
    document.body.classList.add('flipped');
    const gloom = world.shardPositions
      .filter(([, y]) => y < 30)
      .map(([x, y, z]) => ({ x, y, z, r: Math.hypot(x - CX, z - CZ) }))
      .sort((a, b) => b.r - a.r)[0] || { x: CX, y: 39, z: CZ, r: 1 };
    const dx = (gloom.x - CX) / (gloom.r || 1);
    const dz = (gloom.z - CZ) / (gloom.r || 1);
    const px = Math.floor(gloom.x - dx * 1);
    const pz = Math.floor(gloom.z - dz * 1);
    const face = world.gloomFace(px, pz);
    game.player.pos = { x: px + 0.5, y: face - 1.8, z: pz + 0.5 };
    game.player.vel = { x: 0, y: 0, z: 0 };
    game.player.onGround = true;
    // A glowshroom grove hangs from the face just ahead of the player, so the
    // under-isle reads as a place, not an empty ceiling.
    const fwdX = dx;
    const fwdZ = dz;
    for (const [along, side] of [[4, -1], [5, 1], [6, 0]]) {
      const mx = Math.floor(px + fwdX * along - fwdZ * side);
      const mz = Math.floor(pz + fwdZ * along + fwdX * side);
      const mf = world.gloomFace(mx, mz);
      if (mf > 0 && world.get(mx, mf - 1, mz) === 0) {
        game.setBlock(mx, mf - 1, mz, GLOWSTEM);
        game.setBlock(mx, mf - 2, mz, GLOWCAP);
      }
    }
    game.collectShard(gloom.x, gloom.y, gloom.z);
    game.elapsed = 147;
    game.flipTimer = 14;
    // Face outward over the rim, looking steeply down: the Gloom Isle's face at
    // the bottom of the frame, the Sun Isle far below at the top.
    lookAt(game, Math.atan2(-dx, -dz), -0.95);
    game.highlight = null;
    return;
  }

  if (name === 'win') {
    // A finished run: a build on the Sun Isle, every shard collected, win screen up.
    game.player.pos = { x: CX + 6, y: 34, z: CZ + 12 };
    game.player.vel = { x: 0, y: 0, z: 0 };
    lookAt(game, Math.PI * 0.8, -0.1);
    buildDemo(game);
    game.elapsed = 312;
    for (const [x, y, z] of [...world.shardPositions]) game.collectShard(x, y, z);
    return;
  }

  // Unknown shot name: title.
  game.mode = MODE_TITLE;
  game.showOverlay('title');
}
