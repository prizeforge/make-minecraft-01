// Seeded randomness for Skyfall Isles. Every world comes from one integer seed, so the
// same seed always grows the same islands. No Math.random anywhere in world gen.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 2D value noise: a grid of seeded random heights, bilinearly blended with a
// smoothstep curve, stacked in octaves for rolling terrain.
export function makeNoise2D(seed) {
  const rand = mulberry32(seed);
  const perm = new Uint8Array(512);
  const base = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) base[i] = i;
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = base[i];
    base[i] = base[j];
    base[j] = tmp;
  }
  for (let i = 0; i < 512; i += 1) perm[i] = base[i & 255];
  const values = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) values[i] = rand();

  function lattice(ix, iz) {
    return values[perm[(perm[ix & 255] + iz) & 255]];
  }
  function smooth(t) {
    return t * t * (3 - 2 * t);
  }
  function noise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const a = lattice(ix, iz);
    const b = lattice(ix + 1, iz);
    const c = lattice(ix, iz + 1);
    const d = lattice(ix + 1, iz + 1);
    const ux = smooth(fx);
    const uz = smooth(fz);
    return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1;
  }
  // Fractal sum over three octaves, result roughly in [-1, 1].
  return function fbm(x, z) {
    return noise(x, z) * 0.55 + noise(x * 2.1 + 13.7, z * 2.1 + 7.3) * 0.3 + noise(x * 4.3 + 3.1, z * 4.3 + 9.9) * 0.15;
  };
}
