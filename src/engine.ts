export type Terrain = 'ocean' | 'grassland' | 'plains' | 'forest' | 'hills' | 'mountain' | 'desert';
export type UnitKind = 'scout' | 'warrior' | 'settler' | 'builder';
export type Building = 'granary' | 'library' | 'monument' | 'walls' | 'market' | 'observatory';
export type Product = UnitKind | Building;
export type Resource = 'wheat' | 'iron' | 'gold' | 'deer' | 'fish';
export interface Tile {
  id: number;
  q: number;
  r: number;
  terrain: Terrain;
  resource?: Resource;
  owner: number | null;
  revealed: boolean;
  improvement?: 'farm' | 'mine';
}
export interface Unit {
  id: number;
  owner: number;
  kind: UnitKind;
  tile: number;
  hp: number;
  moves: number;
  fortified: boolean;
}
export interface City {
  id: number;
  name: string;
  owner: number;
  tile: number;
  population: number;
  food: number;
  production: Product;
  progress: number;
  buildings: Building[];
  hp: number;
  capital: boolean;
}
export interface Player {
  id: number;
  name: string;
  leader: string;
  color: string;
  gold: number;
  culture: number;
  science: number;
  research: string | null;
  researchProgress: number;
  techs: string[];
}
export interface Relation {
  player: number;
  status: 'peace' | 'war';
  favor: number;
  trade: number;
  met: boolean;
}
export interface GameEvent {
  turn: number;
  text: string;
  type: 'info' | 'good' | 'war';
}
export interface GameState {
  version: 1;
  seed: number;
  rng: number;
  turn: number;
  tiles: Tile[];
  units: Unit[];
  cities: City[];
  players: Player[];
  relations: Relation[];
  events: GameEvent[];
  nextId: number;
  winner: number | null;
  victory: string | null;
}
export interface Yields {
  food: number;
  production: number;
  gold: number;
  science: number;
  culture: number;
}
export const WIDTH = 26;
export const HEIGHT = 20;
export const TURN_LIMIT = 120;
export const CULTURE_TARGET = 300;
export const DIRECTIONS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];
export const TERRAIN: Record<
  Terrain,
  { name: string; color: string; food: number; production: number; move: number; defense: number }
> = {
  ocean: { name: 'Coastal waters', color: '#4e919b', food: 1, production: 0, move: 2, defense: 0 },
  grassland: { name: 'Grassland', color: '#92aa72', food: 2, production: 0, move: 1, defense: 0 },
  plains: { name: 'Plains', color: '#b4b77e', food: 1, production: 1, move: 1, defense: 0 },
  forest: { name: 'Woodland', color: '#6d9368', food: 1, production: 2, move: 2, defense: 5 },
  hills: { name: 'Highlands', color: '#9caa80', food: 0, production: 2, move: 2, defense: 4 },
  mountain: { name: 'Mountains', color: '#9eaaa1', food: 0, production: 0, move: 99, defense: 0 },
  desert: { name: 'Desert', color: '#cfbf8a', food: 0, production: 1, move: 1, defense: 0 },
};
export const UNITS: Record<
  UnitKind,
  { name: string; cost: number; moves: number; strength: number; icon: string; description: string }
> = {
  scout: {
    name: 'Scout',
    cost: 20,
    moves: 3,
    strength: 10,
    icon: 'binoculars',
    description: 'Explore farther. Reveals three rings of terrain.',
  },
  warrior: {
    name: 'Warrior',
    cost: 30,
    moves: 2,
    strength: 24,
    icon: 'swords',
    description: 'Defend your borders and capture rival cities.',
  },
  settler: {
    name: 'Settler',
    cost: 55,
    moves: 2,
    strength: 0,
    icon: 'flag',
    description: 'Found a new city at least four hexes from any city.',
  },
  builder: {
    name: 'Builder',
    cost: 25,
    moves: 2,
    strength: 0,
    icon: 'hammer',
    description: 'Create one permanent farm or mine in your territory.',
  },
};
export const BUILDINGS: Record<
  Building,
  { name: string; cost: number; icon: string; description: string; tech?: string }
