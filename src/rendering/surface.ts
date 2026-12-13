import type { GameState, Tile } from '../catalog';
import { neighbors, tileAt } from '../hex';

export const SEA_LEVEL = -0.12;
export const ROOT3 = Math.sqrt(3);
export const coordinates = (tile: Pick<Tile, 'q' | 'r'>) => ({
  x: ROOT3 * (tile.q + tile.r / 2),
  z: 1.5 * tile.r,
});

export function nearestTile(s: Pick<GameState, 'tiles'>, x: number, z: number) {
  const fq = x / ROOT3 - z / 3,
    fr = (z * 2) / 3;
  let q = Math.round(fq),
    r = Math.round(fr);
  const k = Math.round(-fq - fr),
    dq = Math.abs(q - fq),
    dr = Math.abs(r - fr),
    dk = Math.abs(k + fq + fr);
  if (dq > dr && dq > dk) q = -r - k;
  else if (dr > dk) r = -q - k;
  return tileAt(s, q, r);
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function hash(x: number, z: number, seed: number) {
  let v = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ seed;
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}

/** Smooth deterministic noise in world space, shared by relief and shoreline contours. */
export function noise(x: number, z: number, seed: number) {
  const ix = Math.floor(x),
    iz = Math.floor(z),
    u = smooth(x - ix),
    v = smooth(z - iz);
  return mix(
    mix(hash(ix, iz, seed), hash(ix + 1, iz, seed), u),
    mix(hash(ix, iz + 1, seed), hash(ix + 1, iz + 1, seed), u),
    v,
  );
}

function elevation(tile: Tile) {
  if (!tile.revealed) return 0.12;
  if (tile.terrain === 'ocean') return -0.72;
  if (tile.district === 'urban') return 0.16;
  return tile.terrain === 'hills' ? 0.39 : 0.17;
}

/** One height function drives geometry, props, picking and interaction overlays. */
export function surfaceHeight(s: Pick<GameState, 'tiles' | 'seed'>, x: number, z: number) {
  const tile = nearestTile(s, x, z);
  if (!tile) return -0.72;
  const nearby = [tile, ...neighbors(s, tile)];
  // A small domain warp breaks the repeated hex-shaped coastline without moving tile centers.
  const warpX = (noise(x * 1.3, z * 1.3, s.seed) - 0.5) * 0.2;
  const warpZ = (noise(x * 1.3 + 47, z * 1.3 - 19, s.seed) - 0.5) * 0.2;
  let height = 0,
    total = 0,
    mountain = 0,
    platform = 0;
  for (const t of nearby) {
    const p = coordinates(t),
      dx = x - p.x,
      dz = z - p.z;
    const distance = Math.hypot(dx + warpX, dz + warpZ);
    const weight = Math.max(0, 1.8 - distance) ** 3;
    height += elevation(t) * weight;
    total += weight;
    if (t.revealed && t.district === 'urban')
      platform = Math.max(
        platform,
        1 - smooth(Math.max(0, Math.min(1, (Math.hypot(dx, dz) - 1.03) / 0.27))),
      );
    if (t.revealed && t.terrain === 'mountain') {
      const angle = hash(t.q, t.r, s.seed) * Math.PI;
      const u = dx * Math.cos(angle) + dz * Math.sin(angle);
      const v = -dx * Math.sin(angle) + dz * Math.cos(angle);
      const footprint = Math.max(0, 1 - Math.hypot(u / 1.18, v / 0.95));
      const ridge = 1 - Math.abs(noise(x * 2.8, z * 2.8, s.seed + 31) * 2 - 1);
      const crag = noise(x * 6.5, z * 6.5, s.seed + 719);
      const peak = Math.pow(footprint, 0.62) * (0.95 + ridge * 0.9 + crag * 0.35);
      mountain = Math.max(mountain, peak);
    }
  }
  const detail = (noise(x * 3.7, z * 3.7, s.seed + 77) - 0.5) * 0.035;
  return mix(height / Math.max(0.001, total) + mountain + detail, 0.17, platform);
}

export function visibleHeight(s: Pick<GameState, 'tiles' | 'seed'>, x: number, z: number) {
  return Math.max(SEA_LEVEL, surfaceHeight(s, x, z));
}

/** Identical edge samples on adjoining hexes prevent cracks in the continuous height field. */
export function hexTriangles(tile: Pick<Tile, 'q' | 'r'>, subdivisions = 6, radius = 1) {
  const p = coordinates(tile),
    points: number[] = [];
  for (let edge = 0; edge < 6; edge++) {
    const ax = Math.sin((edge * Math.PI) / 3) * radius,
      az = Math.cos((edge * Math.PI) / 3) * radius;
    const bx = Math.sin(((edge + 1) * Math.PI) / 3) * radius,
      bz = Math.cos(((edge + 1) * Math.PI) / 3) * radius;
    const append = (u: number, v: number) =>
      points.push(p.x + (ax * u + bx * v) / subdivisions, p.z + (az * u + bz * v) / subdivisions);
    for (let u = 0; u < subdivisions; u++)
      for (let v = 0; v < subdivisions - u; v++) {
        append(u, v);
        append(u + 1, v);
        append(u, v + 1);
        if (u + v < subdivisions - 1) {
          append(u + 1, v);
          append(u + 1, v + 1);
          append(u, v + 1);
        }
      }
  }
  return points;
}
