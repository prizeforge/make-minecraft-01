// Boot for Skyfall Isles: build the game from the URL's seed, run the frame loop, and
// stage a screenshot scene when ?shot= names one. The loop uses a clamped delta so a
// slow frame never teleports the player, and physics steps stay stable.
import { Game, MODE_PLAY } from './game.js';
import { stageShot } from './shots.js';

window.__gameErrors = [];
window.addEventListener('error', (e) => window.__gameErrors.push(String(e.message || e.error)));
window.addEventListener('unhandledrejection', (e) => window.__gameErrors.push(String(e.reason)));

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7) >>> 0;
const shot = params.get('shot') || '';

const canvas = document.getElementById('game-canvas');
const game = new Game(canvas, seed);
window.__game = game;

let last = performance.now();
let frames = 0;
let shotStaged = false;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!shotStaged && shot) {
    stageShot(shot, game);
    shotStaged = true;
  }
  game.update(dt);
  game.render(now / 1000);
  frames += 1;
  if (shotStaged && frames >= 4) {
    window.__shotReady = true;
  } else if (!shot) {
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Keep the title screen's world slowly turning so the cover never looks dead.
setInterval(() => {
  if (game.mode !== MODE_PLAY && !shot) game.player.yaw += 0.0004;
}, 16);
