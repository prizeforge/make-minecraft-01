// Game rules and HUD for Skyfall Isles. The loop: explore two islands, mine and
// place blocks, and gather all eight sunshards before the sky turns. Gravity flips
// every 25 seconds (or sooner with G), so half the shards hang above you on the
// Gloom Isle's underside and can only be reached while you fall up. Fall into the
// void three times and the run ends; gather every shard and the isles are yours.
import {
  AIR, SHARD, BLOCK_NAMES, HOTBAR_BLOCKS, isShardBlock, dropsInventory,
} from './blocks.js';
import { World, SHARD_TOTAL } from './world.js';
import { Renderer } from './render.js';
import { Player, raycastVoxel } from './player.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

const FLIP_INTERVAL = 25;
const FLIP_COOLDOWN = 2.5;
const MAX_HEARTS = 3;
const REACH = 6;
const START_COUNTS = { 1: 24, 2: 24, 3: 24, 4: 12, 7: 12, 6: 12, 8: 12, 5: 12 };

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WIN = 'win';
export const MODE_OVER = 'over';

function $(id) {
  return document.getElementById(id);
}

export class Game {
  constructor(canvas, seed) {
    this.canvas = canvas;
    this.seed = seed;
    this.world = new World(seed);
    this.renderer = new Renderer(canvas, this.world, seed);
    this.player = new Player(this.world, this.world.spawn);
    this.input = new Input(canvas);
    this.sounds = new SoundBank();
    this.mode = MODE_TITLE;
    this.hearts = MAX_HEARTS;
    this.shards = 0;
    this.elapsed = 0;
    this.flipTimer = FLIP_INTERVAL;
    this.flipCooldown = 0;
    this.flipTarget = 0;
    this.slot = 0;
    this.inventory = { ...START_COUNTS };
    this.highlight = null;
    this.toastTimer = null;
    this.collected = new Set();

    this.input.onAction = (action, value) => this.handleAction(action, value);
    this.input.onLockChange = (locked) => {
      if (!locked && this.mode === MODE_PLAY) this.pause();
    };
    this.buildHotbar();
    this.bindButtons();
    this.refreshHud();
    this.showOverlay('title');
  }

  handleAction(action, value) {
    if (action === 'flip' && this.mode === MODE_PLAY) this.flipGravity(false);
    if (action === 'restart') this.restart();
    if (action === 'slot') {
      this.slot = value;
      this.refreshHotbar();
      this.sounds.click();
    }
  }

  bindButtons() {
    $('btn-play')?.addEventListener('click', () => this.startPlay());
    $('btn-resume')?.addEventListener('click', () => this.resume());
    $('btn-restart')?.addEventListener('click', () => this.restart());
    $('btn-again')?.addEventListener('click', () => this.restart());
    $('btn-again-over')?.addEventListener('click', () => this.restart());
    $('btn-title')?.addEventListener('click', () => this.toTitle());
    $('btn-title-over')?.addEventListener('click', () => this.toTitle());
  }

  showOverlay(name) {
    for (const id of ['title', 'pause', 'win', 'over']) {
      const el = $(`overlay-${id}`);
      if (el) el.classList.toggle('hidden', id !== name);
    }
    $('hud')?.classList.toggle('hidden', name === 'title');
  }

  startPlay() {
    this.sounds.ensure();
    this.sounds.click();
    this.mode = MODE_PLAY;
    this.showOverlay(null);
    this.input.requestLock();
    this.toast('Mine the glowing sunshards. Gravity flips soon — watch the sky.');
  }

  pause() {
    if (this.mode !== MODE_PLAY) return;
    this.mode = MODE_PAUSED;
    this.showOverlay('pause');
  }

  resume() {
    this.sounds.ensure();
    this.mode = MODE_PLAY;
    this.showOverlay(null);
    this.input.requestLock();
  }

  toTitle() {
    this.mode = MODE_TITLE;
    this.input.exitLock();
    this.showOverlay('title');
    this.refreshHud();
  }

  restart() {
    this.sounds.ensure();
    this.world = new World(this.seed);
    this.renderer.world = this.world;
    this.renderer.builder.world = this.world;
    this.renderer.rebuildAll();
    this.player = new Player(this.world, this.world.spawn);
    this.hearts = MAX_HEARTS;
    this.shards = 0;
    this.elapsed = 0;
    this.flipTimer = FLIP_INTERVAL;
    this.flipCooldown = 0;
    this.flipTarget = 0;
    this.renderer.flipAmount = 0;
    this.slot = 0;
    this.inventory = { ...START_COUNTS };
    this.collected = new Set();
    this.mode = MODE_PLAY;
    this.showOverlay(null);
    this.input.requestLock();
    this.refreshHud();
    this.toast('Fresh isles, fresh sky. Eight shards are waiting.');
  }

