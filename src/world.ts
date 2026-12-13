import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  type GameState,
  type Tile,
  type Unit,
  TERRAIN,
  WIDTH,
  HEIGHT,
  neighbors,
  reachable,
  rangedTargets,
  routeActive,
  tileAt,
  powerAt,
} from './engine';

const ROOT3 = Math.sqrt(3);
export function position(tile: Pick<Tile, 'q' | 'r'>) {
  return new THREE.Vector3(ROOT3 * (tile.q + tile.r / 2), 0, 1.5 * tile.r);
}
export function elevation(tile: Tile) {
  return tile.terrain === 'ocean'
    ? -0.09
    : tile.terrain === 'hills'
      ? 0.31
      : tile.terrain === 'mountain'
        ? 0.28
        : 0.16;
}
function seeded(id: number) {
  let value = (id + 51) * 7841;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

class GeometryBatch {
  groups = new Map<string, THREE.BufferGeometry[]>();
  add(
    geometry: THREE.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    scale: [number, number, number] = [1, 1, 1],
    rotation = 0,
  ) {
    geometry = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.deleteAttribute('uv');
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotation, 0)),
        new THREE.Vector3(...scale),
      ),
    );
    const list = this.groups.get(color) ?? [];
    list.push(geometry);
    this.groups.set(color, list);
  }
  finish(parent: THREE.Group) {
    for (const [color, geometries] of this.groups) {
      const merged = mergeGeometries(geometries, false);
      geometries.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(
        merged,
        new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }),
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.groups.clear();
  }
}
function clearGroup(group: THREE.Group) {
  group.traverse((object) => {
    if (
      object instanceof THREE.Mesh ||
      object instanceof THREE.LineSegments ||
      object instanceof THREE.Line
    ) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((m) => m.dispose());
    }
  });
  group.clear();
}
const hexGeometry = new THREE.CylinderGeometry(0.995, 0.995, 1, 6, 1);
const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const coneGeometry = new THREE.ConeGeometry(1, 1, 5);
const roundCone = new THREE.ConeGeometry(1, 1, 7);
const rockGeometry = new THREE.IcosahedronGeometry(1, 0);

