import * as THREE from 'three';
import { ArtLibrary } from './rendering/art';
import { buildGround, buildLandscape } from './rendering/terrain';
import { buildSettlements, buildArmies } from './rendering/settlements';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  type GameState,
  type Tile,
  type Unit,
  neighbors,
  reachable,
  rangedTargets,
  routeActive,
  tileAt,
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
function clearGroup(group: THREE.Group) {
  group.traverse((object) => {
    if (
      object instanceof THREE.Mesh ||
      object instanceof THREE.LineSegments ||
      object instanceof THREE.Line
    ) {
      if (!object.geometry.userData.shared) object.geometry.dispose();
      if (object instanceof THREE.InstancedMesh) object.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((m) => {
        if (!m.userData.shared) m.dispose();
      });
    }
  });
  group.clear();
}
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
  hexGrid = false;
  art = new ArtLibrary(() => {
    this.moved = true;
  });
  artReady = false;
  unitGroup = new THREE.Group();
  destroyed = false;
  width = 1;
  height = 1;
  private sunlight!: THREE.DirectionalLight;
  private water!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private key = '';
  private cityKey = '';
  private unitKey = '';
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
    this.renderer.setClearColor('#8b9daa');
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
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
    this.controls.maxZoom = 8;
    this.controls.screenSpacePanning = false;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.addEventListener('change', () => (this.moved = true));
    this.scene.add(new THREE.HemisphereLight('#e7efff', '#6c6049', 1.65));
    const sunlight = new THREE.DirectionalLight('#ffe6ba', 2.8);
    this.sunlight = sunlight;
    sunlight.position.set(-12, 24, -9);
    sunlight.target.position.set(17, 0, 13);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(2048, 2048);
    sunlight.shadow.camera.left = -37;
    sunlight.shadow.camera.right = 37;
    sunlight.shadow.camera.top = 30;
    sunlight.shadow.camera.bottom = -30;
    sunlight.shadow.bias = -0.001;
    sunlight.shadow.normalBias = 0.025;
    sunlight.shadow.radius = 2;
    this.scene.add(sunlight, sunlight.target);
    this.scene.add(
      this.terrainGroup,
      this.cityGroup,
      this.unitGroup,
      this.selectionGroup,
      this.borderGroup,
      this.routeGroup,
      this.waterDetails,
    );
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(250, 250),
      new THREE.MeshStandardMaterial({ color: '#24526c', roughness: 0.38, metalness: 0.05 }),
    );
    this.water = sea;
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(20, -0.12, 15);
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
    this.renderer.domElement.dataset.artStatus = 'loading';
    const loading = document.createElement('div');
    loading.className = 'world-loading';
    loading.setAttribute('role', 'status');
    loading.textContent = 'Loading landscape…';
    container.append(loading);
    void this.art
      .load()
      .then(() => {
        if (this.destroyed) return;
        this.artReady = true;
        this.key = '';
        const waterNormal = this.art.texture(
          this.art.manifest!.terrain['water-normal'],
          false,
          true,
        );
        waterNormal.repeat.set(90, 90);
        this.water.material.normalMap = waterNormal;
        this.water.material.normalScale.set(0.4, 0.4);
        this.water.material.needsUpdate = true;
        this.update(this.state);
      })
      .catch((error) => {
        this.renderer.domElement.dataset.artStatus = 'error';
        loading.textContent = 'Artwork could not load. Reload the page to try again.';
        console.error('Could not load the local art pack.', error);
      });
  }
  resize() {
    const width = Math.max(1, this.container.clientWidth),
      height = Math.max(1, this.container.clientHeight);
    // Reassigning canvas dimensions clears its drawing buffer, even at the same size.
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;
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
      ? new THREE.Vector3(6, 22, 21)
      : this.camera.position.clone().sub(this.controls.target);
    this.controls.target.copy(center);
    this.camera.position.copy(center).add(offset);
    this.controls.update();
    this.moved = true;
  }
  zoom(amount: number) {
    this.camera.zoom = THREE.MathUtils.clamp(this.camera.zoom * amount, 0.55, 8);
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
    const cityKey = `${this.artReady}:${key}:${state.players.map((p) => p.civilization).join(',')}:${state.cities.map((c) => `${c.id},${c.tile},${c.owner},${c.population},${c.kind},${c.buildings.join('.')}`).join('|')}:${state.tiles
      .filter((t) => t.district === 'urban')
      .map((t) => `${t.id}:${t.buildings?.join('.')}`)
      .join('|')}`;
    if (cityKey !== this.cityKey) {
      this.cityKey = cityKey;
      this.buildCities();
    }
    const unitKey = `${this.artReady}:${state.seed}:${state.units.map((u) => `${u.id},${u.kind},${u.owner},${u.tile},${u.commanderId ?? ''},${state.tiles[u.tile].revealed},${state.tiles[u.tile].terrain}`).join('|')}`;
    if (unitKey !== this.unitKey) {
      this.unitKey = unitKey;
      this.buildUnits();
    }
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
    buildGround(this.state, this.art, this.terrainGroup, this.hexGrid);
    if (this.artReady) buildLandscape(this.state, this.art, this.terrainGroup);
  }
  buildCities() {
    clearGroup(this.cityGroup);
    if (this.artReady) buildSettlements(this.state, this.art, this.cityGroup);
  }
  buildUnits() {
    clearGroup(this.unitGroup);
    if (this.artReady)
      this.renderer.domElement.dataset.unitModels = JSON.stringify(
        buildArmies(this.state, this.art, this.unitGroup),
      );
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
  setCinematic(enabled: boolean) {
    this.selectionGroup.visible = !enabled;
    this.borderGroup.visible = !enabled;
    this.routeGroup.visible = !enabled;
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
      const sun = this.sunlight,
        span = 22 / this.camera.zoom + 5;
      sun.target.position.copy(this.controls.target);
      sun.position.copy(this.controls.target).add(new THREE.Vector3(-20, 30, -18));
      Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
      sun.shadow.camera.updateProjectionMatrix();
      this.renderer.render(this.scene, this.camera);
      this.renderer.domElement.dataset.renderSize = `${this.width}x${this.height}`;
      if (this.artReady) {
        this.renderer.domElement.dataset.artStatus = 'ready';
        this.container.querySelector('.world-loading')?.remove();
      }
      this.renderer.domElement.dataset.drawCalls = String(this.renderer.info.render.calls);
      this.renderer.domElement.dataset.triangles = String(this.renderer.info.render.triangles);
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
    this.art.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
