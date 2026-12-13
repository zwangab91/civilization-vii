import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface ArtPart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}
export interface ArtPlacement {
  matrix: THREE.Matrix4;
  slots: { mesh: THREE.InstancedMesh; index: number }[];
}
export function placeArt(placement: ArtPlacement, matrix: THREE.Matrix4) {
  placement.matrix.copy(matrix);
  for (const { mesh, index } of placement.slots) {
    mesh.setMatrixAt(index, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }
}
export interface ArtManifest {
  models: Record<string, { file: string; height: number; triangles: number }>;
  terrain: Record<string, string>;
}
const base = './assets/0ad/';

/** Shared geometry and texture ownership lives here, never in a rebuilt map group. */
export class ArtLibrary {
  models = new Map<string, ArtPart[]>();
  textures = new Map<string, THREE.Texture>();
  materials = new Map<string, THREE.MeshStandardMaterial>();
  manifest: ArtManifest | null = null;
  private pending: Promise<unknown>[] = [];
  private disposed = false;
  constructor(private invalidate: () => void) {}
  texture(path: string, color = true, repeat = false) {
    const key = `${path}:${color}:${repeat}`;
    if (this.textures.has(key)) return this.textures.get(key)!;
    let resolve!: () => void;
    let reject!: (e: unknown) => void;
    const pending = new Promise<void>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    void pending.catch(() => {});
    this.pending.push(pending);
    const texture = new THREE.TextureLoader().load(
      base + path,
      () => {
        resolve();
        this.invalidate();
      },
      undefined,
      reject,
    );
    texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.flipY = false;
    texture.anisotropy = 4;
    if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    this.textures.set(key, texture);
    return texture;
  }
  async load() {
    const response = await fetch(base + 'manifest.json');
    if (!response.ok) throw new Error('The local art manifest could not be loaded.');
    this.manifest = await response.json();
    for (const [name, path] of Object.entries(this.manifest!.terrain))
      this.texture(path, !name.endsWith('normal'), true);
    const loader = new GLTFLoader();
    const entries = Object.entries(this.manifest!.models);
    // Limit simultaneous decoding; all art comes from this site's vendored files.
    for (let i = 0; i < entries.length; i += 6) {
      await Promise.all(
        entries.slice(i, i + 6).map(async ([id, entry]) => {
          const gltf = await loader.loadAsync(base + entry.file);
          gltf.scene.updateMatrixWorld(true);
          const parts: ArtPart[] = [];
          gltf.scene.traverse((object) => {
            if (!(object instanceof THREE.Mesh)) return;
            const data = object.userData;
            const key = `${data.texture}:${data.normalTexture}:${data.aoTexture}:${data.alphaCutout}`;
            let material = this.materials.get(key);
            if (!material) {
              material = new THREE.MeshStandardMaterial({
                map: this.texture(data.texture),
                normalMap: data.normalTexture ? this.texture(data.normalTexture, false) : null,
                normalScale: new THREE.Vector2(0.6, 0.6),
                aoMap: data.aoTexture ? this.texture(data.aoTexture, false) : null,
                aoMapIntensity: 0.45,
                roughness: 0.92,
                alphaTest: data.alphaCutout ? 0.45 : 0,
                side: data.alphaCutout ? THREE.DoubleSide : THREE.FrontSide,
              });
              material.userData.shared = true;
              if (data.alphaCutout) {
                material.emissiveMap = material.map;
                material.emissive.set('#ffffff');
                material.emissiveIntensity = 0.22;
              }
              if (material.aoMap) material.aoMap.channel = 1;
              this.materials.set(key, material);
            }
            const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
            geometry.userData.shared = true;
            parts.push({ geometry, material });
            object.geometry.dispose();
            (Array.isArray(object.material) ? object.material : [object.material]).forEach((m) =>
              m.dispose(),
            );
          });
          this.models.set(id, parts);
        }),
      );
    }
    await Promise.all(this.pending);
    if (this.disposed) this.dispose();
    return this;
  }
  dispose() {
    this.disposed = true;
    for (const parts of this.models.values()) for (const part of parts) part.geometry.dispose();
    for (const material of this.materials.values()) material.dispose();
    for (const texture of this.textures.values()) texture.dispose();
    this.models.clear();
    this.materials.clear();
    this.textures.clear();
  }
}

export class ArtBatch {
  private instances = new Map<
    string,
    { part: ArtPart; transforms: ArtPlacement[]; colors: THREE.Color[] }
  >();
  constructor(private library: ArtLibrary) {}
  add(
    id: string,
    x: number,
    y: number,
    z: number,
    width: number,
    rotation = 0,
    tint = '#ffffff',
    heightScale = 1,
  ) {
    const parts = this.library.models.get(id);
    if (!parts) return;
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotation),
      new THREE.Vector3(width, width * heightScale, width),
    );
    const placement: ArtPlacement = { matrix, slots: [] };
    parts.forEach((part, index) => {
      const key = `${id}:${index}`;
      let entry = this.instances.get(key);
      if (!entry) {
        entry = { part, transforms: [], colors: [] };
        this.instances.set(key, entry);
      }
      entry.transforms.push(placement);
      entry.colors.push(new THREE.Color(tint));
    });
    return placement;
  }
  finish(parent: THREE.Group) {
    for (const [id, entry] of this.instances) {
      const mesh = new THREE.InstancedMesh(
        entry.part.geometry,
        entry.part.material,
        entry.transforms.length,
      );
      mesh.name = id;
      entry.transforms.forEach((placement, i) => {
        mesh.setMatrixAt(i, placement.matrix);
        placement.slots.push({ mesh, index: i });
        mesh.setColorAt(i, entry.colors[i]);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      parent.add(mesh);
    }
  }
}