  flipGravity(manual) {
    if (this.flipCooldown > 0) return;
    this.player.flipped = !this.player.flipped;
    this.flipTarget = this.player.flipped ? 1 : 0;
    this.flipTimer = FLIP_INTERVAL;
    this.flipCooldown = FLIP_COOLDOWN;
    this.sounds.flip();
    const falling = this.player.flipped ? 'UP' : 'DOWN';
    this.toast(this.player.flipped
      ? 'GRAVITY FLIPPED — you fall UP now! The Gloom Isle is under your feet.'
      : 'Gravity is normal again — you fall DOWN.', 3200);
    document.body.classList.toggle('flipped', this.player.flipped);
    void manual;
    void falling;
  }

  toast(text, ms = 2600) {
    const el = $('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  buildHotbar() {
    const bar = $('hotbar');
    if (!bar) return;
    bar.innerHTML = '';
    HOTBAR_BLOCKS.forEach((id, i) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.slot = String(i);
      slot.innerHTML = `<span class="slot-key">${i + 1}</span><span class="slot-swatch" data-block="${id}"></span><span class="slot-name">${BLOCK_NAMES[id]}</span><span class="slot-count"></span>`;
      slot.addEventListener('click', () => {
        this.slot = i;
        this.refreshHotbar();
      });
      bar.appendChild(slot);
    });
    this.refreshHotbar();
  }

  refreshHotbar() {
    document.querySelectorAll('#hotbar .slot').forEach((el, i) => {
      el.classList.toggle('active', i === this.slot);
      const count = el.querySelector('.slot-count');
      if (count) count.textContent = String(this.inventory[HOTBAR_BLOCKS[i]] ?? 0);
    });
  }

  refreshHud() {
    const hearts = $('hud-hearts');
    if (hearts) hearts.textContent = '♥'.repeat(this.hearts) + '♡'.repeat(MAX_HEARTS - this.hearts);
    const shards = $('hud-shards');
    if (shards) shards.textContent = `◆ ${this.shards}/${SHARD_TOTAL} sunshards`;
    const time = $('hud-time');
    if (time) {
      const m = Math.floor(this.elapsed / 60);
      const s = Math.floor(this.elapsed % 60);
      time.textContent = `${m}:${String(s).padStart(2, '0')}`;
    }
    const flipLabel = $('flip-label');
    if (flipLabel) {
      flipLabel.textContent = this.player.flipped
        ? `GRAVITY UP — flips back in ${Math.ceil(this.flipTimer)}s (G to flip now)`
        : `Gravity flips in ${Math.ceil(this.flipTimer)}s — press G to flip now`;
    }
    const flipBar = $('flip-bar');
    if (flipBar) {
      flipBar.style.width = `${(this.flipTimer / FLIP_INTERVAL) * 100}%`;
      flipBar.classList.toggle('soon', this.flipTimer <= 5);
    }
    this.refreshHotbar();
  }

  setBlock(x, y, z, id) {
    if (!this.world.set(x, y, z, id)) return;
    this.renderer.rebuildChunkAt(x, z);
    if (x % 16 === 0) this.renderer.rebuildChunkAt(x - 1, z);
    if (x % 16 === 15) this.renderer.rebuildChunkAt(x + 1, z);
    if (z % 16 === 0) this.renderer.rebuildChunkAt(x, z - 1);
    if (z % 16 === 15) this.renderer.rebuildChunkAt(x, z + 1);
  }

  playerIntersectsBlock(x, y, z) {
    const p = this.player.pos;
    return x + 1 > p.x - 0.3 && x < p.x + 0.3 && y + 1 > p.y && y < p.y + 1.8 && z + 1 > p.z - 0.3 && z < p.z + 0.3;
  }

  breakTarget() {
    const hit = raycastVoxel(this.world, this.player.eye(), this.player.forward(), REACH);
    if (!hit) return;
    const id = this.world.get(hit.x, hit.y, hit.z);
    if (id === AIR) return;
    if (isShardBlock(id)) {
      this.collectShard(hit.x, hit.y, hit.z);
      return;
    }
    if (dropsInventory(id)) this.inventory[id] = (this.inventory[id] ?? 0) + 1;
    this.setBlock(hit.x, hit.y, hit.z, AIR);
    this.sounds.breakBlock();
    this.refreshHotbar();
  }

