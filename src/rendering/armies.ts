import * as THREE from 'three';
import type { GameState } from '../catalog';
import type { UnitAppearance } from '../presentation';
import { ArtBatch, type ArtLibrary, type ArtPlacement, placeArt } from './art';
import { Choreography, type UnitPose } from './choreography';
import { formation, unitArtwork } from './units';
import { surfaceHeight, SEA_LEVEL } from './surface';

interface Formation {
  unit: UnitAppearance;
  water: boolean;
  width: number;
  spacing: number;
  figures: ArtPlacement[];
}
export interface ArmyScene {
  models: Record<string, number>;
  formations: Formation[];
  poses: Map<number, UnitPose>;
}
export function buildArmies(
  s: GameState,
  library: ArtLibrary,
  parent: THREE.Group,
  motion: Choreography,
): ArmyScene {
  const batch = new ArtBatch(library),
    scene: ArmyScene = { models: {}, formations: [], poses: new Map() };
  for (const unit of motion.units(s)) {
    for (const water of motion.variants(s, unit)) {
      const art = unitArtwork(unit.kind, water),
        width = art.width ?? art.height! / library.manifest!.models[art.model].height;
      scene.models[art.model] = (scene.models[art.model] ?? 0) + 1;
      const figures: ArtPlacement[] = [];
      for (let i = 0; i < art.count; i++) {
        const placement = batch.add(art.model, 0, 0, 0, width);
        if (placement) figures.push(placement);
      }
      scene.formations.push({ unit, water, width, spacing: art.spacing, figures });
    }
  }
  batch.finish(parent);
  parent.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) {
      object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Unit batches move beyond their initial bounds; terrain batches retain normal culling.
      object.frustumCulled = false;
    }
  });
  return scene;
}
const matrix = new THREE.Matrix4(),
  quaternion = new THREE.Quaternion(),
  up = new THREE.Vector3(0, 1, 0),
  point = new THREE.Vector3(),
  scale = new THREE.Vector3();
export function poseArmies(s: GameState, scene: ArmyScene, motion: Choreography, now: number) {
  let changed = false;
  scene.poses.clear();
  for (const group of scene.formations) {
    const pose = motion.pose(s, group.unit, now);
    scene.poses.set(group.unit.id, pose);
    const shown = pose.visible && pose.water === group.water && pose.scale > 0.001;
    const offsets = formation(group.figures.length, group.spacing, pose.angle);
    for (let i = 0; i < group.figures.length; i++) {
      if (!shown) matrix.makeScale(0, 0, 0);
      else {
        const [dx, dz] = offsets[i],
          x = pose.x + dx,
          z = pose.z + dz;
        const y = pose.water ? SEA_LEVEL - 0.03 : surfaceHeight(s, x, z) + 0.01;
        point.set(x, y + pose.lift, z);
        quaternion.setFromAxisAngle(up, pose.angle);
        scale.setScalar(group.width * pose.scale);
        matrix.compose(point, quaternion, scale);
      }
      if (!group.figures[i].matrix.equals(matrix)) {
        placeArt(group.figures[i], matrix);
        changed = true;
      }
    }
  }
  return changed;
}
