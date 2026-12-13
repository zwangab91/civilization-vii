import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  newGame,
  addUnit,
  moveUnit,
  movementPath,
  movementCost,
  rangedAttack,
  packUnit,
  deployUnit,
  serialize,
  deserialize,
  tileAt,
  distance,
} from '../src/engine';
import { appearance, drainPresentation, recordTravel } from '../src/presentation';
import { Choreography, clipPose } from '../src/rendering/choreography';
import { coordinates } from '../src/rendering/surface';
import { ArtBatch, ArtLibrary, placeArt } from '../src/rendering/art';
import { waterInView } from '../src/rendering/water';

function field() {
  const state = newGame(73421),
    center = state.tiles[state.cities[0].tile];
  state.units = [];
  state.independentPowers = [];
  for (const t of state.tiles) {
    delete t.independentId;
    if (distance(t, center) <= 6) {
      t.terrain = 'grassland';
      t.revealed = true;
    }
  }
  state.relations[0].met = true;
  state.relations[0].status = 'war';
  return { state, tile: (q: number, r: number) => tileAt(state, center.q + q, center.r + r)! };
}
test('movement presentation follows legal shortest paths and never enters a saved campaign', () => {
  const { state, tile } = field(),
    unit = addUnit(state, 0, 'scout', tile(0, 0).id),
    target = tile(2, 0);
  tile(1, 0).terrain = 'mountain';
  const path = movementPath(state, unit, target.id);
  assert.equal(path.length, 4);
  assert.equal(path[0], unit.tile);
  assert.equal(path.at(-1), target.id);
  for (let i = 1; i < path.length; i++) {
    assert.equal(distance(state.tiles[path[i - 1]], state.tiles[path[i]]), 1);
    assert.equal(movementCost(state, unit, state.tiles[path[i]]), 1);
  }
  assert.equal(moveUnit(state, unit.id, target.id), null);
  const saved = serialize(state),
    cues = drainPresentation(state);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].type, 'travel');
  assert.deepEqual(cues[0].path, path);
  assert.equal(serialize(state), saved);
  assert.deepEqual(drainPresentation(deserialize(saved)), []);
  assert.deepEqual(drainPresentation(state), []);
  assert.ok(moveUnit(state, unit.id, tile(1, 0).id));
  assert.deepEqual(drainPresentation(state), []);
});
test('ranged and fatal melee cues preserve the actual outcome without repeating damage', () => {
  const { state, tile } = field(),
    archer = addUnit(state, 0, 'archer', tile(0, 0).id),
    enemy = addUnit(state, 1, 'warrior', tile(2, 0).id);
  assert.equal(rangedAttack(state, archer.id, enemy.tile), null);
  const cues = drainPresentation(state),
    cue = cues[0];
  assert.equal(cue.type, 'battle');
  if (cue.type !== 'battle') throw new Error('Missing battle');
  assert.equal(cue.damage, 100 - enemy.hp);
  assert.equal(cue.retaliation, 0);
  assert.equal(cue.attacker?.tile, archer.tile);
  assert.ok(rangedAttack(state, archer.id, enemy.tile));
  assert.deepEqual(drainPresentation(state), []);
  const fighter = addUnit(state, 0, 'warrior', tile(1, 0).id);
  enemy.hp = 1;
  assert.equal(moveUnit(state, fighter.id, enemy.tile), null);
  const melee = drainPresentation(state)[0];
  assert.equal(melee.type, 'battle');
  if (melee.type !== 'battle') throw new Error('Missing melee');
  assert.equal(melee.defenderAlive, false);
  assert.equal(melee.defender?.id, enemy.id);
  assert.equal(melee.finalTile, enemy.tile);
  assert.ok(!state.units.some((u) => u.id === enemy.id));
  const saved = serialize(state),
    director = new Choreography();
  director.enqueue([melee], 10);
  const ghost = director.units(state).find((u) => u.id === enemy.id)!;
  assert.ok(ghost);
  assert.equal(director.pose(state, ghost, 10).scale, 1);
  assert.ok(director.pose(state, ghost, 11).scale < 0.5);
  assert.equal(director.finish(state, 15), true);
  assert.ok(!director.units(state).some((u) => u.id === enemy.id));
  assert.equal(serialize(state), saved);
});
test('travel clips interpolate routes, preserve endpoints and change embark models at the coast', () => {
  const { state, tile } = field(),
    unit = addUnit(state, 0, 'scout', tile(0, 0).id);
  state.players[0].techs.push('navigation');
  tile(2, 0).terrain = 'ocean';
  const from = coordinates(tile(0, 0)),
    to = coordinates(tile(2, 0));
  assert.equal(moveUnit(state, unit.id, tile(2, 0).id), null);
  const director = new Choreography();
  director.enqueue(drainPresentation(state), 20);
  const clip = director.clips.get(unit.id)![0],
    begin = clipPose(state, clip, 20),
    end = clipPose(state, clip, 21.5);
  assert.equal(begin.x, from.x);
  assert.equal(begin.z, from.z);
  assert.equal(begin.water, false);
  assert.equal(end.x, to.x);
  assert.equal(end.z, to.z);
  assert.equal(end.water, true);
  const middle = clipPose(state, clip, 20 + clip.duration * 0.5);
  assert.ok(middle.x > from.x && middle.x < to.x);
  assert.equal(middle.water, false);
  assert.equal(clipPose(state, clip, 20 + clip.duration * 0.75).water, true);
  assert.deepEqual(director.variants(state, unit).sort(), [false, true]);
});
test('commander packing and deployment animate without exposing packed troops afterward', () => {
  const { state, tile } = field(),
    commander = addUnit(state, 0, 'commander', tile(0, 0).id),
    soldier = addUnit(state, 0, 'warrior', tile(1, 0).id);
  assert.equal(packUnit(state, commander.id, soldier.id), null);
  const director = new Choreography();
  director.enqueue(drainPresentation(state), 0);
  assert.equal(director.pose(state, appearance(soldier), 0.6).scale, 0);
  director.finish(state, 1);
  assert.ok(!director.units(state).some((u) => u.id === soldier.id));
  assert.equal(deployUnit(state, commander.id, soldier.id, tile(0, 1).id), null);
  director.enqueue(drainPresentation(state), 2);
  assert.equal(director.pose(state, appearance(soldier), 2).scale, 0);
  director.finish(state, 3);
  assert.equal(director.pose(state, appearance(soldier), 3).scale, 1);
  assert.equal(soldier.moves, 0);
});
test('hidden movement stays hidden and transient queues remain bounded', () => {
  const { state, tile } = field(),
    unit = addUnit(state, 1, 'scout', tile(0, 0).id);
  const path = [tile(0, 0).id, tile(1, 0).id, tile(2, 0).id];
  for (const id of path) state.tiles[id].revealed = false;
  recordTravel(state, appearance(unit), path);
  assert.deepEqual(drainPresentation(state), []);
  state.tiles[path[0]].revealed = true;
  state.tiles[path[2]].revealed = true;
  for (let i = 0; i < 150; i++) recordTravel(state, appearance(unit), path);
  const cues = drainPresentation(state);
  assert.equal(cues.length, 96);
  const director = new Choreography();
  director.enqueue([cues[0]], 5);
  const clip = director.clips.get(unit.id)![0];
  assert.equal(clipPose(state, clip, 5 + clip.duration * 0.5).visible, false);
  director.enqueue(cues, 5);
  assert.ok(
    director.clips.get(unit.id)!.length <= 5,
    'Repeated input must not accumulate a long playback queue',
  );
  director.clear();
  assert.equal(director.active, false);
  assert.equal(director.actors.size, 0);
});
test('animated art placements update every mesh part without replacing shared geometry', () => {
  const lib = new ArtLibrary(() => {}),
    geometry = new THREE.BoxGeometry(),
    material = new THREE.MeshStandardMaterial();
  lib.models.set('test', [
    { geometry, material },
    { geometry, material },
  ]);
  const batch = new ArtBatch(lib),
    placement = batch.add('test', 1, 0, 2, 1)!,
    group = new THREE.Group();
  batch.finish(group);
  assert.equal(placement.slots.length, 2);
  const matrix = new THREE.Matrix4().makeTranslation(3, 1, 4);
  placeArt(placement, matrix);
  for (const slot of placement.slots) {
    const actual = new THREE.Matrix4();
    slot.mesh.getMatrixAt(slot.index, actual);
    assert.deepEqual(actual.elements, matrix.elements);
    assert.equal(slot.mesh.geometry, geometry);
    slot.mesh.dispose();
  }
  geometry.dispose();
  material.dispose();
});
test('water animation can be culled in a dry close-up without culling a visible coast', () => {
  const { state, tile } = field(),
    p = coordinates(tile(0, 0)),
    camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 100);
  camera.position.set(p.x, 10, p.z + 1);
  camera.lookAt(p.x, 0, p.z);
  camera.updateProjectionMatrix();
  assert.equal(waterInView(state, camera), false);
  tile(0, 1).terrain = 'ocean';
  assert.equal(waterInView(state, camera), true);
  tile(0, 1).revealed = false;
  assert.equal(waterInView(state, camera), false);
});
