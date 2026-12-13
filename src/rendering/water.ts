import * as THREE from 'three';
import { ArtLibrary } from './art';
import { SEA_LEVEL } from './surface';
import { coordinates } from './surface';
import type { GameState } from '../catalog';

export function waterInView(state: GameState, camera: THREE.Camera) {
  camera.updateMatrixWorld();
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1.4);
  return state.tiles.some((tile) => {
    if (!tile.revealed || tile.terrain !== 'ocean') return false;
    const p = coordinates(tile);
    sphere.center.set(p.x, SEA_LEVEL, p.z);
    return frustum.intersectsSphere(sphere);
  });
}

/** Water follows the same sampled coast as the ground; no per-hex water edges. */
export function waterGeometry(ground: THREE.BufferGeometry) {
  const source = ground.getAttribute('position');
  const index = ground.getIndex();
  const vertex = (i: number) => (index ? index.getX(i) : i);
  const positions: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    depths: number[] = [];
  for (let i = 0; i < (index?.count ?? source.count); i += 3) {
    if (
      Math.min(source.getY(vertex(i)), source.getY(vertex(i + 1)), source.getY(vertex(i + 2))) >=
      SEA_LEVEL
    )
      continue;
    for (let j = i; j < i + 3; j++) {
      const sourceVertex = vertex(j),
        x = source.getX(sourceVertex),
        z = source.getZ(sourceVertex);
      positions.push(x, SEA_LEVEL, z);
      normals.push(0, 1, 0);
      uv.push(x * 0.85, z * 0.85);
      depths.push(SEA_LEVEL - source.getY(sourceVertex));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('shoreDepth', new THREE.Float32BufferAttribute(depths, 1));
  return geometry;
}

export function buildWater(
  ground: THREE.BufferGeometry,
  library: ArtLibrary,
  time: { value: number },
) {
  const material = new THREE.MeshStandardMaterial({
    color: '#164957',
    roughness: 0.32,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const path = library.manifest?.terrain['water-normal'];
  if (path) {
    material.normalMap = library.texture(path, false, true);
    material.normalScale.set(0.18, 0.18);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.waterTime = time;
      shader.uniforms.deepWater = { value: new THREE.Color('#1b4d70') };
      shader.uniforms.shallowWater = { value: new THREE.Color('#467b83') };
      shader.vertexShader =
        'attribute float shoreDepth; varying float vShoreDepth; varying vec2 vWaterPoint;\n' +
        shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvShoreDepth=shoreDepth; vWaterPoint=position.xz;',
      );
      shader.fragmentShader =
        'varying float vShoreDepth; varying vec2 vWaterPoint; uniform float waterTime; uniform vec3 deepWater; uniform vec3 shallowWater;\n' +
        shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        if(vShoreDepth<0.0) discard;
        float depthBlend=smoothstep(0.02,0.42,vShoreDepth);
        diffuseColor.rgb=mix(shallowWater,deepWater,depthBlend);
        float wave=0.5+0.5*sin(vWaterPoint.x*8.0+vWaterPoint.y*5.0-waterTime*1.4);
        float foam=(1.0-smoothstep(0.0,0.06,vShoreDepth))*smoothstep(0.35,0.9,wave)*0.22;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.38,0.48,0.46),foam);
      `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
        vec2 waterUv=vNormalMapUv;
        vec3 rippleA=texture2D(normalMap,waterUv+vec2(waterTime*0.012,waterTime*0.007)).xyz*2.0-1.0;
        vec3 rippleB=texture2D(normalMap,mat2(0.8,-0.6,0.6,0.8)*waterUv*1.7+vec2(-waterTime*0.008,waterTime*0.01)).xyz*2.0-1.0;
        vec3 ripple=normalize(vec3((rippleA.xy+rippleB.xy)*normalScale,1.0));
        normal=normalize(tbn*ripple);
      `,
      );
    };
    material.customProgramCacheKey = () => 'coastal-water-v1';
  }
  const water = new THREE.Mesh(waterGeometry(ground), material);
  water.name = 'coastal-water';
  water.receiveShadow = true;
  return water;
}