> = {
  granary: {
    name: 'Granary',
    cost: 35,
    icon: 'wheat',
    description: '+3 food each turn. Grow your city faster.',
    tech: 'pottery',
  },
  library: {
    name: 'Library',
    cost: 45,
    icon: 'book-open',
    description: '+4 science each turn.',
    tech: 'writing',
  },
  monument: { name: 'Monument', cost: 30, icon: 'landmark', description: '+3 culture each turn.' },
  walls: {
    name: 'City walls',
    cost: 40,
    icon: 'shield',
    description: '+12 defense when this city is attacked.',
    tech: 'masonry',
  },
  market: {
    name: 'Market',
    cost: 50,
    icon: 'store',
    description: '+6 gold each turn.',
    tech: 'currency',
  },
  observatory: {
    name: 'Great Observatory',
    cost: 120,
    icon: 'telescope',
    description: 'Complete this wonder to win a scientific victory.',
    tech: 'astronomy',
  },
};
export const TECHS = [
  {
    id: 'pottery',
    name: 'Pottery',
    cost: 22,
    icon: 'amphora',
    requires: [],
    description: 'Unlock Granaries. More food, more possibility.',
    era: 0,
  },
  {
    id: 'mining',
    name: 'Mining',
    cost: 25,
    icon: 'pickaxe',
    requires: [],
    description: 'Builders can improve hills with mines.',
    era: 0,
  },
  {
    id: 'writing',
    name: 'Writing',
    cost: 34,
    icon: 'feather',
    requires: ['pottery'],
    description: 'Unlock Libraries and +1 science per city.',
    era: 0,
  },
  {
    id: 'bronze',
    name: 'Bronze working',
    cost: 38,
    icon: 'swords',
    requires: ['mining'],
    description: 'All military units gain +6 strength.',
    era: 0,
  },
  {
    id: 'masonry',
    name: 'Masonry',
    cost: 35,
    icon: 'brick-wall',
    requires: ['mining'],
    description: 'Unlock City walls and +1 production per city.',
    era: 0,
  },
  {
    id: 'currency',
    name: 'Currency',
    cost: 60,
    icon: 'coins',
    requires: ['writing'],
    description: 'Unlock Markets and +2 gold per city.',
    era: 1,
  },
  {
    id: 'philosophy',
    name: 'Philosophy',
    cost: 65,
    icon: 'landmark',
    requires: ['writing'],
    description: '+2 culture per city every turn.',
    era: 1,
  },
  {
    id: 'engineering',
    name: 'Engineering',
    cost: 70,
    icon: 'cog',
    requires: ['masonry', 'bronze'],
    description: '+3 production in every city.',
    era: 1,
  },
  {
    id: 'navigation',
    name: 'Navigation',
    cost: 85,
    icon: 'ship',
    requires: ['currency'],
    description: 'All units can cross coastal waters.',
    era: 1,
  },
  {
    id: 'mathematics',
    name: 'Mathematics',
    cost: 90,
    icon: 'orbit',
    requires: ['philosophy'],
    description: '+3 science in every city.',
    era: 1,
  },
  {
    id: 'astronomy',
    name: 'Astronomy',
    cost: 140,
    icon: 'telescope',
    requires: ['mathematics', 'engineering'],
    description: 'Unlock the Great Observatory and scientific victory.',
    era: 2,
  },
  {
    id: 'humanism',
    name: 'Humanism',
    cost: 130,
    icon: 'sun',
    requires: ['philosophy', 'currency'],
    description: '+4 culture in every city.',
    era: 2,
  },
];

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
function random(state: GameState) {
  state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0;
  return state.rng / 4294967296;
}
export function tileAt(state: Pick<GameState, 'tiles'>, q: number, r: number) {
  const col = q + Math.floor(r / 2);
  return r >= 0 && r < HEIGHT && col >= 0 && col < WIDTH ? state.tiles[r * WIDTH + col] : undefined;
}
export function distance(a: Pick<Tile, 'q' | 'r'>, b: Pick<Tile, 'q' | 'r'>) {
  return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
}
export function neighbors(state: Pick<GameState, 'tiles'>, tile: Tile) {
  return DIRECTIONS.map(([q, r]) => tileAt(state, tile.q + q, tile.r + r)).filter(
    (t): t is Tile => !!t,
  );
}
export function productInfo(product: Product) {
  return product in UNITS ? UNITS[product as UnitKind] : BUILDINGS[product as Building];
}
export function isUnit(product: Product): product is UnitKind {
  return product in UNITS;
}
export function log(state: GameState, text: string, type: GameEvent['type'] = 'info') {
  state.events.unshift({ turn: state.turn, text, type });
  state.events = state.events.slice(0, 60);
}
export function era(player: Player) {
  return player.techs.length >= 9
    ? 'Age of Discovery'
    : player.techs.length >= 5
      ? 'Classical Age'
      : 'Age of Beginnings';
}
export function year(turn: number) {
  const value = -4000 + (turn - 1) * 50;
  return value < 0 ? `${Math.abs(value).toLocaleString()} BCE` : `${Math.max(1, value)} CE`;
}
export function addUnit(state: GameState, owner: number, kind: UnitKind, tile: number) {
  const unit: Unit = {
    id: state.nextId++,
    owner,
    kind,
    tile,
    hp: 100,
    moves: UNITS[kind].moves,
    fortified: false,
  };
  state.units.push(unit);
  return unit;
}
export function reveal(state: GameState, center: Tile, radius: number) {
  for (const tile of state.tiles) if (distance(center, tile) <= radius) tile.revealed = true;
  for (const relation of state.relations) {
    if (
      !relation.met &&
      state.cities.some((c) => c.owner === relation.player && state.tiles[c.tile].revealed)
    ) {
      relation.met = true;
      log(state, `You have encountered the ${state.players[relation.player].name}.`);
    }
  }
}
function claim(state: GameState, city: City, radius = 1) {
  for (const tile of state.tiles)
    if (tile.owner === null && distance(tile, state.tiles[city.tile]) <= radius)
      tile.owner = city.owner;
}
function addCity(state: GameState, owner: number, tile: number, capital = false) {
  const names = [
    ['Aurelia', 'Solara', 'Velora', 'Meridian', 'Elysia'],
    ['Qamar', 'Sahra', 'Namar', 'Zafir', 'Alma'],
    ['Verdantis', 'Evermere', 'Silva', 'Thornhaven', 'Arden'],
  ];
  const count = state.cities.filter((c) => c.owner === owner).length;
  const city: City = {
    id: state.nextId++,
    name: names[owner][count] ?? `Colony ${count + 1}`,
    owner,
    tile,
    population: capital ? 2 : 1,
    food: 0,
    production: 'monument',
    progress: 0,
    buildings: [],
    hp: 100,
    capital,
  };
  state.cities.push(city);
  claim(state, city);
  state.tiles[tile].owner = owner;
  if (owner === 0) reveal(state, state.tiles[tile], capital ? 8 : 3);
  return city;
}
export function newGame(seed = 73421): GameState {
  const rand = seeded(seed);
  const state: GameState = {
    version: 1,
    seed: seed >>> 0,
    rng: seed >>> 0,
    turn: 1,
    tiles: [],
    units: [],
    cities: [],
    nextId: 1,
    winner: null,
    victory: null,
    players: [
      {
        id: 0,
        name: 'Aurelian Republic',
        leader: 'You',
        color: '#dfba72',
        gold: 80,
        culture: 0,
        science: 0,
        research: 'pottery',
        researchProgress: 0,
        techs: [],
      },
      {
        id: 1,
        name: 'Saffron Dominion',
        leader: 'Emir Nasir',
        color: '#cb8978',
        gold: 80,
        culture: 0,
        science: 0,
        research: 'mining',
        researchProgress: 0,
        techs: [],
      },
      {
        id: 2,
        name: 'Verdant League',
        leader: 'Elder Elara',
        color: '#9bb9af',
        gold: 80,
        culture: 0,
        science: 0,
        research: 'pottery',
        researchProgress: 0,
        techs: [],
      },
    ],
    relations: [1, 2].map((player) => ({
      player,
      status: 'peace',
      favor: 10,
      trade: 0,
      met: false,
    })),
    events: [],
  };
  for (let r = 0; r < HEIGHT; r++)
    for (let col = 0; col < WIDTH; col++) {
      const q = col - Math.floor(r / 2);
      const west = Math.hypot((col - 8.3) / 8.8, (r - 9) / 8);
      const east = Math.hypot((col - 19) / 5.6, (r - 10.7) / 8.8);
      const coast =
        Math.min(west, east) + (rand() - 0.5) * 0.22 + Math.sin(r * 1.8 + col * 0.7) * 0.09;
      const v = rand();
      let terrain: Terrain =
        coast > 1
          ? 'ocean'
          : v < 0.12
            ? 'mountain'
            : v < 0.25
              ? 'hills'
              : v < 0.51
                ? 'forest'
                : v < 0.72
                  ? 'grassland'
                  : v < 0.91
                    ? 'plains'
                    : 'desert';
      if (col > 15 && r < 10 && terrain === 'grassland') terrain = 'desert';
      let resource: Resource | undefined;
      if (rand() < 0.19)
        resource =
          terrain === 'ocean'
            ? 'fish'
            : terrain === 'forest'
              ? 'deer'
              : terrain === 'hills'
                ? 'iron'
                : terrain === 'desert'
                  ? 'gold'
                  : terrain === 'mountain'
                    ? undefined
                    : 'wheat';
      state.tiles.push({
        id: r * WIDTH + col,
        q,
        r,
        terrain,
        resource,
        owner: null,
        revealed: false,
      });
    }
  const starts = [9 * WIDTH + 8, 6 * WIDTH + 19, 15 * WIDTH + 17];
  for (const [owner, id] of starts.entries()) {
    const tile = state.tiles[id];
    tile.terrain = 'grassland';
    tile.resource = undefined;
    for (const [i, near] of neighbors(state, tile).entries()) {
      near.terrain = ['grassland', 'plains', 'forest', 'grassland', 'hills', 'plains'][
        i
      ] as Terrain;
      near.resource = i === 0 ? 'wheat' : undefined;
    }
    addCity(state, owner, id, true);
    const scoutTile = tileAt(state, tile.q + 2, tile.r - 1)!;
    const warriorTile = tileAt(state, tile.q - 2, tile.r + 1)!;
    scoutTile.terrain = 'grassland';
    warriorTile.terrain = 'plains';
    addUnit(state, owner, 'scout', scoutTile.id);
    addUnit(state, owner, 'warrior', warriorTile.id);
  }
  log(state, 'Aurelia is founded. The first page of your history begins.', 'good');
  return state;
}
export function tileYields(tile: Tile): Pick<Yields, 'food' | 'production' | 'gold'> {
  return {
    food:
      TERRAIN[tile.terrain].food +
      (['wheat', 'deer', 'fish'].includes(tile.resource ?? '') ? 1 : 0) +
      (tile.improvement === 'farm' ? 2 : 0),
    production:
      TERRAIN[tile.terrain].production +
      (tile.resource === 'iron' ? 1 : 0) +
      (tile.improvement === 'mine' ? 2 : 0),
    gold: tile.resource === 'gold' ? 3 : 0,
  };
}
export function cityYields(state: GameState, city: City): Yields {
  const player = state.players[city.owner];
  const worked = state.tiles
    .filter(
      (t) =>
        t.owner === city.owner && t.id !== city.tile && distance(t, state.tiles[city.tile]) <= 2,
    )
    .sort((a, b) => {
      const ay = tileYields(a),
        by = tileYields(b);
      return by.food + by.production + by.gold - ay.food - ay.production - ay.gold;
    })
    .slice(0, city.population + 1);
  const yields: Yields = {
    food: 2,
    production: 3,
    gold: 3 + city.population,
    science: 2 + city.population,
    culture: 1,
  };
  for (const tile of worked) {
    const y = tileYields(tile);
    yields.food += y.food;
    yields.production += y.production;
    yields.gold += y.gold;
  }
  yields.food = Math.max(
    1,
    yields.food - city.population + (city.buildings.includes('granary') ? 3 : 0),
  );
  if (city.buildings.includes('library')) yields.science += 4;
  if (city.buildings.includes('monument')) yields.culture += 3;
  if (city.buildings.includes('market')) yields.gold += 6;
  if (player.techs.includes('writing')) yields.science++;
  if (player.techs.includes('mathematics')) yields.science += 3;
  if (player.techs.includes('masonry')) yields.production++;
  if (player.techs.includes('engineering')) yields.production += 3;
  if (player.techs.includes('currency')) yields.gold += 2;
  if (player.techs.includes('philosophy')) yields.culture += 2;
  if (player.techs.includes('humanism')) yields.culture += 4;
  return yields;
}
export function empireYields(state: GameState, owner = 0): Yields {
  const total: Yields = { food: 0, production: 0, gold: 0, science: 0, culture: 0 };
  for (const city of state.cities.filter((c) => c.owner === owner)) {
    const y = cityYields(state, city);
    for (const key of Object.keys(total) as (keyof Yields)[]) total[key] += y[key];
  }
  total.gold -= state.units.filter((u) => u.owner === owner).length;
  total.gold +=
    state.relations.filter(
      (r) => r.trade > 0 && r.status === 'peace' && (owner === 0 || r.player === owner),
    ).length * 3;
  return total;
}
export function availableTechs(player: Player) {
  return TECHS.filter(
    (t) => !player.techs.includes(t.id) && t.requires.every((r) => player.techs.includes(r)),
  );
}
export function availableProducts(state: GameState, city: City): Product[] {
  return [
    ...(Object.keys(UNITS) as UnitKind[]),
    ...(Object.keys(BUILDINGS) as Building[]).filter(
      (key) =>
        !city.buildings.includes(key) &&
        (!BUILDINGS[key].tech || state.players[city.owner].techs.includes(BUILDINGS[key].tech!)),
    ),
  ];
}
export function atWar(state: GameState, a: number, b: number) {
  if (a === b) return false;
  if (a !== 0 && b !== 0) return false;
  return state.relations.find((r) => r.player === (a === 0 ? b : a))?.status === 'war';
}
export function movementCost(state: GameState, unit: Unit, tile: Tile) {
  if (
    tile.terrain === 'mountain' ||
    (tile.terrain === 'ocean' && !state.players[unit.owner].techs.includes('navigation'))
  )
    return Infinity;
  const foreign =
    state.cities.find((c) => c.tile === tile.id && c.owner !== unit.owner) ??
    state.units.find((u) => u.tile === tile.id && u.owner !== unit.owner);
  if (foreign && (!atWar(state, unit.owner, foreign.owner) || UNITS[unit.kind].strength === 0))
    return Infinity;
  if (state.units.some((u) => u.tile === tile.id && u.owner === unit.owner && u.id !== unit.id))
    return Infinity;
  return TERRAIN[tile.terrain].move;
}
export function reachable(state: GameState, unit: Unit): Map<number, number> {
  const costs = new Map<number, number>([[unit.tile, 0]]);
  const queue = [unit.tile];
  while (queue.length) {
    const id = queue.shift()!;
    const tile = state.tiles[id];
    if (
      id !== unit.tile &&
      (state.units.some((u) => u.tile === id && u.owner !== unit.owner) ||
        state.cities.some((c) => c.tile === id && c.owner !== unit.owner))
    )
      continue;
    for (const next of neighbors(state, tile)) {
      if (unit.owner === 0 && !next.revealed) continue;
      const cost = costs.get(id)! + movementCost(state, unit, next);
      if (cost <= unit.moves && cost < (costs.get(next.id) ?? Infinity)) {
        costs.set(next.id, cost);
        queue.push(next.id);
      }
    }
  }
  costs.delete(unit.tile);
  return costs;
}
export function strength(state: GameState, unit: Unit, defending = false) {
  return (
    UNITS[unit.kind].strength +
    (state.players[unit.owner].techs.includes('bronze') ? 6 : 0) +
    (defending ? TERRAIN[state.tiles[unit.tile].terrain].defense + (unit.fortified ? 5 : 0) : 0)
  );
}
export function moveUnit(state: GameState, id: number, target: number): string | null {
  if (state.winner !== null) return 'This game has ended. Start a new world to play again.';
  const unit = state.units.find((u) => u.id === id);
  if (!unit) return 'Unit not found.';
  const cost = reachable(state, unit).get(target);
  if (cost === undefined) return 'That hex is out of reach or blocked.';
  unit.fortified = false;
  const enemy = state.units.find((u) => u.tile === target && u.owner !== unit.owner);
  const city = state.cities.find((c) => c.tile === target && c.owner !== unit.owner);
  if (enemy || city) {
    const attack = strength(state, unit),
      defense = enemy
        ? strength(state, enemy, true)
        : 20 + (city!.buildings.includes('walls') ? 12 : 0);
    const dealt = Math.max(15, Math.round(32 + (attack - defense) * 1.3));
    const received =
      enemy && UNITS[enemy.kind].strength === 0
        ? 0
        : Math.max(10, Math.round(22 + (defense - attack) * 0.8));
    const defender = enemy ?? city!;
    defender.hp -= dealt;
    unit.hp -= received;
    unit.moves = 0;
    if (unit.owner === 0 || defender.owner === 0)
      log(
        state,
        `${UNITS[unit.kind].name} attacks ${enemy ? UNITS[enemy.kind].name : city!.name}: ${dealt} damage dealt, ${received} received.`,
        'war',
      );
    if (unit.hp <= 0) state.units = state.units.filter((u) => u.id !== unit.id);
    if (enemy && enemy.hp <= 0) state.units = state.units.filter((u) => u.id !== enemy.id);
    if (city && !enemy && city.hp <= 0 && unit.hp > 0) {
      const previous = city.owner;
      city.owner = unit.owner;
      city.hp = 60;
      city.progress = 0;
      city.production = 'warrior';
      for (const tile of state.tiles)
        if (
          tile.owner === previous &&
          distance(tile, state.tiles[city.tile]) <= 2 &&
          !state.cities.some(
            (c) =>
              c.id !== city.id && c.owner === previous && distance(tile, state.tiles[c.tile]) <= 1,
          )
        )
          tile.owner = unit.owner;
      claim(state, city);
      log(state, `${city.name} has been captured by the ${state.players[unit.owner].name}!`, 'war');
    } else if (city && city.hp <= 0) city.hp = 1;
    if (
      unit.hp > 0 &&
      !state.units.some((u) => u.tile === target && u.owner !== unit.owner) &&
      !state.cities.some((c) => c.tile === target && c.owner !== unit.owner)
    )
      unit.tile = target;
  } else {
    unit.tile = target;
    unit.moves -= cost;
  }
  if (unit.owner === 0) reveal(state, state.tiles[unit.tile], unit.kind === 'scout' ? 3 : 2);
  checkVictory(state);
  return null;
}
export function canSettle(state: GameState, unit: Unit) {
  const tile = state.tiles[unit.tile];
  return (
    unit.kind === 'settler' &&
    unit.moves > 0 &&
    !['ocean', 'mountain'].includes(tile.terrain) &&
    (tile.owner === null || tile.owner === unit.owner) &&
    state.cities.every((c) => distance(tile, state.tiles[c.tile]) >= 4)
  );
}
export function settle(state: GameState, id: number): string | null {
  if (state.winner !== null) return 'This game has ended.';
  const unit = state.units.find((u) => u.id === id);
  if (!unit || !canSettle(state, unit))
    return 'Find unclaimed land at least four hexes from every city, with movement remaining.';
  const city = addCity(state, unit.owner, unit.tile);
  state.units = state.units.filter((u) => u.id !== id);
  if (unit.owner === 0) log(state, `${city.name} is founded. Your empire grows.`, 'good');
  return null;
}
export function improve(state: GameState, id: number): string | null {
  if (state.winner !== null) return 'This game has ended.';
  const unit = state.units.find((u) => u.id === id);
  if (!unit || unit.kind !== 'builder' || unit.moves < 1)
    return 'A builder with movement remaining is required.';
  const tile = state.tiles[unit.tile];
  if (
    tile.owner !== unit.owner ||
    tile.improvement ||
    ['ocean', 'mountain'].includes(tile.terrain) ||
    state.cities.some((c) => c.tile === tile.id)
  )
    return 'Choose an unimproved land hex in your territory, outside a city.';
  if (tile.terrain === 'hills' && !state.players[unit.owner].techs.includes('mining'))
    return 'Research Mining before constructing a mine.';
  tile.improvement = tile.terrain === 'hills' ? 'mine' : 'farm';
  state.units = state.units.filter((u) => u.id !== id);
  if (unit.owner === 0) log(state, `A new ${tile.improvement} strengthens your economy.`, 'good');
  return null;
}
export function setProduction(state: GameState, cityId: number, product: Product): string | null {
  const city = state.cities.find((c) => c.id === cityId && c.owner === 0);
  if (state.winner !== null) return 'This game has ended.';
  if (!city || !availableProducts(state, city).includes(product))
    return 'This project is not available.';
  if (city.production !== product) {
    city.production = product;
    city.progress = 0;
  }
  return null;
}
export function setResearch(state: GameState, id: string): string | null {
  if (state.winner !== null) return 'This game has ended.';
  const player = state.players[0];
  if (!availableTechs(player).some((t) => t.id === id)) return 'Complete the prerequisites first.';
  if (player.research !== id) {
    player.research = id;
    player.researchProgress = 0;
  }
  return null;
}
export function fortify(state: GameState, id: number): string | null {
  const unit = state.units.find((u) => u.id === id && u.owner === 0);
  if (!unit || state.winner !== null) return 'Unit unavailable.';
  unit.fortified = true;
  unit.moves = 0;
  return null;
}
export function diplomacy(
  state: GameState,
  playerId: number,
  action: 'trade' | 'gift' | 'war' | 'peace',
): string | null {
  if (state.winner !== null) return 'This game has ended.';
  const relation = state.relations.find((r) => r.player === playerId);
  if (!relation?.met) return 'Explore the world to meet this civilization.';
  const player = state.players[0];
  if (action === 'war') {
    if (relation.status === 'war') return 'You are already at war.';
    relation.status = 'war';
    relation.favor = -60;
    relation.trade = 0;
    log(state, `War declared on the ${state.players[playerId].name}.`, 'war');
  }
  if (action === 'peace') {
    if (relation.status !== 'war') return 'You are already at peace.';
    if (player.gold < 60) return 'A peace accord requires 60 gold.';
    player.gold -= 60;
    relation.status = 'peace';
    relation.favor = -10;
    log(state, `Peace is restored with the ${state.players[playerId].name}.`, 'good');
  }
  if (action === 'gift') {
    if (relation.status !== 'peace') return 'Make peace before sending a gift.';
    if (player.gold < 25) return 'You need 25 gold.';
    player.gold -= 25;
    relation.favor = Math.min(100, relation.favor + 25);
    log(state, `Your gift is welcomed by ${state.players[playerId].leader}.`, 'good');
  }
  if (action === 'trade') {
    if (relation.status === 'war') return 'Make peace before trading.';
    if (relation.trade > 0) return 'A trade agreement is already active.';
    if (player.gold < 30) return 'A trade agreement requires 30 gold.';
    player.gold -= 30;
    relation.trade = 15;
    relation.favor += 10;
    log(state, `Trade established: +3 gold per turn for 15 turns.`, 'good');
  }
  return null;
}
function chooseAIProduction(state: GameState, city: City): Product {
  const choices = availableProducts(state, city);
  const units = state.units.filter((u) => u.owner === city.owner);
  if (choices.includes('observatory')) return 'observatory';
  if (
    state.cities.filter((c) => c.owner === city.owner).length < 3 &&
    !units.some((u) => u.kind === 'settler') &&
    state.turn > 8
  )
    return 'settler';
  if (choices.includes('library')) return 'library';
  if (choices.includes('monument')) return 'monument';
  if (units.filter((u) => u.kind === 'warrior').length < 4) return 'warrior';
  if (choices.includes('market')) return 'market';
  if (choices.includes('granary')) return 'granary';
  return 'warrior';
}
function aiTurn(state: GameState, owner: number) {
  const player = state.players[owner];
  if (!player.research) {
    const techs = availableTechs(player);
    player.research = techs[Math.floor(random(state) * techs.length)]?.id ?? null;
  }
  const relation = state.relations.find((r) => r.player === owner)!;
  if (
    relation.met &&
    relation.status === 'peace' &&
    relation.favor < 0 &&
    state.turn > 25 &&
    random(state) < 0.04
  ) {
    relation.status = 'war';
    relation.trade = 0;
    log(state, `${player.name} has declared war!`, 'war');
  }
  for (const unit of [...state.units.filter((u) => u.owner === owner)]) {
    if (unit.kind === 'settler' && canSettle(state, unit)) {
      settle(state, unit.id);
      continue;
    }
    if (unit.hp < 40) {
      unit.fortified = true;
      unit.moves = 0;
      continue;
    }
    const options = [...reachable(state, unit).keys()];
    if (!options.length) continue;
    let target: Tile | undefined;
    if (unit.kind === 'settler')
      target = state.tiles
        .filter(
          (t) =>
            t.owner === null &&
            !['mountain', 'ocean'].includes(t.terrain) &&
            state.cities.every((c) => distance(t, state.tiles[c.tile]) >= 4),
        )
        .sort(
          (a, b) => distance(a, state.tiles[unit.tile]) - distance(b, state.tiles[unit.tile]),
        )[0];
    else if (relation.status === 'war' && unit.kind === 'warrior')
      target = state.cities
        .filter((c) => c.owner === 0)
        .sort(
          (a, b) =>
            distance(state.tiles[a.tile], state.tiles[unit.tile]) -
            distance(state.tiles[b.tile], state.tiles[unit.tile]),
        )
        .map((c) => state.tiles[c.tile])[0];
    if (target)
      options.sort((a, b) => distance(state.tiles[a], target!) - distance(state.tiles[b], target!));
    const chosen = target ? options[0] : options[Math.floor(random(state) * options.length)];
    moveUnit(state, unit.id, chosen);
    if (unit.kind === 'settler' && canSettle(state, unit)) settle(state, unit.id);
  }
}
export function score(state: GameState, owner: number) {
  return (
    state.cities
      .filter((c) => c.owner === owner)
      .reduce((n, c) => n + 25 + c.population * 5 + c.buildings.length * 5, 0) +
    state.players[owner].techs.length * 10 +
    Math.floor(state.players[owner].culture / 5)
  );
}
export function checkVictory(state: GameState) {
  if (state.winner !== null) return;
  for (const player of state.players) {
    const cities = state.cities.filter((c) => c.owner === player.id);
    if (cities.some((c) => c.buildings.includes('observatory'))) {
      state.winner = player.id;
      state.victory = 'Scientific';
    } else if (cities.length && player.culture >= CULTURE_TARGET) {
      state.winner = player.id;
      state.victory = 'Cultural';
    } else if (cities.filter((c) => c.capital).length === 3) {
      state.winner = player.id;
      state.victory = 'Domination';
    }
    if (state.winner !== null) break;
  }
  if (state.winner === null && state.cities.every((c) => c.owner !== 0)) {
    state.winner = [...state.players]
      .slice(1)
      .sort((a, b) => score(state, b.id) - score(state, a.id))[0].id;
    state.victory = 'Conquest';
  }
  if (state.winner === null && state.turn >= TURN_LIMIT) {
    state.winner = [...state.players].sort((a, b) => score(state, b.id) - score(state, a.id))[0].id;
    state.victory = 'Score';
  }
  if (state.winner !== null)
    log(
      state,
      `${state.players[state.winner].name} achieves a ${state.victory!.toLowerCase()} victory!`,
      'good',
    );
}
export function endTurn(state: GameState): void {
  if (state.winner !== null) return;
  for (const player of state.players) {
    const income = empireYields(state, player.id);
    player.gold = Math.max(0, player.gold + income.gold);
    player.culture += income.culture;
    player.science += income.science;
    if (player.research) {
      player.researchProgress += income.science;
      const tech = TECHS.find((t) => t.id === player.research)!;
      if (player.researchProgress >= tech.cost) {
        player.techs.push(tech.id);
        player.research = null;
        player.researchProgress = 0;
        if (player.id === 0) log(state, `${tech.name} discovered. ${tech.description}`, 'good');
      }
    }
  }
  for (const city of [...state.cities]) {
    const income = cityYields(state, city);
    city.food += income.food;
    city.progress += income.production;
    city.hp = Math.min(100, city.hp + 5);
    const threshold = 14 + city.population * 8;
    if (city.food >= threshold) {
      city.food -= threshold;
      city.population++;
      claim(state, city, 2);
      if (city.owner === 0)
        log(state, `${city.name} has grown to ${city.population} citizens.`, 'good');
    }
    const product = productInfo(city.production);
    if (city.progress >= product.cost) {
      let completed = true;
      if (isUnit(city.production)) {
        const spawn = [state.tiles[city.tile], ...neighbors(state, state.tiles[city.tile])].find(
          (t) =>
            !['mountain', 'ocean'].includes(t.terrain) &&
            !state.units.some((u) => u.tile === t.id) &&
            !state.cities.some((c) => c.tile === t.id && c.owner !== city.owner),
        );
        if (spawn) addUnit(state, city.owner, city.production, spawn.id);
        else {
          completed = false;
          city.progress = product.cost;
        }
      } else city.buildings.push(city.production);
      if (completed) {
        if (city.owner === 0) log(state, `${city.name} completed ${product.name}.`, 'good');
        city.progress = Math.max(0, city.progress - product.cost);
        city.production = city.owner === 0 ? 'warrior' : chooseAIProduction(state, city);
      }
    }
  }
  for (const unit of state.units) {
    if (unit.fortified || unit.moves === UNITS[unit.kind].moves)
      unit.hp = Math.min(100, unit.hp + (unit.fortified ? 18 : 10));
    unit.moves = UNITS[unit.kind].moves;
  }
  for (const relation of state.relations) if (relation.trade > 0) relation.trade--;
  for (const player of state.players.slice(1))
    if (state.cities.some((c) => c.owner === player.id)) aiTurn(state, player.id);
  state.turn++;
  for (const unit of state.units.filter((u) => u.owner === 0))
    reveal(state, state.tiles[unit.tile], unit.kind === 'scout' ? 3 : 2);
  checkVictory(state);
}

