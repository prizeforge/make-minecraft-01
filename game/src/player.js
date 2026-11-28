// Player movement and voxel physics for Skyfall Isles. The player is an axis-aligned
// box, 0.6 wide and 1.8 tall, moved one axis at a time so it slides along walls
// instead of snagging on corners. Gravity has a sign: +1 pulls down toward the Sun
// Isle, -1 pulls up toward the Gloom Isle's underside, and the ground check, the
// jump and the camera all follow that sign.
import { AIR, isSolid } from './blocks.js';

const WIDTH = 0.3; // half-width
const HEIGHT = 1.8;
const EYE = 1.62;
const WALK_SPEED = 4.4;
const SPRINT_SPEED = 6.8;
const JUMP_SPEED = 8.6;
const GRAVITY = 26;
const TERMINAL = 22;

export class Player {
  constructor(world, spawn) {
    this.world = world;
    this.pos = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = Math.PI * 0.25;
    this.pitch = -0.05;
    this.flipped = false;
    this.onGround = false;
    this.spawn = { ...spawn };
  }

  get gravitySign() {
    return this.flipped ? -1 : 1;
  }

  eye() {
    return [this.pos.x, this.pos.y + EYE, this.pos.z];
  }

  // Where the camera looks, from yaw and pitch. Pitch is measured from the
  // horizon the player's feet stand on, so it stays natural when flipped.
  forward() {
    const cp = Math.cos(this.pitch);
    return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
  }

  right() {
    return [Math.cos(this.yaw), 0, -Math.sin(this.yaw)];
  }

  setSpawn(x, y, z) {
    this.spawn = { x, y, z };
  }

  respawn() {
    this.pos = { ...this.spawn };
    this.vel = { x: 0, y: 0, z: 0 };
    this.flipped = false;
    this.yaw = Math.PI * 0.25;
    this.pitch = -0.05;
  }

  collidesAt(px, py, pz) {
    const minX = Math.floor(px - WIDTH);
    const maxX = Math.floor(px + WIDTH);
    const minY = Math.floor(py);
    const maxY = Math.floor(py + HEIGHT);
    const minZ = Math.floor(pz - WIDTH);
    const maxZ = Math.floor(pz + WIDTH);
    for (let y = minY; y <= maxY; y += 1) {
      for (let z = minZ; z <= maxZ; z += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          if (isSolid(this.world.get(x, y, z))) return true;
        }
      }
    }
    return false;
  }

  step(dt, input) {
    const sprint = input.sprint ? SPRINT_SPEED : WALK_SPEED;
    const right = this.right();
    let mx = 0;
    let mz = 0;
    if (input.forward) { mx += -Math.sin(this.yaw); mz += -Math.cos(this.yaw); }
    if (input.back) { mx += Math.sin(this.yaw); mz += Math.cos(this.yaw); }
    if (input.left) { mx -= right[0]; mz -= right[2]; }
    if (input.right) { mx += right[0]; mz += right[2]; }
    const len = Math.hypot(mx, mz);
    if (len > 0) {
      mx = (mx / len) * sprint;
      mz = (mz / len) * sprint;
    }
    // Horizontal velocity eases toward the target instead of snapping.
    const ease = Math.min(1, dt * 12);
    this.vel.x += (mx - this.vel.x) * ease;
    this.vel.z += (mz - this.vel.z) * ease;

    // Gravity pulls toward the ground the player stands on.
    this.vel.y -= this.gravitySign * GRAVITY * dt;
    if (this.vel.y > TERMINAL) this.vel.y = TERMINAL;
    if (this.vel.y < -TERMINAL) this.vel.y = -TERMINAL;
    if (input.jump && this.onGround) {
      // Jump pushes away from the ground: up when gravity is normal, down when flipped.
      this.vel.y = this.gravitySign * JUMP_SPEED;
      this.onGround = false;
    }

    this.moveAxis(dt, 'x');
    this.moveAxis(dt, 'z');
    this.moveAxis(dt, 'y');
  }

  moveAxis(dt, axis) {
    const next = { ...this.pos };
    next[axis] += this.vel[axis] * dt;
    if (!this.collidesAt(next.x, next.y, next.z)) {
      this.pos = next;
      if (axis === 'y') this.onGround = false;
      return;
    }
    // Walk into the wall one small step at a time until contact, then stop.
    const stepSize = 0.02 * Math.sign(this.vel[axis]);
    let moved = 0;
    while (Math.abs(moved) < Math.abs(this.vel[axis] * dt)) {
      const trial = { ...this.pos };
      trial[axis] += stepSize;
      if (this.collidesAt(trial.x, trial.y, trial.z)) break;
      this.pos = trial;
      moved += stepSize;
    }
    if (axis === 'y') {
      // Landing: the ground is below when gravity is normal, above when flipped.
      const fallingDown = this.vel.y < 0;
      const fallingUp = this.vel.y > 0;
      if ((!this.flipped && fallingDown) || (this.flipped && fallingUp)) this.onGround = true;
      this.vel.y = 0;
    } else {
      this.vel[axis] = 0;
    }
  }

  // True while the player is outside the world: below the Sun Isle or above the
  // Gloom Isle, where there is nothing left to land on.
  isInVoid() {
    return this.pos.y < -10 || this.pos.y > 66;
  }
}

// Voxel raycast (Amanatides & Woo DDA) from an eye point along a direction, up to
// `maxDist` blocks. Returns {x, y, z, nx, ny, nz} of the first solid block and the
// face normal, or null.
export function raycastVoxel(world, origin, dir, maxDist) {
  let x = Math.floor(origin[0]);
  let y = Math.floor(origin[1]);
  let z = Math.floor(origin[2]);
  const stepX = dir[0] > 0 ? 1 : -1;
  const stepY = dir[1] > 0 ? 1 : -1;
  const stepZ = dir[2] > 0 ? 1 : -1;
  const tDeltaX = dir[0] === 0 ? Infinity : Math.abs(1 / dir[0]);
  const tDeltaY = dir[1] === 0 ? Infinity : Math.abs(1 / dir[1]);
  const tDeltaZ = dir[2] === 0 ? Infinity : Math.abs(1 / dir[2]);
  let tMaxX = dir[0] === 0 ? Infinity : (dir[0] > 0 ? x + 1 - origin[0] : origin[0] - x) * tDeltaX;
  let tMaxY = dir[1] === 0 ? Infinity : (dir[1] > 0 ? y + 1 - origin[1] : origin[1] - y) * tDeltaY;
  let tMaxZ = dir[2] === 0 ? Infinity : (dir[2] > 0 ? z + 1 - origin[2] : origin[2] - z) * tDeltaZ;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;
  for (let i = 0; i < 128; i += 1) {
    if (isSolid(world.get(x, y, z))) return { x, y, z, nx, ny, nz };
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += tDeltaX;
      nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += tDeltaY;
      nx = 0; ny = -stepY; nz = 0;
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      nx = 0; ny = 0; nz = -stepZ;
    }
    if (t > maxDist) return null;
  }
  return null;
}

export { AIR };
