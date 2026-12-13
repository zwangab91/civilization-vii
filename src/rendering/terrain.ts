import * as THREE from 'three';
import type { GameState, Tile } from '../catalog';
import { neighbors } from '../hex';
import { ArtLibrary, ArtBatch } from './art';
import { surfaceHeight, hexTriangles, SEA_LEVEL } from './surface';
export { surfaceHeight } from './surface';

export const root3 = Math.sqrt(3);
export const center = (t: Pick<Tile, 'q' | 'r'>) =>
  new THREE.Vector3(root3 * (t.q + t.r / 2), 0, 1.5 * t.r);
export function random(seed: number) {
  let v = seed >>> 0;
  return () => (v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296;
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
    indices: number[] = [],
    uv: number[] = [],
    blends: number[] = [],
    grid: number[] = [];
  const vertices = new Map<string, number>();
  const append = (x: number, z: number, tile: Tile) => {
    // Share all known/unknown vertices separately so fog cannot interpolate across its edge.
    const key = `${x.toFixed(5)}:${z.toFixed(5)}:${+tile.revealed}`;
    const existing = vertices.get(key);
    if (existing !== undefined) {
      indices.push(existing);
      return;
    }
    const index = positions.length / 3;
    vertices.set(key, index);
    indices.push(index);
    positions.push(x, surfaceHeight(s, x, z), z);
    uv.push(x * 0.8, z * 0.8);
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
    blends.push(...blend);
  };
  for (const tile of s.tiles) {
    const p = center(tile),
      points = hexTriangles(tile);
    for (let i = 0; i < points.length; i += 2) append(points[i], points[i + 1], tile);
    for (let edge = 0; edge < 6; edge++) {
      const a = new THREE.Vector2(Math.sin((edge * Math.PI) / 3), Math.cos((edge * Math.PI) / 3));
      const b = new THREE.Vector2(
        Math.sin(((edge + 1) * Math.PI) / 3),
        Math.cos(((edge + 1) * Math.PI) / 3),
      );
      if (tile.revealed)
        for (let k = 0; k < 6; k++)
          for (const t of [k / 6, (k + 1) / 6]) {
            const x = p.x + THREE.MathUtils.lerp(a.x, b.x, t),
              z = p.z + THREE.MathUtils.lerp(a.y, b.y, t);
            grid.push(x, Math.max(SEA_LEVEL, surfaceHeight(s, x, z)) + 0.015, z);
          }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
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
      shader.uniforms.cliffMap = { value: library.texture(paths.cliff, true, true) };
      shader.uniforms.cliffNormal = { value: library.texture(paths['cliff-normal'], false, true) };
      shader.vertexShader =
        'attribute vec4 terrainBlend; varying vec4 vTerrainBlend; varying vec3 vTerrainWorld; varying vec3 vTerrainNormal;\n' +
        shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTerrainBlend = terrainBlend; vTerrainWorld = (modelMatrix * vec4(transformed,1.0)).xyz; vTerrainNormal = normal;',
      );
      shader.fragmentShader =
        'varying vec4 vTerrainBlend; varying vec3 vTerrainWorld; varying vec3 vTerrainNormal; uniform sampler2D dryMap; uniform sampler2D dirtMap; uniform sampler2D sandMap; uniform sampler2D cliffMap; uniform sampler2D cliffNormal;\n' +
        shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        if(vTerrainWorld.y < -0.12) discard;
        float known = dot(vTerrainBlend, vec4(1.0));
        vec3 terrainColor = vec3(0.22,0.26,0.27)*(1.0-known);
        vec3 rockWeights = vec3(0.0);
        vec3 rockPoint = vTerrainWorld * 1.7;
        float rockMix = max(1.0-smoothstep(0.60,0.92,normalize(vTerrainNormal).y),smoothstep(0.5,0.9,vTerrainWorld.y))*known;
        if(known>0.001) {
          if(vTerrainBlend.x>0.001) terrainColor += texture2D(map,vMapUv).rgb*vTerrainBlend.x;
          if(vTerrainBlend.y>0.001) terrainColor += texture2D(dryMap,vMapUv).rgb*vTerrainBlend.y;
          if(vTerrainBlend.z>0.001) terrainColor += texture2D(dirtMap,vMapUv).rgb*vTerrainBlend.z;
          if(vTerrainBlend.w>0.001) terrainColor += texture2D(sandMap,vMapUv).rgb*vTerrainBlend.w;
          float shore = 1.0-smoothstep(-0.06,0.12,vTerrainWorld.y);
          if(shore>0.001) terrainColor=mix(terrainColor,texture2D(sandMap,vMapUv).rgb*0.86,shore);
          if(rockMix>0.001) {
            rockWeights=pow(abs(normalize(vTerrainNormal)),vec3(4.0));
            rockWeights/=max(dot(rockWeights,vec3(1.0)),0.001);
            vec3 rockColor=texture2D(cliffMap,rockPoint.zy).rgb*rockWeights.x + texture2D(cliffMap,rockPoint.xz).rgb*rockWeights.y + texture2D(cliffMap,rockPoint.xy).rgb*rockWeights.z;
            terrainColor=mix(terrainColor,rockColor,rockMix);
          }
          float variation=0.94+0.06*sin(vTerrainWorld.x*0.81+sin(vTerrainWorld.z*0.63))*cos(vTerrainWorld.z*0.72);
          terrainColor*=variation;
        }
        diffuseColor.rgb *= terrainColor;
      `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
        if(known>0.001) {
          #include <normal_fragment_maps>
          if(rockMix>0.001) {
            vec2 rockX=texture2D(cliffNormal,rockPoint.zy).xy*2.0-1.0;
            vec2 rockY=texture2D(cliffNormal,rockPoint.xz).xy*2.0-1.0;
            vec2 rockZ=texture2D(cliffNormal,rockPoint.xy).xy*2.0-1.0;
            vec3 rockDetail=vec3(0.0,rockX.y,rockX.x)*rockWeights.x + vec3(rockY.x,0.0,rockY.y)*rockWeights.y + vec3(rockZ.x,rockZ.y,0.0)*rockWeights.z;
            vec3 rockSurface=normalize(vTerrainNormal + rockDetail*0.38);
            normal=normalize(mix(normal,mat3(viewMatrix)*rockSurface,rockMix));
          }
        }
      `,
      );
    };
    material.customProgramCacheKey = () => 'relief-ground-v3';
  }
  const ground = new THREE.Mesh(geometry, material);
  ground.name = 'continuous-ground';
  ground.castShadow = ground.receiveShadow = true;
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
  return ground;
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
    if (tile.terrain === 'hills')
      for (let i = 0; i < 3; i++) {
        const x = p.x + (rand() - 0.5) * 1.2,
          z = p.z + (rand() - 0.5) * 1.2;
        batch.add(
          `rock-${1 + (i % 3)}`,
          x,
          surfaceHeight(s, x, z) - 0.04,
          z,
          0.2 + rand() * 0.25,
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
              ? 0
              : 3;
    for (let i = 0; i < trees; i++) {
      const angle = rand() * Math.PI * 2,
        // Leave the central formation area readable on traversable hexes.
        r = 0.68 + rand() * 0.2,
        x = p.x + Math.cos(angle) * r,
        z = p.z + Math.sin(angle) * r;
      const y = surfaceHeight(s, x, z);
      if (
        y < SEA_LEVEL + 0.09 ||
        Math.abs(surfaceHeight(s, x + 0.1, z) - surfaceHeight(s, x - 0.1, z)) > 0.22 ||
        Math.abs(surfaceHeight(s, x, z + 0.1) - surfaceHeight(s, x, z - 0.1)) > 0.22
      )
        continue;
      const id =
        tile.terrain === 'desert' ? 'palm' : rand() > 0.45 ? `pine-${i % 2}` : `oak-${i % 2}`;
      batch.add(
        id,
        x,
        y,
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
          const y = surfaceHeight(s, x, z);
          if (y > SEA_LEVEL + 0.04) batch.add('wheat', x, y, z, 0.22, 0.15);
        }
    } else if (tile.terrain !== 'mountain' && tile.terrain !== 'desert') {
      for (let i = 0; i < 7; i++) {
        const x = p.x + (rand() - 0.5) * 1.3,
          z = p.z + (rand() - 0.5) * 1.3;
        const y = surfaceHeight(s, x, z);
        if (y > SEA_LEVEL + 0.04) batch.add('grass', x, y, z, 0.22 + rand() * 0.16, rand() * 6.28);
      }
    }
    for (let i = 0; i < (tile.terrain === 'mountain' ? 0 : 3); i++) {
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
