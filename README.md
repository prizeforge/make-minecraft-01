# Skyfall Isles

A voxel sandbox where gravity flips. Built for the make.fun
**Make Minecraft (with a twist!)** bounty (`make-minecraft-01`).

Two islands share one sky: the grassy **Sun Isle** below and the upside-down
**Gloom Isle** hanging above it. Gravity flips every 25 seconds (or sooner with
**G**), and when it does you fall *up* onto the Gloom Isle's underside, walking
on its ceiling under a violet dusk sky.

## The goal

Mine **8 sunshards** — 4 standing on the Sun Isle, 4 hanging under the Gloom
Isle, so half the goal can only be reached while gravity is flipped. Fall into
the void 3 times and the run ends. Gather every shard to win.

## Play

Serve the game and open it in a desktop browser:

```sh
node serve.ts
# http://localhost:8080
```

- **WASD** move · **Space** jump · **Shift** sprint · **Mouse** look (click to lock)
- **Left-click** mine · **Right-click** place · **1–8** pick a block
- **G** flip gravity now · **R** restart

## How it is built

Plain static files under `game/` — no library, no network request, no image or
audio files:

- `game/src/world.js` — seeded generation of both islands, trees, glowshrooms, drift rocks and shard placement
- `game/src/mesh.js` + `game/src/atlas.js` — chunk meshing with face culling and a procedural pixel texture atlas
- `game/src/render.js` — a small hand-written WebGL renderer (sky, sun/moon, drifting clouds, fog, block outline)
- `game/src/player.js` — AABB voxel physics with flippable gravity, plus a voxel raycaster
- `game/src/game.js` — rules, HUD, hearts, flip timer, win/lose
- `game/src/audio.js` — synthesized WebAudio sound effects and wind
- `game/src/shots.js` — deterministic screenshot scenes behind `?shot=start|play|twist|win&seed=N`

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored make.fun library.

## License

MIT — see `LICENSE`.