export const SAVE_KEY = 'empires-of-earth-save-v1';
export function serialize(state: GameState) {
  return JSON.stringify(state);
}
export function deserialize(text: string): GameState {
  const s = JSON.parse(text) as GameState;
  const integer = (n: unknown) => Number.isSafeInteger(n);
  if (
    !s ||
    s.version !== 1 ||
    !integer(s.seed) ||
    !integer(s.rng) ||
    !integer(s.turn) ||
    s.turn < 1 ||
    s.turn > TURN_LIMIT ||
    !integer(s.nextId) ||
    !Array.isArray(s.tiles) ||
    s.tiles.length !== WIDTH * HEIGHT ||
    !Array.isArray(s.players) ||
    s.players.length !== 3 ||
    !Array.isArray(s.units) ||
    !Array.isArray(s.cities) ||
    !Array.isArray(s.events) ||
    !Array.isArray(s.relations) ||
    s.relations.length !== 2
  )
    throw new Error('This is not a compatible Empires of Earth save.');
  const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 1e9;
  const owner = (n: unknown) => integer(n) && Number(n) >= 0 && Number(n) < 3;
  const tileId = (n: unknown) => integer(n) && Number(n) >= 0 && Number(n) < WIDTH * HEIGHT;
  if (
    s.tiles.some(
      (t, i) =>
        !t ||
        t.id !== i ||
        t.r !== Math.floor(i / WIDTH) ||
        t.q !== (i % WIDTH) - Math.floor(t.r / 2) ||
        !Object.hasOwn(TERRAIN, t.terrain) ||
        typeof t.revealed !== 'boolean' ||
        !(t.owner === null || owner(t.owner)) ||
        (t.resource !== undefined &&
          !['wheat', 'iron', 'gold', 'deer', 'fish'].includes(t.resource)) ||
        (t.improvement !== undefined && !['farm', 'mine'].includes(t.improvement)),
    )
  )
    throw new Error('The world data in this save is invalid.');
  if (
    s.players.some(
      (p, i) =>
        !p ||
        p.id !== i ||
        typeof p.name !== 'string' ||
        typeof p.leader !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(p.color) ||
        ![p.gold, p.culture, p.science, p.researchProgress].every(finite) ||
        !Array.isArray(p.techs) ||
        p.techs.some((t) => !TECHS.some((tech) => tech.id === t)) ||
        new Set(p.techs).size !== p.techs.length ||
        !(
          p.research === null ||
          TECHS.some(
            (t) =>
              t.id === p.research &&
              !p.techs.includes(t.id) &&
              t.requires.every((r) => p.techs.includes(r)),
          )
        ),
    )
  )
    throw new Error('The civilization data in this save is invalid.');
  if (
    s.units.some(
      (u) =>
        !u ||
        !integer(u.id) ||
        !owner(u.owner) ||
        !Object.hasOwn(UNITS, u.kind) ||
        !tileId(u.tile) ||
        !finite(u.hp) ||
        u.hp === 0 ||
        u.hp > 100 ||
        !finite(u.moves) ||
        u.moves > UNITS[u.kind].moves ||
        typeof u.fortified !== 'boolean',
    )
  )
    throw new Error('The unit data in this save is invalid.');
  if (
    s.cities.some(
      (c) =>
        !c ||
        !integer(c.id) ||
        !owner(c.owner) ||
        !tileId(c.tile) ||
        typeof c.name !== 'string' ||
        c.name.length > 80 ||
        !integer(c.population) ||
        c.population < 1 ||
        ![c.food, c.progress, c.hp].every(finite) ||
        c.hp > 100 ||
        !(Object.hasOwn(UNITS, c.production) || Object.hasOwn(BUILDINGS, c.production)) ||
        !Array.isArray(c.buildings) ||
        c.buildings.some((b) => !Object.hasOwn(BUILDINGS, b)) ||
        new Set(c.buildings).size !== c.buildings.length ||
        typeof c.capital !== 'boolean',
    )
  )
    throw new Error('The city data in this save is invalid.');
  if (
    s.relations.some(
      (r, i) =>
        !r ||
        r.player !== i + 1 ||
        !['war', 'peace'].includes(r.status) ||
        !Number.isFinite(r.favor) ||
        !finite(r.trade) ||
        typeof r.met !== 'boolean',
    ) ||
    s.events.some(
      (e) =>
        !e ||
        !integer(e.turn) ||
        typeof e.text !== 'string' ||
        e.text.length > 1000 ||
        !['info', 'good', 'war'].includes(e.type),
    ) ||
    !(s.winner === null || owner(s.winner)) ||
    !(
      s.victory === null ||
      ['Scientific', 'Cultural', 'Domination', 'Conquest', 'Score'].includes(s.victory)
    )
  )
    throw new Error('The history in this save is invalid.');
  const ids = [...s.units, ...s.cities].map((x) => x.id);
  if (
    new Set(ids).size !== ids.length ||
    ids.some((id) => id >= s.nextId) ||
    new Set(s.units.map((u) => u.tile)).size !== s.units.length ||
    new Set(s.cities.map((c) => c.tile)).size !== s.cities.length
  )
    throw new Error('This save contains conflicting entities.');
  if ((s.winner === null) !== (s.victory === null))
    throw new Error('This save has an incomplete victory result.');
  return s;
}