  collectShard(x, y, z) {
    const key = `${x},${y},${z}`;
    if (this.collected.has(key)) return;
    this.collected.add(key);
    this.setBlock(x, y, z, AIR);
    this.shards += 1;
    this.sounds.pickup();
    this.refreshHud();
    if (this.shards >= SHARD_TOTAL) {
      this.winGame();
    } else if (y < 30) {
      this.toast(`Sunshard ${this.shards} of ${SHARD_TOTAL} — one from the Gloom Isle! The rest wait on the Sun Isle below.`);
    } else {
      this.toast(`Sunshard ${this.shards} of ${SHARD_TOTAL}! ${SHARD_TOTAL - this.shards} left — ${this.shards < 4 ? 'more on this isle' : 'the rest hang above, in flipped gravity'}.`);
    }
  }

  placeTarget() {
    const hit = raycastVoxel(this.world, this.player.eye(), this.player.forward(), REACH);
    if (!hit) return;
    const id = HOTBAR_BLOCKS[this.slot];
    if ((this.inventory[id] ?? 0) <= 0) {
      this.sounds.denied();
      this.toast(`No ${BLOCK_NAMES[id]} left — mine some first!`);
      return;
    }
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (this.world.get(x, y, z) !== AIR) return;
    if (this.playerIntersectsBlock(x, y, z)) return;
    this.setBlock(x, y, z, id);
    this.inventory[id] -= 1;
    this.sounds.placeBlock();
    this.refreshHotbar();
  }

  loseHeart() {
    this.hearts -= 1;
    this.sounds.hurt();
    this.refreshHud();
    if (this.hearts <= 0) {
      this.mode = MODE_OVER;
      this.input.exitLock();
      $('over-stats').textContent = `You gathered ${this.shards} of ${SHARD_TOTAL} sunshards in ${this.formatTime()}.`;
      this.showOverlay('over');
      this.sounds.lose();
      return;
    }
    this.player.respawn();
    this.flipTarget = 0;
    this.renderer.flipAmount = 0;
    document.body.classList.remove('flipped');
    this.flipTimer = FLIP_INTERVAL;
    this.toast(`You fell into the sky! ${this.hearts} ${this.hearts === 1 ? 'heart' : 'hearts'} left — back at camp.`, 3200);
  }

  winGame() {
    this.mode = MODE_WIN;
    this.input.exitLock();
    $('win-stats').textContent = `All ${SHARD_TOTAL} sunshards in ${this.formatTime()} — the isles are yours, skyfarer.`;
    this.showOverlay('win');
    this.sounds.win();
  }

  formatTime() {
    const m = Math.floor(this.elapsed / 60);
    const s = Math.floor(this.elapsed % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  update(dt) {
    // The dusk sky eases in while gravity is flipped.
    const target = this.flipTarget;
    const cur = this.renderer.flipAmount;
    this.renderer.flipAmount = cur + (target - cur) * Math.min(1, dt * 2.5);
    if (this.mode !== MODE_PLAY) return;
    this.elapsed += dt;
    this.flipTimer -= dt;
    if (this.flipCooldown > 0) this.flipCooldown -= dt;
    if (this.flipTimer <= 0) this.flipGravity(false);

    const input = this.input.poll();
    this.player.yaw -= input.lookDX * 0.0024;
    this.player.pitch -= input.lookDY * 0.0024;
    const limit = 1.52;
    if (this.player.pitch > limit) this.player.pitch = limit;
    if (this.player.pitch < -limit) this.player.pitch = -limit;
    this.player.step(dt, input);
    if (input.breakBlock) this.breakTarget();
    if (input.placeBlock) this.placeTarget();

    this.highlight = raycastVoxel(this.world, this.player.eye(), this.player.forward(), REACH);
    if (this.highlight) {
      // A block pressed against the camera would fill the screen with its own
      // outline, so only outline blocks at a sensible working distance.
      const eye = this.player.eye();
      const dx = this.highlight.x + 0.5 - eye[0];
      const dy = this.highlight.y + 0.5 - eye[1];
      const dz = this.highlight.z + 0.5 - eye[2];
      if (dx * dx + dy * dy + dz * dz < 1.44) this.highlight = null;
    }
    if (this.player.isInVoid()) this.loseHeart();
    this.refreshHud();
  }

  render(time) {
    const hl = this.highlight && this.mode === MODE_PLAY
      ? [this.highlight.x, this.highlight.y, this.highlight.z] : null;
    this.renderer.render(this.player, time, hl);
  }
}
