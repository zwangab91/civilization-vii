import * as THREE from 'three';
import type { GameState } from '../catalog';
import { clipPose, type BattleScene } from './choreography';
import { coordinates, visibleHeight } from './surface';

interface Effect {
  scene: BattleScene;
  group: THREE.Group;
  projectile: THREE.InstancedMesh;
  dust: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  damage: THREE.Sprite;
  retaliation?: THREE.Sprite;
}
const clamp = (n: number) => Math.max(0, Math.min(1, n));
function label(value: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '700 60px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#272e26';
  ctx.strokeText(`−${value}`, 128, 48);
  ctx.fillStyle = '#fff0ce';
  ctx.fillText(`−${value}`, 128, 48);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      depthTest: false,
      transparent: true,
    }),
  );
  sprite.scale.set(1.0, 0.375, 1);
  sprite.renderOrder = 4;
  return sprite;
}
export class BattleEffects {
  group = new THREE.Group();
  private effects: Effect[] = [];
  private lastTime = NaN;
  private lastSize = 0;
  private texture: THREE.CanvasTexture;
  activeProjectiles = 0;
  activeImpacts = 0;
  constructor() {
    this.group.name = 'combat-effects';
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!,
      gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,.8)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,.45)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    this.texture = new THREE.CanvasTexture(canvas);
  }
  clear() {
    for (const e of this.effects) {
      e.projectile.geometry.dispose();
      (e.projectile.material as THREE.Material).dispose();
      e.projectile.dispose();
      e.dust.geometry.dispose();
      e.dust.material.dispose();
      for (const sprite of [e.damage, e.retaliation])
        if (sprite) {
          sprite.material.map?.dispose();
          sprite.material.dispose();
        }
    }
    this.effects = [];
    this.group.clear();
    this.lastTime = NaN;
    this.activeProjectiles = this.activeImpacts = 0;
  }
  build(scenes: BattleScene[]) {
    this.clear();
    for (const scene of scenes) {
      const stone = ['siege', 'artillery', 'frigate'].includes(scene.cue.attacker?.kind ?? '');
      const projectile = new THREE.InstancedMesh(
        stone ? new THREE.SphereGeometry(0.055, 6, 4) : new THREE.ConeGeometry(0.025, 0.24, 4),
        new THREE.MeshStandardMaterial({ color: stone ? '#554f40' : '#c3a374', roughness: 0.8 }),
        stone ? 1 : 3,
      );
      projectile.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      projectile.frustumCulled = false;
      const dust = new THREE.Points(
        new THREE.BufferGeometry(),
        new THREE.PointsMaterial({
          map: this.texture,
          color: '#bdad8a',
          size: 10,
          transparent: true,
          depthWrite: false,
        }),
      );
      dust.geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(new Float32Array(14 * 3), 3),
      );
      dust.frustumCulled = false;
      const damage = label(scene.cue.damage),
        retaliation = scene.cue.retaliation ? label(scene.cue.retaliation) : undefined;
      const group = new THREE.Group();
      group.add(projectile, dust, damage);
      if (retaliation) group.add(retaliation);
      this.group.add(group);
      this.effects.push({ scene, group, projectile, dust, damage, retaliation });
    }
  }
  update(state: GameState, now: number, pixelsPerUnit: number) {
    if (this.lastTime === now && this.lastSize === pixelsPerUnit) return false;
    this.lastTime = now;
    this.lastSize = pixelsPerUnit;
    this.activeProjectiles = this.activeImpacts = 0;
    const matrix = new THREE.Matrix4(),
      p = new THREE.Vector3(),
      rotation = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      one = new THREE.Vector3(1, 1, 1);
    for (const e of this.effects) {
      const { cue, start, duration } = e.scene,
        t = (now - start) / duration;
      e.group.visible = t >= 0 && t < 1;
      if (!e.group.visible) continue;
      const a = coordinates(state.tiles[cue.from]),
        b = coordinates(state.tiles[cue.to]);
      const ay = visibleHeight(state, a.x, a.z) + 0.3,
        by = visibleHeight(state, b.x, b.z) + 0.15;
      const impact = cue.ranged ? 0.58 : 0.48,
        flight = clamp((t - 0.12) / (impact - 0.12));
      e.projectile.visible =
        cue.ranged && cue.visible[0] && cue.visible.at(-1)! && t >= 0.12 && t < impact;
      if (e.projectile.visible) {
        this.activeProjectiles++;
        const arc = e.projectile.count === 1 ? 1.0 : 0.65;
        rotation.setFromUnitVectors(
          up,
          new THREE.Vector3(
            b.x - a.x,
            by - ay + arc * Math.PI * Math.cos(flight * Math.PI),
            b.z - a.z,
          ).normalize(),
        );
        for (let i = 0; i < e.projectile.count; i++) {
          const spread = (i - (e.projectile.count - 1) / 2) * 0.08;
          p.set(
            a.x + (b.x - a.x) * flight + spread,
            ay + (by - ay) * flight + Math.sin(flight * Math.PI) * arc,
            a.z + (b.z - a.z) * flight + spread,
          );
          e.projectile.setMatrixAt(i, matrix.compose(p, rotation, one));
        }
        e.projectile.instanceMatrix.needsUpdate = true;
      }
      const hit = clamp((t - impact) / (1 - impact)),
        visible = cue.visible.at(-1)! && t >= impact;
      e.dust.visible = e.damage.visible = visible;
      if (visible) {
        this.activeImpacts++;
        const water = state.tiles[cue.to].terrain === 'ocean',
          positions = e.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
        e.dust.material.color.set(water ? '#b1d9dc' : '#bcaa85');
        e.dust.material.opacity = (1 - hit) * 0.8;
        e.dust.material.size = pixelsPerUnit * (water ? 0.15 : 0.28);
        for (let i = 0; i < positions.count; i++) {
          const phase = i * 2.399963,
            radius = ((0.05 + hit * 0.55) * ((i % 4) + 1)) / 4;
          positions.setXYZ(
            i,
            b.x + Math.sin(phase) * radius,
            by - 0.1 + Math.sin(hit * Math.PI) * (0.16 + (i % 3) * 0.08),
            b.z + Math.cos(phase) * radius,
          );
        }
        positions.needsUpdate = true;
        e.damage.position.set(b.x, by + 0.55 + hit * 0.45, b.z);
        e.damage.material.opacity = 1 - hit;
      }
      if (e.retaliation) {
        e.retaliation.visible = cue.visible[0] && t >= impact;
        const attacker = clipPose(state, { cue, start, duration, role: 'attacker' }, now);
        e.retaliation.position.set(
          attacker.x,
          visibleHeight(state, attacker.x, attacker.z) + 0.85 + hit * 0.45,
          attacker.z,
        );
        e.retaliation.material.opacity = 1 - hit;
      }
    }
    return this.effects.length > 0;
  }
  destroy() {
    this.clear();
    this.texture.dispose();
  }
}
