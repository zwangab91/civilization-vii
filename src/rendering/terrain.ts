import * as THREE from 'three';
import type { GameState, Tile } from '../catalog';
import { neighbors, tileAt } from '../hex';
import { ArtLibrary, ArtBatch } from './art';

export const root3 = Math.sqrt(3);
export const center = (t: Pick<Tile, 'q' | 'r'>) =>
  new THREE.Vector3(root3 * (t.q + t.r / 2), 0, 1.5 * t.r);
export function random(seed: number) {
  let v = seed >>> 0;
  return () => (v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function nearest(s: GameState, x: number, z: number) {
  const fq = x / root3 - z / 3,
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
function elevation(t: Tile) {
  return !t.revealed ? 0.12 : t.terrain === 'ocean' ? -0.38 : t.terrain === 'hills' ? 0.36 : 0.16;
}
export function surfaceHeight(s: GameState, x: number, z: number) {
  const tile = nearest(s, x, z);
  if (!tile) return -0.38;
  let height = 0,
    weights = 0;
  for (const t of [tile, ...neighbors(s, tile)]) {
    const p = center(t),
      d = Math.hypot(p.x - x, p.z - z),
      w = Math.max(0, 1.8 - d) ** 3;
    height += elevation(t) * w;
    weights += w;
  }
  return (
    height / Math.max(0.001, weights) +
    Math.sin(x * 3.1 + z * 0.7) * Math.cos(z * 2.5 - x * 0.6) * 0.025
  );
}
function weights(t: Tile) {
  if (!t.revealed) return [0, 0, 0, 0];
  return t.district === 'urban'
    ? [0, 0, 1, 0]
    : t.terrain === 'desert' || t.terrain === 'ocean'
      ? [0, 0, 0, 1]
      : t.terrain === 'plains' || t.improvement === 'farm'
        ? [0, 1, 0, 0]
        : t.terrain === 'mountain'
          ? [0, 0, 1, 0]
          : [1, 0, 0, 0];
}
export function buildGround(
  s: GameState,
  library: ArtLibrary,
  group: THREE.Group,
  gridVisible: boolean,
) {
  const positions: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    blends: number[] = [],
    grid: number[] = [];
  const surfaceSamples = new Map<string, { y: number; normal: THREE.Vector3 }>();
  const blendSamples = new Map<string, number[]>();
  const append = (x: number, z: number, tile: Tile) => {
    const key = `${x.toFixed(5)}:${z.toFixed(5)}`;
    let sample = surfaceSamples.get(key);
    if (!sample) {
      const e = 0.025;
      sample = {
        y: surfaceHeight(s, x, z),
        normal: new THREE.Vector3(
          surfaceHeight(s, x - e, z) - surfaceHeight(s, x + e, z),
          2 * e,
          surfaceHeight(s, x, z - e) - surfaceHeight(s, x, z + e),
        ).normalize(),
      };
      surfaceSamples.set(key, sample);
    }
    const { y, normal } = sample;
    positions.push(x, y, z);
    uv.push(x * 0.8, z * 0.8);
    normals.push(normal.x, normal.y, normal.z);
    const blendKey = `${tile.id}:${key}`,
      cachedBlend = blendSamples.get(blendKey);
    if (cachedBlend) {
      blends.push(...cachedBlend);
      return;
    }
    const result = [0, 0, 0, 0];
    let total = 0;
    // The unexplored region never reveals the underlying biome.
    if (tile.revealed)
      for (const t of [tile, ...neighbors(s, tile)].filter((t) => t.revealed)) {
        const p = center(t),
          w = Math.max(0, 1.8 - Math.hypot(p.x - x, p.z - z)) ** 2;
        weights(t).forEach((n, i) => (result[i] += n * w));
        total += w;
      }
    const blend = result.map((n) => n / Math.max(total, 0.001));
    blendSamples.set(blendKey, blend);
    blends.push(...blend);
  };
  for (const tile of s.tiles) {
    const p = center(tile),
      subdivisions = 4;
    for (let edge = 0; edge < 6; edge++) {
      const a = new THREE.Vector2(Math.sin((edge * Math.PI) / 3), Math.cos((edge * Math.PI) / 3));
      const b = new THREE.Vector2(
        Math.sin(((edge + 1) * Math.PI) / 3),
        Math.cos(((edge + 1) * Math.PI) / 3),
      );
      const point = (u: number, v: number) => [
        p.x + (a.x * u + b.x * v) / subdivisions,
        p.z + (a.y * u + b.y * v) / subdivisions,
      ];
      for (let u = 0; u < subdivisions; u++)
        for (let v = 0; v < subdivisions - u; v++) {
          for (const [i, j] of [
            [u, v],
            [u + 1, v],
            [u, v + 1],
          ]) {
            const [x, z] = point(i, j);
            append(x, z, tile);
          }
          if (u + v < subdivisions - 1)
            for (const [i, j] of [
              [u + 1, v],
              [u + 1, v + 1],
              [u, v + 1],
            ]) {
              const [x, z] = point(i, j);
              append(x, z, tile);
            }
        }
      if (tile.revealed)
        for (let k = 0; k < 4; k++)
          for (const t of [k / 4, (k + 1) / 4]) {
            const x = p.x + THREE.MathUtils.lerp(a.x, b.x, t),
              z = p.z + THREE.MathUtils.lerp(a.y, b.y, t);
            grid.push(x, surfaceHeight(s, x, z) + 0.015, z);
          }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('terrainBlend', new THREE.Float32BufferAttribute(blends, 4));
  const paths = library.manifest?.terrain;
  const material = new THREE.MeshStandardMaterial({
    color: '#d4cead',
    roughness: 1,
    side: THREE.DoubleSide,
  });
  if (paths) {
    material.map = library.texture(paths.grass, true, true);
    material.normalMap = library.texture(paths['grass-normal'], false, true);
    material.normalScale.set(0.35, 0.35);
    material.color.set('#ffffff');
    material.onBeforeCompile = (shader) => {
      shader.uniforms.dryMap = { value: library.texture(paths['dry-grass'], true, true) };
      shader.uniforms.dirtMap = { value: library.texture(paths.dirt, true, true) };
      shader.uniforms.sandMap = { value: library.texture(paths.sand, true, true) };
      shader.vertexShader =
        'attribute vec4 terrainBlend; varying vec4 vTerrainBlend;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTerrainBlend = terrainBlend;',
      );
      shader.fragmentShader =
        'varying vec4 vTerrainBlend; uniform sampler2D dryMap; uniform sampler2D dirtMap; uniform sampler2D sandMap;\n' +
        shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec4 terrainColor = texture2D(map, vMapUv)*vTerrainBlend.x + texture2D(dryMap, vMapUv)*vTerrainBlend.y + texture2D(dirtMap, vMapUv)*vTerrainBlend.z + texture2D(sandMap, vMapUv)*vTerrainBlend.w;
        float known = dot(vTerrainBlend, vec4(1.0));
        terrainColor.rgb += vec3(0.22,0.26,0.27)*(1.0-known);
        diffuseColor.rgb *= terrainColor.rgb;
      `,
      );
    };
    material.customProgramCacheKey = () => 'blended-ground-v1';
  }
  const ground = new THREE.Mesh(geometry, material);
  ground.name = 'continuous-ground';
  ground.receiveShadow = true;
  group.add(ground);
  const lines = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(grid, 3)),
    new THREE.LineBasicMaterial({
      color: '#ddd8bd',
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    }),
  );
  lines.name = 'grid';
  lines.visible = gridVisible;
  group.add(lines);
}

export function buildLandscape(s: GameState, library: ArtLibrary, group: THREE.Group) {
  const batch = new ArtBatch(library);
  for (const tile of s.tiles) {
    if (!tile.revealed || tile.terrain === 'ocean') continue;
    const p = center(tile),
      rand = random(tile.id * 7841 + s.seed);
    const urban =
      tile.district === 'urban' ||
      s.cities.some((c) => c.tile === tile.id) ||
      tile.independentId !== undefined;
    if (urban) continue;
    if (tile.terrain === 'mountain') {
      for (let i = 0; i < 3; i++) {
        const x = p.x + (rand() - 0.5) * 0.9,
          z = p.z + (rand() - 0.5) * 0.8;
        batch.add(
          `rock-${1 + (i % 3)}`,
          x,
          surfaceHeight(s, x, z) - 0.08,
          z,
          1.0 + rand() * 0.55,
          rand() * 6.28,
          '#fff8e8',
          1.2 + rand() * 0.65,
        );
      }
    }
    if (tile.terrain === 'hills')
      for (let i = 0; i < 3; i++) {
        const x = p.x + (rand() - 0.5) * 1.2,
          z = p.z + (rand() - 0.5) * 1.2;
        batch.add(
          `rock-${1 + (i % 3)}`,
          x,
          surfaceHeight(s, x, z) - 0.04,
          z,
          0.35 + rand() * 0.5,
          rand() * 6.28,
          '#d8d8c6',
        );
      }
    const trees =
      tile.improvement === 'farm'
        ? 0
        : tile.terrain === 'forest'
          ? 12
          : tile.terrain === 'desert'
            ? 2
            : tile.terrain === 'mountain'
              ? 2
              : 3;
    for (let i = 0; i < trees; i++) {
      const angle = rand() * Math.PI * 2,
        // Leave the central formation area readable on traversable hexes.
        r = tile.terrain === 'mountain' ? 0.15 + rand() * 0.7 : 0.68 + rand() * 0.2,
        x = p.x + Math.cos(angle) * r,
        z = p.z + Math.sin(angle) * r;
      const id =
        tile.terrain === 'desert' ? 'palm' : rand() > 0.45 ? `pine-${i % 2}` : `oak-${i % 2}`;
      batch.add(
        id,
        x,
        surfaceHeight(s, x, z),
        z,
        (id.startsWith('pine') ? 0.38 : 0.53) * (0.75 + rand() * 0.6),
        rand() * 6.28,
        ['#ffffff', '#e9edda', '#f9f1dc'][i % 3],
      );
    }
    if (tile.improvement === 'farm' || tile.resource === 'wheat') {
      for (let row = 0; row < 6; row++)
        for (let col = 0; col < 5; col++) {
          const x = p.x - 0.44 + col * 0.19,
            z = p.z - 0.47 + row * 0.17;
          batch.add('wheat', x, surfaceHeight(s, x, z), z, 0.22, 0.15);
        }
    } else if (tile.terrain !== 'mountain' && tile.terrain !== 'desert') {
      for (let i = 0; i < 7; i++) {
        const x = p.x + (rand() - 0.5) * 1.3,
          z = p.z + (rand() - 0.5) * 1.3;
        batch.add('grass', x, surfaceHeight(s, x, z), z, 0.22 + rand() * 0.16, rand() * 6.28);
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = p.x + (rand() - 0.5) * 1.3,
        z = p.z + (rand() - 0.5) * 1.3;
      batch.add(
        `rock-${1 + (i % 3)}`,
        x,
        surfaceHeight(s, x, z) - 0.02,
        z,
        0.07 + rand() * 0.13,
        rand() * 6.28,
      );
    }
  }
  batch.finish(group);
}
