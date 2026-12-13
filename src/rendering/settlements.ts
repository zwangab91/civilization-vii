import * as THREE from 'three';
import type { GameState, Player, Tile } from '../catalog';
import { ArtBatch, ArtLibrary } from './art';
import { center, random, surfaceHeight } from './terrain';
import { neighbors } from '../hex';

export type Architecture = 'roman' | 'han' | 'desert';
export function architecture(player: Player): Architecture {
  if (['saffron', 'highland', 'elysian'].includes(player.civilization)) return 'desert';
  if (['verdant', 'celestial', 'aurora'].includes(player.civilization)) return 'han';
  return 'roman';
}

export function buildSettlements(s: GameState, library: ArtLibrary, group: THREE.Group) {
  const batch = new ArtBatch(library);
  const roadVertices: number[] = [],
    roadUV: number[] = [];
  const road = (a: THREE.Vector3, b: THREE.Vector3, width: number) => {
    const d = b.clone().sub(a).normalize(),
      p = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(width / 2);
    const points = [
      a.clone().add(p),
      a.clone().sub(p),
      b.clone().add(p),
      b.clone().add(p),
      a.clone().sub(p),
      b.clone().sub(p),
    ];
    points.forEach((v, i) => {
      roadVertices.push(v.x, surfaceHeight(s, v.x, v.z) + 0.018, v.z);
      roadUV.push(i % 2, i < 3 ? 0 : 1);
    });
  };
  const block = (
    tile: Tile,
    style: Architecture,
    population: number,
    main: boolean,
    town: boolean,
  ) => {
    const p = center(tile),
      rand = random(tile.id * 913 + s.seed);
    const count = main ? (town ? 10 : 18) + Math.min(population * 3, 24) : 20;
    const plots: [number, number][] = [];
    for (let row = -3; row <= 3; row++)
      for (let col = -3; col <= 3; col++) {
        const x = col * 0.245 + (row % 2) * 0.025,
          z = row * 0.24;
        if (Math.hypot(x, z) > 0.88 || (Math.abs(x) < 0.34 && Math.abs(z) < 0.34)) continue;
        plots.push([x, z]);
      }
    plots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    for (let i = 0; i < Math.min(count, plots.length); i++) {
      const [dx, dz] = plots[i],
        x = p.x + dx + (rand() - 0.5) * 0.025,
        z = p.z + dz + (rand() - 0.5) * 0.025;
      const width = 0.18 + rand() * 0.045,
        angle = ((i % 4) * Math.PI) / 2 + (rand() - 0.5) * 0.12;
      batch.add(
        `${style}-house-${i % (style === 'desert' ? 3 : 4)}`,
        x,
        surfaceHeight(s, x, z),
        z,
        width,
        angle,
        ['#fff9ee', '#eee9da', '#ffffff'][i % 3],
      );
    }
    const cultural = tile.buildings?.some((b) => ['monument', 'museum'].includes(b));
    const civic = main
      ? town
        ? `${style}-market`
        : `${style}-center`
      : cultural
        ? style === 'han'
          ? 'han-pagoda'
          : style === 'roman'
            ? 'roman-amphitheater'
            : 'desert-temple'
        : tile.buildings?.includes('market')
          ? `${style}-market`
          : tile.buildings?.some((b) => ['temple', 'library', 'university'].includes(b))
            ? `${style}-temple`
            : null;
    if (civic)
      batch.add(
        civic,
        p.x,
        surfaceHeight(s, p.x, p.z),
        p.z,
        main ? 0.64 : cultural ? 0.64 : 0.52,
        Math.PI / 3,
      );
    else
      for (let i = 0; i < 4; i++) {
        const x = p.x + ((i % 2) - 0.5) * 0.24,
          z = p.z + (Math.floor(i / 2) - 0.5) * 0.24;
        batch.add(
          `${style}-house-${i % (style === 'desert' ? 3 : 4)}`,
          x,
          surfaceHeight(s, x, z),
          z,
          0.22,
          Math.PI / 2,
        );
      }
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3,
        edge = p.clone().add(new THREE.Vector3(Math.sin(a) * 0.97, 0, Math.cos(a) * 0.97));
      road(p, edge, 0.07);
    }
    // Small trees break up roof silhouettes and line the avenues.
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.4,
        x = p.x + Math.sin(a) * 0.92,
        z = p.z + Math.cos(a) * 0.92;
      batch.add(
        style === 'desert' ? 'palm' : 'pine-1',
        x,
        surfaceHeight(s, x, z),
        z,
        0.1 + rand() * 0.03,
        a,
      );
    }
  };
  for (const city of s.cities) {
    const tile = s.tiles[city.tile];
    if (!tile.revealed) continue;
    const style = architecture(s.players[city.owner]);
    block(tile, style, city.population, true, city.kind === 'town');
    const urban = s.tiles.filter(
      (t) => t.revealed && t.settlementId === city.id && t.district === 'urban',
    );
    if (city.buildings.includes('walls')) {
      const wallStyle = style === 'han' ? 'han' : 'roman',
        towers = new Set<string>();
      let gatePlaced = false;
      for (const district of urban) {
        const p = center(district);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3,
            middle = a + Math.PI / 6;
          const adjacent = neighbors(s, district).find((t) => {
            const v = center(t);
            return (
              Math.hypot(
                v.x - p.x - Math.sin(middle) * Math.sqrt(3),
                v.z - p.z - Math.cos(middle) * Math.sqrt(3),
              ) < 0.1
            );
          });
          if (adjacent && urban.includes(adjacent)) continue;
          const x = p.x + Math.sin(middle) * 0.85,
            z = p.z + Math.cos(middle) * 0.85;
          batch.add(
            `${wallStyle}-${gatePlaced ? 'wall_long' : 'wall_gate'}`,
            x,
            surfaceHeight(s, x, z),
            z,
            0.99,
            middle,
            '#ffffff',
            0.65,
          );
          gatePlaced = true;
          for (const angle of [a, a + Math.PI / 3]) {
            const tx = p.x + Math.sin(angle) * 0.98,
              tz = p.z + Math.cos(angle) * 0.98,
              key = `${tx.toFixed(2)}:${tz.toFixed(2)}`;
            if (!towers.has(key))
              batch.add(`${wallStyle}-wall_tower`, tx, surfaceHeight(s, tx, tz), tz, 0.15, angle);
            towers.add(key);
          }
        }
      }
    }
    for (const district of urban.filter((t) => t.id !== city.tile))
      block(district, style, city.population, false, false);
  }
  for (const power of s.independentPowers ?? []) {
    const tile = s.tiles[power.tile];
    if (!tile.revealed) continue;
    const style: Architecture =
      power.kind === 'scientific' ? 'han' : power.kind === 'mercantile' ? 'desert' : 'roman';
    block(tile, style, 2, true, true);
  }
  batch.finish(group);
  if (roadVertices.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(roadVertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(roadUV, 2));
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      color: '#b3a17b',
      roughness: 1,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const roads = new THREE.Mesh(geometry, material);
    roads.name = 'city-streets';
    roads.receiveShadow = true;
    group.add(roads);
  }
}