export interface WorldCallbacks {
  select: (tile: number) => void;
  hover: (tile: number | null, x: number, y: number) => void;
  project: (world: World) => void;
}
export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.OrthographicCamera;
  controls: OrbitControls;
  terrainGroup = new THREE.Group();
  cityGroup = new THREE.Group();
  selectionGroup = new THREE.Group();
  borderGroup = new THREE.Group();
  waterDetails = new THREE.Group();
  routeGroup = new THREE.Group();
  state: GameState;
  callbacks: WorldCallbacks;
  selected: number | null = null;
  selectedUnit: Unit | undefined;
  hexGrid = true;
  destroyed = false;
  width = 1;
  height = 1;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private key = '';
  private clock = new THREE.Clock();
  private resizeObserver: ResizeObserver;
  private frame = 0;
  private moved = true;
  private lastFrame = 0;
  private container: HTMLElement;

  constructor(container: HTMLElement, state: GameState, callbacks: WorldCallbacks) {
    this.container = container;
    this.state = state;
    this.callbacks = callbacks;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
    this.renderer.setClearColor('#8eb0b0');
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Interactive world map. Drag to pan, scroll to zoom, or select a unit and a highlighted hex to move.',
    );
    this.renderer.domElement.setAttribute('tabindex', '0');
    container.append(this.renderer.domElement);
    this.camera = new THREE.OrthographicCamera(-20, 20, 12, -12, 0.1, 150);
    this.camera.position.set(28, 28, 33);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableRotate = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minZoom = 0.55;
    this.controls.maxZoom = 3.2;
    this.controls.screenSpacePanning = false;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.addEventListener('change', () => (this.moved = true));
    this.scene.add(new THREE.HemisphereLight('#f8f2dd', '#6c8b83', 1.8));
    const sunlight = new THREE.DirectionalLight('#fff1c9', 2.2);
    sunlight.position.set(-5, 28, 4);
    sunlight.target.position.set(17, 0, 13);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(2048, 2048);
    sunlight.shadow.camera.left = -37;
    sunlight.shadow.camera.right = 37;
    sunlight.shadow.camera.top = 30;
    sunlight.shadow.camera.bottom = -30;
    sunlight.shadow.bias = -0.001;
    sunlight.shadow.normalBias = 0.1;
    this.scene.add(sunlight, sunlight.target);
    this.scene.add(
      this.terrainGroup,
      this.cityGroup,
      this.selectionGroup,
      this.borderGroup,
      this.routeGroup,
      this.waterDetails,
    );
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(250, 250),
      new THREE.MeshStandardMaterial({ color: '#4e929c', roughness: 0.75, metalness: 0.15 }),
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(20, -0.32, 15);
    sea.receiveShadow = true;
    this.scene.add(sea);
    const down = { x: 0, y: 0 };
    container.addEventListener('pointerdown', (event) => {
      down.x = event.clientX;
      down.y = event.clientY;
    });
    container.addEventListener('pointerup', (event) => {
      if (event.button === 0 && Math.hypot(event.clientX - down.x, event.clientY - down.y) < 6) {
        const tile = this.pick(event.clientX, event.clientY);
        if (tile) callbacks.select(tile.id);
      }
    });
    container.addEventListener('pointermove', (event) => {
      const tile = this.pick(event.clientX, event.clientY);
      callbacks.hover(tile?.id ?? null, event.clientX, event.clientY);
    });
    container.addEventListener('pointerleave', () => callbacks.hover(null, 0, 0));
    container.addEventListener('contextmenu', (event) => event.preventDefault());
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.update(state);
    this.focus(state.cities[0].tile, true);
    this.animate();
  }
  resize() {
    this.width = this.container.clientWidth;
    this.height = this.container.clientHeight;
    const aspect = this.width / this.height;
    this.camera.left = -12 * aspect;
    this.camera.right = 12 * aspect;
    this.camera.top = 12;
    this.camera.bottom = -12;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
    this.moved = true;
  }
  focus(tileId: number, initial = false) {
    const center = position(this.state.tiles[tileId]);
    center.x += initial ? 1.5 : 0;
    center.z -= initial ? 0.8 : 0;
    const offset = initial
      ? new THREE.Vector3(8, 25, 19)
      : this.camera.position.clone().sub(this.controls.target);
    this.controls.target.copy(center);
    this.camera.position.copy(center).add(offset);
    this.controls.update();
    this.moved = true;
  }
  zoom(amount: number) {
    this.camera.zoom = THREE.MathUtils.clamp(this.camera.zoom * amount, 0.55, 3.2);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.moved = true;
  }
  rotate() {
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 3);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.moved = true;
  }
  project(tile: number, height = 0.7) {
    const p = position(this.state.tiles[tile]);
    p.y = elevation(this.state.tiles[tile]) + height;
    p.project(this.camera);
    return {
      x: ((p.x + 1) / 2) * this.width,
      y: ((-p.y + 1) / 2) * this.height,
      visible: p.z < 1 && p.x > -1.15 && p.x < 1.15 && p.y > -1.15 && p.y < 1.15,
    };
  }
  pick(x: number, y: number): Tile | undefined {
    const rect = this.container.getBoundingClientRect();
    this.pointer.set(
      ((x - rect.left) / this.width) * 2 - 1,
      (-(y - rect.top) / this.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.16), hit))
      return;
    const fq = (ROOT3 / 3) * hit.x - hit.z / 3,
      fr = (2 / 3) * hit.z;
    let q = Math.round(fq),
      r = Math.round(fr);
    const s = Math.round(-fq - fr);
    const dq = Math.abs(q - fq),
      dr = Math.abs(r - fr),
      ds = Math.abs(s + fq + fr);
    if (dq > dr && dq > ds) q = -r - s;
    else if (dr > ds) r = -q - s;
    return tileAt(this.state, q, r);
  }
  update(state: GameState) {
    this.state = state;
    const key =
      state.seed +
      ':' +
      state.tiles
        .map(
          (t) =>
            `${+t.revealed}${t.owner ?? 'n'}${t.improvement ?? ''}${t.district ?? ''}${t.independentId ?? ''}`,
        )
        .join('');
    if (key !== this.key) {
      this.key = key;
      this.buildTerrain();
      this.buildBorders();
    }
    this.buildCities();
    this.buildRoutes();
    this.setSelection(
      this.selected,
      this.selectedUnit ? state.units.find((u) => u.id === this.selectedUnit!.id) : undefined,
    );
    this.moved = true;
  }
  buildTerrain() {
    clearGroup(this.terrainGroup);
    clearGroup(this.waterDetails);
    const batch = new GeometryBatch();
    const lines: number[] = [];
    const wavePoints: number[] = [];
    for (const tile of this.state.tiles) {
      const p = position(tile);
      const rand = seeded(tile.id + this.state.seed);
      const y = elevation(tile);
      const color = tile.revealed ? TERRAIN[tile.terrain].color : '#83968c';
      const tint = new THREE.Color(color)
        .multiplyScalar(0.94 + Math.floor(rand() * 4) * 0.035)
        .getStyle();
      batch.add(hexGeometry, tint, p.x, (tile.revealed ? y : 0.12) - 0.21, p.z, [1, 0.42, 1]);
      if (!tile.revealed) {
        if (rand() > 0.68) batch.add(rockGeometry, '#8b9e92', p.x, 0.18, p.z, [0.64, 0.13, 0.6]);
        continue;
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3,
          b = ((i + 1) * Math.PI) / 3;
        lines.push(
          p.x + Math.sin(a),
          y + 0.005,
          p.z + Math.cos(a),
          p.x + Math.sin(b),
          y + 0.005,
          p.z + Math.cos(b),
        );
      }
      const hasCity = this.state.cities.some((c) => c.tile === tile.id);
      if (hasCity || powerAt(this.state, tile.id) || tile.district === 'urban') continue;
      if (tile.terrain === 'forest') {
        for (let i = 0; i < 5; i++) {
          const x = p.x + (rand() - 0.5) * 1.25,
            z = p.z + (rand() - 0.5) * 1.2,
            size = 0.7 + rand() * 0.4;
          batch.add(boxGeometry, '#6d6650', x, y + 0.18 * size, z, [0.08, 0.36 * size, 0.08]);
          const leaf = ['#395e4b', '#426c51', '#557751', '#668253'][Math.floor(rand() * 4)];
          batch.add(roundCone, leaf, x, y + 0.55 * size, z, [
            0.32 * size,
            0.83 * size,
            0.32 * size,
          ]);
          batch.add(roundCone, leaf, x, y + 0.83 * size, z, [0.23 * size, 0.6 * size, 0.23 * size]);
        }
      } else if (tile.terrain === 'mountain') {
        for (let i = 0; i < 2; i++) {
          const x = p.x + (i - 0.5) * 0.5,
            z = p.z + (rand() - 0.5) * 0.45,
            h = 1.2 + rand() * 1.2,
            rotation = rand() * 3;
          batch.add(
            coneGeometry,
            i === 0 ? '#92958a' : '#7d8a80',
            x,
            y + h / 2,
            z,
            [0.8, h, 0.76],
            rotation,
          );
          batch.add(coneGeometry, '#e6e8d9', x, y + h * 0.86, z, [0.23, h * 0.29, 0.22], rotation);
        }
      } else if (tile.terrain === 'hills') {
        batch.add(rockGeometry, '#a2aa82', p.x - 0.15, y + 0.11, p.z, [0.7, 0.42, 0.64]);
        batch.add(rockGeometry, '#929e78', p.x + 0.35, y + 0.06, p.z + 0.22, [0.43, 0.3, 0.4]);
      } else if (tile.terrain === 'ocean') {
        const coastal = neighbors(this.state, tile).some((t) => t.terrain !== 'ocean');
        if (coastal) {
          for (let i = 0; i < 2; i++) {
            const x = p.x + (rand() - 0.5) * 0.8,
              z = p.z + (rand() - 0.5) * 0.8;
            wavePoints.push(x - 0.3, y + 0.025, z, x + 0.25, y + 0.025, z);
          }
        }
      }
      if (tile.improvement === 'farm' || tile.resource === 'wheat') {
        for (let i = 0; i < 4; i++)
          batch.add(
            boxGeometry,
            i % 2 ? '#c8ab64' : '#d9c17b',
            p.x - 0.3 + i * 0.2,
            y + 0.03,
            p.z,
            [0.12, 0.08, 0.75],
            0.15,
          );
      }
      if (tile.improvement === 'mine' || tile.resource === 'iron' || tile.resource === 'gold') {
        for (let i = 0; i < 3; i++)
          batch.add(
            rockGeometry,
            tile.resource === 'gold' ? '#d6b55d' : '#727b75',
            p.x + (rand() - 0.5) * 0.7,
            y + 0.16,
            p.z + (rand() - 0.5) * 0.7,
            [0.2, 0.24, 0.23],
          );
      }
      if (tile.resource === 'deer') {
        batch.add(boxGeometry, '#ad946e', p.x + 0.3, y + 0.16, p.z, [0.18, 0.18, 0.3]);
        batch.add(boxGeometry, '#ad946e', p.x + 0.3, y + 0.31, p.z - 0.15, [0.09, 0.18, 0.1]);
      }
      if (tile.improvement === 'lumber') {
        for (let i = 0; i < 3; i++)
          batch.add(
            boxGeometry,
            '#9b7850',
            p.x - 0.25 + i * 0.17,
            y + 0.1,
            p.z + 0.3,
            [0.13, 0.13, 0.5],
          );
      }
      if (tile.improvement === 'fishery') {
        batch.add(boxGeometry, '#9f8961', p.x, y + 0.08, p.z, [0.7, 0.09, 0.16]);
        batch.add(boxGeometry, '#d7caa6', p.x + 0.16, y + 0.2, p.z + 0.25, [0.15, 0.22, 0.28]);
      }
    }
    batch.finish(this.terrainGroup);
    const grid = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.Float32BufferAttribute(lines, 3),
      ),
      new THREE.LineBasicMaterial({ color: '#405e53', transparent: true, opacity: 0.15 }),
    );
    grid.name = 'grid';
    grid.visible = this.hexGrid;
    this.terrainGroup.add(grid);
    this.waterDetails.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setAttribute(
          'position',
          new THREE.Float32BufferAttribute(wavePoints, 3),
        ),
        new THREE.LineBasicMaterial({ color: '#bee0d4', transparent: true, opacity: 0.5 }),
      ),
    );
    // Original river geometry follows a narrow channel through the starting valley.
    const riverTiles = [
      [9, 3],
      [9, 4],
      [10, 5],
      [9, 6],
      [10, 7],
      [10, 8],
      [10, 9],
      [9, 10],
      [9, 11],
      [8, 12],
      [8, 13],
    ];
    for (let i = 1; i < riverTiles.length; i++) {
      const [ac, ar] = riverTiles[i - 1],
        [bc, br] = riverTiles[i];
      const a = this.state.tiles[ar * WIDTH + ac],
        b = this.state.tiles[br * WIDTH + bc];
      if (!a.revealed || !b.revealed || a.terrain === 'mountain' || b.terrain === 'mountain')
        continue;
      const p1 = position(a),
        p2 = position(b);
      p1.y = elevation(a) + 0.04;
      p2.y = elevation(b) + 0.04;
      p1.x += 0.48;
      p2.x += 0.48;
      const mid = p1.clone().lerp(p2, 0.5);
      mid.x += 0.17;
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p1, mid, p2]), 8, 0.065, 4, false),
        new THREE.MeshBasicMaterial({ color: '#69afae' }),
      );
      this.terrainGroup.add(mesh);
    }
  }
  buildCities() {
    clearGroup(this.cityGroup);
    const batch = new GeometryBatch();
    for (const tile of this.state.tiles) {
      if (
        !tile.revealed ||
        tile.district !== 'urban' ||
        this.state.cities.some((c) => c.tile === tile.id)
      )
        continue;
      const p = position(tile),
        y = elevation(tile);
      batch.add(hexGeometry, '#b7b896', p.x, y + 0.025, p.z, [0.83, 0.05, 0.83]);
      for (const [i, building] of (tile.buildings ?? []).entries()) {
        const x = p.x + (i ? 0.3 : -0.3),
          tall = ['observatory', 'university', 'spaceport', 'factory'].includes(building);
        const h = tall ? 0.6 : 0.3;
        batch.add(boxGeometry, '#e6d9b9', x, y + h / 2 + 0.05, p.z, [0.43, h, 0.6]);
        batch.add(
          coneGeometry,
          building === 'factory' ? '#6d786b' : '#a87850',
          x,
          y + h + 0.14,
          p.z,
          [0.36, 0.22, 0.43],
          Math.PI / 4,
        );
        for (const dz of [-0.2, 0, 0.2])
          batch.add(boxGeometry, '#526f6c', x - 0.22, y + h * 0.6, p.z + dz, [0.01, 0.12, 0.08]);
      }
      if (tile.specialists)
        batch.add(rockGeometry, '#ddbe67', p.x, y + 0.15, p.z + 0.65, [0.09, 0.16, 0.09]);
    }
    for (const city of this.state.cities) {
      const tile = this.state.tiles[city.tile];
      if (!tile.revealed) continue;
      const p = position(tile);
      const y = elevation(tile);
      const rand = seeded(city.id);
      const accent = city.owner === 0 ? '#aa6847' : city.owner === 1 ? '#b78a58' : '#63867a';
      batch.add(hexGeometry, '#c5c09c', p.x, y + 0.025, p.z, [0.8, 0.05, 0.8]);
      const houses = (city.kind === 'town' ? 3 : 7) + Math.min(5, city.population);
      for (let i = 0; i < houses; i++) {
        const angle = (i / houses) * Math.PI * 2,
          radius = 0.47 + rand() * 0.13,
          x = p.x + Math.cos(angle) * radius,
          z = p.z + Math.sin(angle) * radius,
          h = 0.18 + rand() * 0.2;
        batch.add(
          boxGeometry,
          i % 2 ? '#ded5b6' : '#e9ddbc',
          x,
          y + h / 2 + 0.06,
          z,
          [0.21, h, 0.23],
          angle,
        );
        batch.add(
          new THREE.ConeGeometry(1, 1, 4),
          accent,
          x,
          y + h + 0.12,
          z,
          [0.18, 0.16, 0.19],
          angle + Math.PI / 4,
        );
      }
      batch.add(boxGeometry, '#e4dac0', p.x, y + 0.09, p.z, [0.65, 0.16, 0.5]);
      for (const dx of [-0.21, 0, 0.21])
        for (const dz of [-0.14, 0.14])
          batch.add(
            new THREE.CylinderGeometry(0.035, 0.045, 0.4, 6),
            '#f3e9cf',
            p.x + dx,
            y + 0.36,
            p.z + dz,
          );
      batch.add(
        new THREE.ConeGeometry(1, 1, 4),
        '#c4aa76',
        p.x,
        y + 0.63,
        p.z,
        [0.47, 0.24, 0.35],
        Math.PI / 4,
      );
      batch.add(boxGeometry, '#7d7356', p.x + 0.26, y + 0.75, p.z, [0.025, 0.8, 0.025]);
      batch.add(
        boxGeometry,
        this.state.players[city.owner].color,
        p.x + 0.38,
        y + 1.04,
        p.z,
        [0.23, 0.15, 0.02],
      );
      if (city.buildings.includes('walls')) {
        for (let i = 0; i < 6; i++) {
          const angle = (i * Math.PI) / 3;
          batch.add(
            boxGeometry,
            '#b9b394',
            p.x + Math.sin(angle) * 0.76,
            y + 0.16,
            p.z + Math.cos(angle) * 0.76,
            [0.8, 0.3, 0.07],
            angle,
          );
        }
      }
    }
    for (const power of this.state.independentPowers ?? []) {
      const tile = this.state.tiles[power.tile];
      if (!tile.revealed) continue;
      const p = position(tile),
        y = elevation(tile),
        accent = power.hostileTo.includes(0) ? '#b3775a' : '#639392';
      batch.add(hexGeometry, '#b8b79b', p.x, y + 0.025, p.z, [0.83, 0.05, 0.83]);
      for (let i = 0; i < 5; i++) {
        const angle = (i * Math.PI * 2) / 5,
          x = p.x + Math.sin(angle) * 0.5,
          z = p.z + Math.cos(angle) * 0.5;
        batch.add(boxGeometry, '#e5dab9', x, y + 0.19, z, [0.28, 0.33, 0.32], angle);
        batch.add(coneGeometry, accent, x, y + 0.43, z, [0.27, 0.25, 0.27], angle);
      }
      batch.add(boxGeometry, '#d5c8a5', p.x, y + 0.32, p.z, [0.24, 0.58, 0.24]);
      batch.add(boxGeometry, '#6b7061', p.x + 0.15, y + 0.67, p.z, [0.025, 0.68, 0.025]);
      batch.add(
        boxGeometry,
        power.suzerain === null ? accent : this.state.players[power.suzerain].color,
        p.x + 0.26,
        y + 0.92,
        p.z,
        [0.23, 0.14, 0.02],
      );
    }
    batch.finish(this.cityGroup);
  }
  buildRoutes() {
    clearGroup(this.routeGroup);
    for (const route of this.state.tradeRoutes ?? []) {
      const vertices: number[] = [];
      for (let i = 1; i < route.path.length; i++) {
        const from = this.state.tiles[route.path[i - 1]],
          to = this.state.tiles[route.path[i]];
        if (!from.revealed || !to.revealed) continue;
        const a = position(from),
          b = position(to);
        vertices.push(a.x, elevation(from) + 0.08, a.z, b.x, elevation(to) + 0.08, b.z);
      }
      const line = new THREE.LineSegments(
        new THREE.BufferGeometry().setAttribute(
          'position',
          new THREE.Float32BufferAttribute(vertices, 3),
        ),
        new THREE.LineDashedMaterial({
          color: routeActive(this.state, route)
            ? route.owner === 0
              ? '#f0d894'
              : '#c8b998'
            : '#ba7762',
          dashSize: 0.22,
          gapSize: 0.12,
          transparent: true,
          opacity: 0.9,
        }),
      );
      line.computeLineDistances();
      this.routeGroup.add(line);
    }
  }
  buildBorders() {
    clearGroup(this.borderGroup);
    for (const player of this.state.players) {
      const points: number[] = [];
      for (const tile of this.state.tiles)
        if (tile.owner === player.id && tile.revealed) {
          const p = position(tile),
            y = elevation(tile) + 0.045;
          for (let edge = 0; edge < 6; edge++) {
            const a = (edge * Math.PI) / 3,
              b = ((edge + 1) * Math.PI) / 3,
              middle = (a + b) / 2;
            const nx = p.x + Math.sin(middle) * ROOT3,
              nz = p.z + Math.cos(middle) * ROOT3;
            const adjacent = neighbors(this.state, tile).find(
              (t) => position(t).distanceTo(new THREE.Vector3(nx, 0, nz)) < 0.1,
            );
            if (adjacent?.owner === player.id) continue;
            points.push(
              p.x + Math.sin(a) * 0.98,
              y,
              p.z + Math.cos(a) * 0.98,
              p.x + Math.sin(b) * 0.98,
              y,
              p.z + Math.cos(b) * 0.98,
            );
          }
        }
      this.borderGroup.add(
        new THREE.LineSegments(
          new THREE.BufferGeometry().setAttribute(
            'position',
            new THREE.Float32BufferAttribute(points, 3),
          ),
          new THREE.LineBasicMaterial({ color: player.color, linewidth: 2 }),
        ),
      );
    }
  }
  setSelection(tile: number | null, unit?: Unit) {
    this.selected = tile;
    this.selectedUnit = unit;
    clearGroup(this.selectionGroup);
    if (unit?.owner === 0)
      for (const [id] of reachable(this.state, unit)) this.highlight(id, '#e0eacc', 0.16, false);
    if (unit?.owner === 0)
      for (const tile of rangedTargets(this.state, unit))
        this.highlight(tile.id, '#e58b67', 0.3, true);
    if (tile !== null && this.state.tiles[tile].revealed)
      this.highlight(tile, '#ffe7a1', 0.2, true);
    this.moved = true;
  }
  setPlacement(ids: number[]) {
    clearGroup(this.selectionGroup);
    for (const id of ids) this.highlight(id, '#f5e5a0', 0.32, true);
    this.moved = true;
  }
  highlight(id: number, color: string, opacity: number, outline: boolean) {
    const tile = this.state.tiles[id],
      p = position(tile),
      y = elevation(tile) + 0.025;
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
    );
    mesh.rotation.set(-Math.PI / 2, 0, Math.PI / 6);
    mesh.position.set(p.x, y, p.z);
    this.selectionGroup.add(mesh);
    if (outline) {
      const points = Array.from(
        { length: 7 },
        (_, i) =>
          new THREE.Vector3(
            p.x + Math.sin((i * Math.PI) / 3) * 0.96,
            y + 0.01,
            p.z + Math.cos((i * Math.PI) / 3) * 0.96,
          ),
      );
      this.selectionGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(points),
          new THREE.LineBasicMaterial({ color }),
        ),
      );
    }
  }
  toggleGrid() {
    this.hexGrid = !this.hexGrid;
    const grid = this.terrainGroup.getObjectByName('grid');
    if (grid) grid.visible = this.hexGrid;
    this.moved = true;
  }
  private animate = () => {
    if (this.destroyed) return;
    this.frame = requestAnimationFrame(this.animate);
    const now = this.clock.getElapsedTime();
    if (now - this.lastFrame < 1 / 40) return;
    this.lastFrame = now;
    this.controls.update();
    if (this.moved) {
      this.renderer.render(this.scene, this.camera);
      this.callbacks.project(this);
      this.moved = false;
    }
  };
  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
        object.geometry.dispose();
        const mats = Array.isArray(object.material) ? object.material : [object.material];
        mats.forEach((m) => m.dispose());
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
