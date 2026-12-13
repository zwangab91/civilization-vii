import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { terrainShowcase } from './visual-fixtures';
import { ArtLibrary } from '../src/rendering/art';
import { buildGround } from '../src/rendering/terrain';
import { waterGeometry } from '../src/rendering/water';
import {
  coordinates,
  surfaceHeight,
  visibleHeight,
  nearestTile,
  SEA_LEVEL,
} from '../src/rendering/surface';
import { neighbors } from '../src/hex';
import { sceneGeometryKeys } from '../src/rendering/scene-keys';

const scene = terrainShowcase();

test('hidden AI and economy changes do not rebuild visible geometry, while exploration and construction do', () => {
  const state = structuredClone(scene),
    before = sceneGeometryKeys(state, true);
  state.players[0].gold += 100;
  const hidden = state.tiles.find((t) => !t.revealed)!;
  hidden.terrain = 'mountain';
  hidden.owner = 1;
  assert.deepEqual(sceneGeometryKeys(state, true), before);
  hidden.revealed = true;
  assert.notEqual(sceneGeometryKeys(state, true).terrain, before.terrain);
  hidden.revealed = false;
  state.cities[0].population++;
  assert.notEqual(sceneGeometryKeys(state, true).cities, before.cities);
  state.units[0].kind = 'warrior';
  assert.notEqual(sceneGeometryKeys(state, true).units, before.units);
  assert.notEqual(sceneGeometryKeys(state, false).cities, sceneGeometryKeys(state, true).cities);
  const beforeResource = sceneGeometryKeys(state, true);
  state.tiles[state.units[0].tile].resource = 'wheat';
  assert.notEqual(sceneGeometryKeys(state, true).terrain, beforeResource.terrain);
});

test('relief preserves dry settlement pads, deep sea, passable hills and mountain silhouettes', () => {
  const before = JSON.stringify(scene);
  for (const tile of scene.tiles.filter((t) => t.revealed)) {
    const p = coordinates(tile),
      y = surfaceHeight(scene, p.x, p.z);
    assert.ok(Number.isFinite(y));
    if (tile.terrain === 'ocean')
      assert.ok(y < SEA_LEVEL - 0.3, `Water tile ${tile.id} must stay navigable at its center`);
    if (tile.terrain === 'mountain')
      assert.ok(y > 1.2, `Mountain ${tile.id} needs geometric relief`);
    if (tile.district === 'urban') {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        assert.ok(
          Math.abs(surfaceHeight(scene, p.x + Math.sin(a), p.z + Math.cos(a)) - 0.17) < 0.001,
          'District walls must remain on a level pad',
        );
      }
    }
  }
  const hill = scene.tiles.find((t) => t.revealed && t.terrain === 'hills')!,
    p = coordinates(hill);
  assert.ok(surfaceHeight(scene, p.x, p.z) > 0.25);
  assert.equal(JSON.stringify(scene), before, 'Rendering must not mutate the saved simulation');
});

test('unexplored terrain does not leak hidden mountains or water through relief', () => {
  const alternate = structuredClone(scene);
  for (const t of alternate.tiles) if (!t.revealed) t.terrain = t.id % 2 ? 'mountain' : 'ocean';
  for (const tile of scene.tiles) {
    const p = coordinates(tile);
    for (const [dx, dz] of [
      [0, 0],
      [0.6, 0.5],
      [-0.7, -0.4],
    ])
      assert.equal(
        surfaceHeight(scene, p.x + dx, p.z + dz),
        surfaceHeight(alternate, p.x + dx, p.z + dz),
      );
  }
});

test('height samples remain continuous across hex boundaries', () => {
  for (const tile of scene.tiles)
    for (const other of neighbors(scene, tile)) {
      const a = coordinates(tile),
        b = coordinates(other),
        x = (a.x + b.x) / 2,
        z = (a.z + b.z) / 2;
      const before = surfaceHeight(scene, x - 1e-6 * (b.x - a.x), z - 1e-6 * (b.z - a.z));
      const after = surfaceHeight(scene, x + 1e-6 * (b.x - a.x), z + 1e-6 * (b.z - a.z));
      assert.ok(Math.abs(before - after) < 0.001, `Crack between ${tile.id} and ${other.id}`);
    }
});

test('render geometry and coastal water support accurate ray picks on hills and sea', () => {
  const group = new THREE.Group();
  const ground = buildGround(scene, new ArtLibrary(() => {}), group, false);
  const geometry = waterGeometry(ground.geometry);
  const water = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const depths = geometry.getAttribute('shoreDepth'),
    positions = geometry.getAttribute('position');
  assert.ok(depths.count > 0);
  assert.ok(
    ground.geometry.getAttribute('position').count < 65_000,
    'Keep the world surface bounded',
  );
  assert.equal(
    ground.geometry.getIndex()!.count,
    scene.tiles.length * 6 * 36 * 3,
    'Shared vertices must preserve every terrain triangle',
  );
  for (let i = 0; i < depths.count; i += 3) {
    assert.ok(Math.max(depths.getX(i), depths.getX(i + 1), depths.getX(i + 2)) > 0);
    for (let j = i; j < i + 3; j++) assert.ok(Math.abs(positions.getY(j) - SEA_LEVEL) < 1e-6);
  }
  for (const kind of ['hills', 'ocean', 'mountain'] as const) {
    const tile = scene.tiles.find((t) => t.revealed && t.terrain === kind)!;
    const p = coordinates(tile),
      target = new THREE.Vector3(p.x, visibleHeight(scene, p.x, p.z), p.z);
    const origin = target.clone().add(new THREE.Vector3(2, 10, 3));
    const ray = new THREE.Raycaster(origin, target.clone().sub(origin).normalize());
    const hit = ray.intersectObjects([ground, water], false)[0];
    assert.ok(hit, `Missing ${kind} surface`);
    assert.equal(nearestTile(scene, hit.point.x, hit.point.z)?.id, tile.id);
  }
  geometry.dispose();
  water.material.dispose();
  ground.geometry.dispose();
  ground.material.dispose();
});