export function buildArmies(s: GameState, library: ArtLibrary, group: THREE.Group) {
  const batch = new ArtBatch(library);
  for (const unit of s.units) {
    if (unit.commanderId !== undefined || !s.tiles[unit.tile].revealed) continue;
    const tile = s.tiles[unit.tile],
      p = center(tile),
      civilian = ['scout', 'settler', 'merchant', 'builder'].includes(unit.kind);
    if (unit.kind === 'galley' || unit.kind === 'frigate' || tile.terrain === 'ocean') {
      batch.add('galley', p.x, -0.14, p.z, unit.kind === 'frigate' ? 1 : 0.8, Math.PI / 2);
      continue;
    }
    // Authored static figures; map selection and combat continue to use the simulation's unit.
    const count = unit.kind === 'commander' ? 1 : civilian ? 2 : 4;
    for (let i = 0; i < count; i++) {
      const x = p.x + ((i % 2) - 0.5) * 0.19,
        z = p.z + (Math.floor(i / 2) - 0.5) * 0.17;
      batch.add(
        unit.kind === 'commander' || unit.kind === 'cavalry' ? 'commander' : 'soldier',
        x,
        surfaceHeight(s, x, z) + 0.01,
        z,
        unit.kind === 'commander' ? 0.35 : 0.16,
        Math.PI / 2,
      );
    }
  }
  batch.finish(group);
}
