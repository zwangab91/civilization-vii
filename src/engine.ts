import {
  WIDTH,
  HEIGHT,
  TURN_LIMIT,
  CULTURE_TARGET,
  TERRAIN,
  UNITS,
  BUILDINGS,
  TECHS,
  type Terrain,
  type UnitKind,
  type Building,
  type Product,
  type Resource,
  type Tile,
  type Unit,
  type City,
  type Player,
  type GameState,
  type GameEvent,
  type Yields,
} from './catalog';
import { tileAt, distance, neighbors } from './hex';
import { appearance, recordTravel, recordBattle } from './presentation';
import {
  initializeSettlement,
  tileYields,
  cityYields,
  buildingSites,
  placeBuilding,
  allocateGrowth,
  growthSites,
  specialistSites,
  promoteTown,
  promotionCost,
  setTownFocus,
  availableResources,
  assignResource,
  resourceSlots,
  cleanResourceAssignments,
  tickHappiness,
} from './settlements';
import { AGES } from './catalog';
import { upgradeLegacySave, validateCampaign } from './migrations';
import {
  LEADERS,
  CIVILIZATIONS,
  CIVICS,
  POLICIES,
  availableCivics,
  chooseCivic,
  choosePolicy,
  policySlots,
  advanceCivics,
  governanceStrength,
  settlementLimit,
  tickAge,
  transitionAge,
} from './governance';
export * from './catalog';
export * from './hex';
export * from './settlements';
export * from './governance';
export * from './warfare';
export * from './diplomaticSystems';
export * from './trade';
export * from './independents';
import {
  initializeIndependents,
  discoverIndependents,
  independentYields,
  powerAt,
  damageIndependent,
  tickIndependents,
  independentAction,
  incorporationError,
  levyError,
  removeIndependent,
  independentEvent,
  independentCivilizationName,
} from './independents';
import {
  hasAgreement,
  proposeAgreement,
  influenceAction,
  diplomacyYields,
  tickDiplomacy,
} from './diplomaticSystems';
import {
  tradeYields,
  tickTrade,
  cleanTradeRoutes,
  merchantDestinations,
  merchantOrigin,
  establishTradeRoute,
  tradePath,
  tradeCapacity,
} from './trade';
import {
  atWar,
  deployed,
  naval,
  canMelee,
  unitMoves,
  strength,
  combatPreview,
  rangedAttack,
  rangedTargets,
  awardCommanderExperience,
  removeUnit,
  packableUnits,
  packUnit,
  packedUnits,
  deployUnit,
  deploymentSites,
  promoteCommander,
  COMMANDER_PROMOTIONS,
} from './warfare';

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
  return AGES[player.age] + ' Age';
}
export function year(turn: number) {
  const elapsed = turn - 1;
  const value = Math.round(
    elapsed <= 65
      ? -4000 + elapsed * (4500 / 65)
      : elapsed <= 130
        ? 500 + (elapsed - 65) * (1250 / 65)
        : 1750 + (elapsed - 130) * (300 / 80),
  );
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
  discoverIndependents(state);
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
    if (
      tile.owner === null &&
      tile.independentId === undefined &&
      distance(tile, state.tiles[city.tile]) <= radius
    ) {
      tile.owner = city.owner;
      tile.settlementId = city.id;
    }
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
    kind: capital ? 'city' : 'town',
    focus: 'growth',
    pendingGrowth: 0,
    projectTile: null,
    projectProgress: {},
    celebrationProgress: 0,
    celebrationTurns: 0,
  };
  state.cities.push(city);
  claim(state, city);
  state.tiles[tile].owner = owner;
  initializeSettlement(state, city);
  if (owner === 0) reveal(state, state.tiles[tile], capital ? 8 : 3);
  return city;
}
export function newGame(
  seed = 73421,
  options: { leaderId?: string; civilization?: string } = {},
): GameState {
  const rand = seeded(seed);
  const state: GameState = {
    version: 2,
    age: 0,
    ageTurn: 0,
    ageProgress: 0,
    transition: null,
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
        age: 0,
        civilization: 'aurelia',
        leaderId: 'lyra',
        civic: 'chiefdom',
        civicProgress: 0,
        civics: [],
        policies: [],
        influence: 25,
        resourceAssignments: {},
        legacies: [],
        legacyPoints: 0,
        legacyBonuses: [],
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
        age: 0,
        civilization: 'saffron',
        leaderId: 'nasir',
        civic: 'chiefdom',
        civicProgress: 0,
        civics: [],
        policies: [],
        influence: 25,
        resourceAssignments: {},
        legacies: [],
        legacyPoints: 0,
        legacyBonuses: [],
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
        age: 0,
        civilization: 'verdant',
        leaderId: 'elara',
        civic: 'chiefdom',
        civicProgress: 0,
        civics: [],
        policies: [],
        influence: 25,
        resourceAssignments: {},
        legacies: [],
        legacyPoints: 0,
        legacyBonuses: [],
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
  const leader = LEADERS.find((l) => l.id === options.leaderId) ?? LEADERS[0];
  const humanCiv =
    CIVILIZATIONS.find((c) => c.id === options.civilization && c.age === 0) ?? CIVILIZATIONS[0];
  state.players[0].leaderId = leader.id;
  state.players[0].leader = leader.name;
  state.players[0].civilization = humanCiv.id;
  state.players[0].name = humanCiv.name;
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
  initializeIndependents(state);
  log(state, 'Aurelia is founded. The first page of your history begins.', 'good');
  return state;
}
export function empireYields(state: GameState, owner = 0): Yields {
  const total: Yields = { food: 0, production: 0, gold: 0, science: 0, culture: 0 };
  for (const city of state.cities.filter((c) => c.owner === owner)) {
    const y = cityYields(state, city);
    for (const key of Object.keys(total) as (keyof Yields)[]) total[key] += y[key];
  }
  const diplomacyIncome = diplomacyYields(state, owner),
    tradeIncome = tradeYields(state, owner),
    independentIncome = independentYields(state, owner);
  for (const key of Object.keys(total) as (keyof Yields)[])
    total[key] += diplomacyIncome[key] + tradeIncome[key] + independentIncome[key];
  total.gold -= state.units.filter((u) => u.owner === owner).length;
  total.gold +=
    state.relations.filter(
      (r) => r.trade > 0 && r.status === 'peace' && (owner === 0 || r.player === owner),
    ).length * 3;
  return total;
}
export function availableTechs(player: Player) {
  return TECHS.filter(
    (t) =>
      t.era <= player.age &&
      !player.techs.includes(t.id) &&
      t.requires.every((r) => player.techs.includes(r)),
  );
}
export function availableProducts(state: GameState, city: City): Product[] {
  return [
    ...(Object.keys(UNITS) as UnitKind[]).filter(
      (key) =>
        key !== 'builder' &&
        (UNITS[key].age ?? 0) <= state.age &&
        (!UNITS[key].tech || state.players[city.owner].techs.includes(UNITS[key].tech!)) &&
        (UNITS[key].domain !== 'sea' ||
          neighbors(state, state.tiles[city.tile]).some((t) => t.terrain === 'ocean')),
    ),
    ...(Object.keys(BUILDINGS) as Building[]).filter(
      (key) =>
        !city.buildings.includes(key) &&
        (BUILDINGS[key].age ?? 0) <= state.age &&
        (!BUILDINGS[key].prerequisite || city.buildings.includes(BUILDINGS[key].prerequisite!)) &&
        buildingSites(state, city, key).length > 0 &&
        (!BUILDINGS[key].tech || state.players[city.owner].techs.includes(BUILDINGS[key].tech!)),
    ),
  ];
}
export function movementCost(state: GameState, unit: Unit, tile: Tile) {
  if (tile.terrain === 'mountain') return Infinity;
  const power = powerAt(state, tile.id);
  if (power && (!power.hostileTo.includes(unit.owner) || !canMelee(unit))) return Infinity;
  if (naval(unit)) {
    if (
      tile.terrain !== 'ocean' &&
      !(
        (state.cities.some((c) => c.tile === tile.id) || power) &&
        neighbors(state, tile).some((t) => t.terrain === 'ocean')
      )
    )
      return Infinity;
  } else if (tile.terrain === 'ocean' && !state.players[unit.owner].techs.includes('navigation'))
    return Infinity;
  const foreign =
    state.cities.find((c) => c.tile === tile.id && c.owner !== unit.owner) ??
    state.units.find((u) => deployed(u) && u.tile === tile.id && u.owner !== unit.owner);
  if (foreign) {
    if (atWar(state, unit.owner, foreign.owner)) {
      if (!canMelee(unit)) return Infinity;
    } else if (
      state.units.some((u) => deployed(u) && u.tile === tile.id && u.id !== unit.id) ||
      !hasAgreement(state, unit.owner, foreign.owner, 'open-borders')
    )
      return Infinity;
  }
  if (
    state.units.some(
      (u) => deployed(u) && u.tile === tile.id && u.owner === unit.owner && u.id !== unit.id,
    )
  )
    return Infinity;
  return naval(unit) ? 1 : TERRAIN[tile.terrain].move;
}
function movementSearch(state: GameState, unit: Unit) {
  const previous = new Map<number, number>();
  if (!deployed(unit)) return { costs: new Map<number, number>(), previous };
  const costs = new Map<number, number>([[unit.tile, 0]]);
  const queue = [unit.tile];
  while (queue.length) {
    const id = queue.shift()!;
    const tile = state.tiles[id];
    if (
      id !== unit.tile &&
      (state.units.some((u) => deployed(u) && u.tile === id && u.owner !== unit.owner) ||
        state.cities.some((c) => c.tile === id && c.owner !== unit.owner) ||
        powerAt(state, id))
    )
      continue;
    for (const next of neighbors(state, tile)) {
      if (unit.owner === 0 && !next.revealed) continue;
      const cost = costs.get(id)! + movementCost(state, unit, next);
      if (cost <= unit.moves && cost < (costs.get(next.id) ?? Infinity)) {
        costs.set(next.id, cost);
        previous.set(next.id, id);
        queue.push(next.id);
      }
    }
  }
  costs.delete(unit.tile);
  return { costs, previous };
}
export function reachable(state: GameState, unit: Unit): Map<number, number> {
  return movementSearch(state, unit).costs;
}
function reconstructPath(previous: Map<number, number>, origin: number, target: number) {
  const path = [target];
  while (path[0] !== origin) {
    const step = previous.get(path[0]);
    if (step === undefined || path.includes(step)) return [];
    path.unshift(step);
  }
  return path;
}
export function movementPath(state: GameState, unit: Unit, target: number) {
  const { costs, previous } = movementSearch(state, unit);
  return costs.has(target) ? reconstructPath(previous, unit.tile, target) : [];
}
export function moveUnit(state: GameState, id: number, target: number): string | null {
  if (state.winner !== null) return 'This game has ended. Start a new world to play again.';
  if (state.transition) return 'Choose your next civilization before moving units.';
  const unit = state.units.find((u) => u.id === id);
  if (!unit) return 'Unit not found.';
  const { costs, previous } = movementSearch(state, unit);
  const cost = costs.get(target);
  if (cost === undefined) return 'That hex is out of reach or blocked.';
  const before = appearance(unit),
    path = reconstructPath(previous, unit.tile, target);
  unit.fortified = false;
  const power = powerAt(state, target);
  if (power) {
    const preview = combatPreview(state, unit, target)!;
    awardCommanderExperience(state, unit, preview.dealt >= power.hp ? 8 : 4);
    damageIndependent(state, unit, power, preview.attack, false, path);
    if (unit.hp > 0 && unit.owner === 0) reveal(state, state.tiles[unit.tile], 2);
    cleanResourceAssignments(state);
    return null;
  }
  const enemy = state.units.find((u) => deployed(u) && u.tile === target && u.owner !== unit.owner);
  const city = state.cities.find((c) => c.tile === target && c.owner !== unit.owner);
  let battle = false;
  if (
    (enemy && atWar(state, unit.owner, enemy.owner)) ||
    (city && atWar(state, unit.owner, city.owner))
  ) {
    battle = true;
    const { dealt, received } = combatPreview(state, unit, target)!;
    const defenderBefore = enemy ? appearance(enemy) : undefined;
    const defender = enemy ?? city!;
    defender.hp -= dealt;
    unit.hp -= received;
    unit.moves = 0;
    awardCommanderExperience(state, unit, defender.hp <= 0 ? 8 : 4);
    if (enemy) awardCommanderExperience(state, enemy, 3);
    if (unit.owner === 0 || defender.owner === 0)
      log(
        state,
        `${UNITS[unit.kind].name} attacks ${enemy ? UNITS[enemy.kind].name : city!.name}: ${dealt} damage dealt, ${received} received.`,
        'war',
      );
    if (unit.hp <= 0) removeUnit(state, unit.id);
    if (enemy && enemy.hp <= 0) removeUnit(state, enemy.id);
    if (city && !enemy && city.hp <= 0 && unit.hp > 0) {
      const previous = city.owner;
      city.owner = unit.owner;
      city.hp = 60;
      city.progress = 0;
      city.production = 'warrior';
      city.projectTile = null;
      for (const tile of state.tiles)
        if (
          tile.owner === previous &&
          (tile.settlementId === city.id ||
            (tile.settlementId === undefined && distance(tile, state.tiles[city.tile]) <= 1))
        )
          tile.owner = unit.owner;
      claim(state, city);
      for (const tile of state.tiles) if (tile.settlementId === city.id) tile.owner = unit.owner;
      cleanTradeRoutes(state);
      cleanResourceAssignments(state);
      log(state, `${city.name} has been captured by the ${state.players[unit.owner].name}!`, 'war');
    } else if (city && city.hp <= 0) city.hp = 1;
    if (
      unit.hp > 0 &&
      !state.units.some((u) => deployed(u) && u.tile === target && u.owner !== unit.owner) &&
      !state.cities.some((c) => c.tile === target && c.owner !== unit.owner)
    )
      unit.tile = target;
    recordBattle(state, {
      attacker: before,
      defender: defenderBefore,
      from: before.tile,
      to: target,
      path,
      ranged: false,
      damage: dealt,
      retaliation: received,
      attackerAlive: unit.hp > 0,
      defenderAlive: !enemy || enemy.hp > 0,
      finalTile: unit.tile,
    });
  } else {
    unit.tile = target;
    unit.moves -= cost;
  }
  for (const cargo of packedUnits(state, unit)) cargo.tile = unit.tile;
  if (unit.owner === 0) reveal(state, state.tiles[unit.tile], unit.kind === 'scout' ? 3 : 2);
  cleanResourceAssignments(state);
  checkVictory(state);
  if (!battle) recordTravel(state, before, path);
  return null;
}
export function canSettle(state: GameState, unit: Unit) {
  const tile = state.tiles[unit.tile];
  return (
    unit.kind === 'settler' &&
    unit.moves > 0 &&
    !['ocean', 'mountain'].includes(tile.terrain) &&
    (tile.owner === null || tile.owner === unit.owner) &&
    state.cities.every((c) => distance(tile, state.tiles[c.tile]) >= 4) &&
    (state.independentPowers ?? []).every((p) => distance(tile, state.tiles[p.tile]) >= 4)
  );
}
export function settle(state: GameState, id: number): string | null {
  if (state.winner !== null || state.transition) return 'Resolve the campaign decision first.';
  const unit = state.units.find((u) => u.id === id);
  if (!unit || !canSettle(state, unit))
    return 'Find unclaimed land at least four hexes from every settlement or independent power, with movement remaining.';
  const city = addCity(state, unit.owner, unit.tile);
  state.units = state.units.filter((u) => u.id !== id);
  if (unit.owner === 0) log(state, `${city.name} is founded. Your empire grows.`, 'good');
  return null;
}
export function incorporateIndependent(state: GameState, id: number, owner = 0): string | null {
  const error = incorporationError(state, id, owner);
  if (error) return error;
  const power = state.independentPowers!.find((p) => p.id === id)!;
  state.players[owner].influence -= 80;
  state.players[owner].gold -= 100;
  removeIndependent(state, id, owner);
  const city = addCity(state, owner, power.tile);
  city.name = power.name;
  city.population = 3;
  initializeSettlement(state, city);
  independentEvent(
    state,
    power,
    `${power.name} joins ${independentCivilizationName(state, owner)} as a town of three population.`,
    owner === 0 ? 'good' : 'info',
  );
  return null;
}
export function levyIndependent(state: GameState, id: number, owner = 0): string | null {
  const error = levyError(state, id, owner);
  if (error) return error;
  const power = state.independentPowers!.find((p) => p.id === id)!;
  const tile = neighbors(state, state.tiles[power.tile]).find(
    (t) =>
      !['ocean', 'mountain'].includes(t.terrain) &&
      !state.units.some((u) => deployed(u) && u.tile === t.id) &&
      !state.cities.some((c) => c.tile === t.id),
  );
  if (!tile) return 'Clear a land hex next to this power before levying troops.';
  state.players[owner].influence -= 20;
  state.players[owner].gold -= 50;
  const unit = addUnit(state, owner, state.age === 0 ? 'warrior' : 'infantry', tile.id);
  unit.moves = 0;
  unit.levyOrigin = power.id;
  unit.levyTurns = 10;
  power.levyCooldown = 15;
  if (owner === 0) reveal(state, tile, 2);
  independentEvent(
    state,
    power,
    `${power.name} provides ${UNITS[unit.kind].name} to ${independentCivilizationName(state, owner)} for ten turns.`,
    owner === 0 ? 'good' : 'info',
  );
  return null;
}
export function improve(state: GameState, id: number): string | null {
  if (state.winner !== null || state.transition) return 'Resolve the campaign decision first.';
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
export function setProduction(
  state: GameState,
  cityId: number,
  product: Product,
  tileId?: number,
  owner = 0,
): string | null {
  const city = state.cities.find((c) => c.id === cityId && c.owner === owner);
  if (state.winner !== null || state.transition) return 'Resolve the campaign decision first.';
  if (!city || !availableProducts(state, city).includes(product))
    return 'This project is not available.';
  if (city.kind === 'town')
    return 'Towns convert production to gold. Purchase this item or promote the town to a city.';
  const site = isUnit(product)
    ? null
    : buildingSites(state, city, product).find((t) => tileId === undefined || t.id === tileId);
  if (!isUnit(product) && !site)
    return 'Choose a developed land hex with an available building slot.';
  if (city.production !== product) {
    city.projectProgress[city.production] = city.progress;
    city.production = product;
    city.progress = city.projectProgress[product] ?? 0;
  }
  city.projectTile = site?.id ?? null;
  return null;
}
export function purchaseCost(product: Product) {
  return productInfo(product).cost * 4;
}
function spawnTile(state: GameState, city: City, product: Product) {
  return [state.tiles[city.tile], ...neighbors(state, state.tiles[city.tile])].find(
    (t) =>
      (UNITS[product as UnitKind]?.domain === 'sea'
        ? t.terrain === 'ocean'
        : !['mountain', 'ocean'].includes(t.terrain)) &&
      !state.units.some((u) => deployed(u) && u.tile === t.id) &&
      !state.cities.some((c) => c.tile === t.id && c.owner !== city.owner),
  );
}
export function purchaseProduct(
  state: GameState,
  cityId: number,
  product: Product,
  tileId?: number,
  owner = 0,
): string | null {
  const city = state.cities.find((c) => c.id === cityId && c.owner === owner);
  if (
    state.winner !== null ||
    state.transition ||
    !city ||
    !availableProducts(state, city).includes(product)
  )
    return 'This purchase is not available.';
  const cost = purchaseCost(product);
  if (state.players[owner].gold < cost) return `This purchase costs ${cost} gold.`;
  if (product === 'launch') return 'The Orbital Expedition must be produced in a city.';
  if (isUnit(product)) {
    const tile = spawnTile(state, city, product);
    if (!tile) return 'A free land hex next to the settlement is required.';
    const unit = addUnit(state, owner, product, tile.id);
    if (product === 'merchant') unit.homeCityId = city.id;
  } else {
    const site = buildingSites(state, city, product).find(
      (t) => tileId === undefined || t.id === tileId,
    );
    if (!site || !placeBuilding(state, city, product, site.id))
      return 'Choose a developed land hex with an available building slot.';
  }
  state.players[owner].gold -= cost;
  if (city.production === product && !isUnit(product)) {
    city.production = 'warrior';
    city.progress = 0;
    city.projectTile = null;
    delete city.projectProgress[product];
  }
  if (owner === 0) log(state, `${city.name} purchased ${productInfo(product).name}.`, 'good');
  return null;
}
export function setResearch(state: GameState, id: string): string | null {
  if (state.winner !== null || state.transition) return 'Resolve the campaign decision first.';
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
  if (!unit || !deployed(unit) || state.winner !== null || state.transition)
    return 'Unit unavailable.';
  unit.fortified = true;
  unit.moves = 0;
  return null;
}
export function diplomacy(
  state: GameState,
  playerId: number,
  action: 'trade' | 'gift' | 'war' | 'peace',
): string | null {
  if (state.winner !== null || state.transition) return 'Resolve the campaign decision first.';
  const relation = state.relations.find((r) => r.player === playerId);
  if (!relation?.met) return 'Explore the world to meet this civilization.';
  const player = state.players[0];
  if (action === 'war') {
    if (relation.status === 'war') return 'You are already at war.';
    relation.status = 'war';
    relation.favor = -60;
    relation.trade = 0;
    relation.agreements = [];
    relation.warSupport = 0;
    relation.warTurns = 0;
    delete relation.offer;
    delete relation.offerTurn;
    cleanTradeRoutes(state);
    cleanResourceAssignments(state);
    log(state, `War declared on the ${state.players[playerId].name}.`, 'war');
  }
  if (action === 'peace') {
    if (relation.status !== 'war') return 'You are already at peace.';
    if (player.gold < 60) return 'A peace accord requires 60 gold.';
    player.gold -= 60;
    relation.status = 'peace';
    relation.favor = -10;
    relation.warSupport = 0;
    relation.warTurns = 0;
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
  const fighting = state.relations.find((r) => r.player === city.owner)?.status === 'war';
  const combat = units.filter(
    (u) => UNITS[u.kind].strength > 0 && u.kind !== 'scout' && u.kind !== 'commander',
  );
  const recruit = () => {
    if (
      choices.includes('commander') &&
      !units.some((u) => u.kind === 'commander') &&
      combat.length >= 2
    )
      return 'commander' as Product;
    for (const kind of ['artillery', 'siege', 'frigate', 'archer', 'galley'] as UnitKind[])
      if (choices.includes(kind) && !units.some((u) => u.kind === kind)) return kind;
    return choices.includes('infantry')
      ? 'infantry'
      : choices.includes('cavalry') && combat.length % 2 === 0
        ? 'cavalry'
        : 'warrior';
  };
  if (fighting && combat.length < 6) return recruit();
  for (const product of [
    'launch',
    'spaceport',
    'factory',
    'university',
    'observatory',
  ] as Product[])
    if (choices.includes(product)) return product;
  if (
    state.cities.filter((c) => c.owner === city.owner).length <
      settlementLimit(state.players[city.owner]) &&
    !units.some((u) => u.kind === 'settler') &&
    state.turn > 8
  )
    return 'settler';
  if (choices.includes('library')) return 'library';
  if (choices.includes('monument')) return 'monument';
  if (combat.length < 4 || !units.some((u) => u.kind === 'commander')) return recruit();
  if (
    choices.includes('merchant') &&
    !fighting &&
    !units.some((u) => u.kind === 'merchant') &&
    (state.tradeRoutes ?? []).filter((r) => r.owner === city.owner).length <
      tradeCapacity(state, city.owner)
  )
    return 'merchant';
  if (choices.includes('market')) return 'market';
  if (choices.includes('granary')) return 'granary';
  return recruit();
}
function aiTurn(state: GameState, owner: number) {
  const player = state.players[owner];
  if (!player.civic) {
    const choices = availableCivics(player);
    if (choices[0]) chooseCivic(state, choices[0].id, owner);
  }
  const policyChoices = POLICIES.filter((p) => player.civics.includes(p.civic));
  for (let slot = 0; slot < policySlots(player); slot++)
    if (!player.policies[slot]) {
      const choice = policyChoices.find((p) => !player.policies.includes(p.id));
      if (choice) choosePolicy(state, slot, choice.id, owner);
    }
  for (const city of state.cities.filter((c) => c.owner === owner)) {
    while (city.pendingGrowth > 0) {
      const sites = growthSites(state, city).sort((a, b) => {
        const ay = tileYields(a),
          by = tileYields(b);
        return (
          by.food +
          by.production +
          (b.resource ? 3 : 0) -
          ay.food -
          ay.production -
          (a.resource ? 3 : 0)
        );
      });
      const tile = sites[0] ?? specialistSites(state, city)[0];
      if (!tile) break;
      const error = allocateGrowth(state, city.id, tile.id, sites.length === 0, owner);
      if (error) break;
    }
    if (city.kind === 'town') {
      if (
        state.cities.filter((c) => c.owner === owner && c.kind === 'city').length < 2 + state.age &&
        player.gold > promotionCost(state, city) + 80
      )
        promoteTown(state, city.id, owner);
      else if (city.population >= 4) setTownFocus(state, city.id, 'farming', owner);
    }
  }
  for (const resource of availableResources(state, owner))
    if (player.resourceAssignments[resource.id] === undefined) {
      const destination = state.cities
        .filter((c) => c.owner === owner)
        .sort((a, b) => Number(b.kind === 'city') - Number(a.kind === 'city'))
        .find(
          (c) =>
            Object.values(player.resourceAssignments).filter((id) => id === c.id).length <
            resourceSlots(state, c),
        );
      if (destination) assignResource(state, resource.id, destination.id, owner);
    }
  if (!player.research) {
    const techs = availableTechs(player);
    player.research = techs[Math.floor(random(state) * techs.length)]?.id ?? null;
  }
  const relation = state.relations.find((r) => r.player === owner)!;
  const knownPowers = (state.independentPowers ?? []).filter((p) => p.metBy.includes(owner));
  for (const power of knownPowers) {
    if (power.suzerain === owner) {
      if (
        state.cities.filter((c) => c.owner === owner).length < settlementLimit(player) &&
        player.gold > 180 &&
        !incorporationError(state, power.id, owner)
      )
        incorporateIndependent(state, power.id, owner);
      else if (relation.status === 'war' && player.gold > 100)
        levyIndependent(state, power.id, owner);
    } else if (state.turn % 4 === owner && player.influence > 40) {
      if (!(power.envoys[owner] > 0)) independentAction(state, power.id, 'befriend', owner);
      else if (player.influence > 70) independentAction(state, power.id, 'support', owner);
    }
  }
  if (
    relation.met &&
    relation.status === 'peace' &&
    !hasAgreement(state, owner, 0, 'alliance') &&
    relation.favor < 0 &&
    state.turn > 25 &&
    random(state) < 0.04
  ) {
    relation.status = 'war';
    relation.trade = 0;
    relation.agreements = [];
    delete relation.offer;
    delete relation.offerTurn;
    log(state, `${player.name} has declared war!`, 'war');
  }
  if (relation.met && player.influence > 80 && state.turn % 8 === 0) {
    if (relation.status === 'war') influenceAction(state, 0, 'war-support', owner);
    else if (!hasAgreement(state, owner, 0, 'research') && !relation.offer && relation.favor >= 0) {
      relation.offer = 'research';
      relation.offerTurn = state.turn;
      log(
        state,
        `${player.name} proposes a research collaboration. Review the offer in Diplomacy.`,
        'info',
      );
    }
  }
  for (const unit of [...state.units.filter((u) => u.owner === owner && deployed(u))].sort(
    (a, b) => Number(b.kind === 'commander') - Number(a.kind === 'commander'),
  )) {
    if (!deployed(unit) || !state.units.includes(unit)) continue;
    if (unit.kind === 'commander') {
      for (const promotion of COMMANDER_PROMOTIONS)
        promoteCommander(state, unit.id, promotion.id, owner);
      const closeEnemy =
        state.units.some(
          (u) =>
            deployed(u) &&
            atWar(state, owner, u.owner) &&
            distance(state.tiles[u.tile], state.tiles[unit.tile]) <= 3,
        ) ||
        state.cities.some(
          (c) =>
            atWar(state, owner, c.owner) &&
            distance(state.tiles[c.tile], state.tiles[unit.tile]) <= 3,
        ) ||
        knownPowers.some(
          (p) =>
            p.hostileTo.includes(owner) &&
            distance(state.tiles[p.tile], state.tiles[unit.tile]) <= 3,
        );
      if (closeEnemy)
        for (const cargo of packedUnits(state, unit)) {
          const site = deploymentSites(state, unit)[0];
          if (site) deployUnit(state, unit.id, cargo.id, site.id, owner);
        }
      else if (relation.status === 'war')
        for (const soldier of packableUnits(state, unit))
          packUnit(state, unit.id, soldier.id, owner);
    }
    if (unit.kind === 'merchant') {
      const destination = merchantDestinations(state, unit)[0];
      if (destination && !establishTradeRoute(state, unit.id, destination.id, owner)) continue;
    }
    if (unit.kind === 'settler' && canSettle(state, unit)) {
      settle(state, unit.id);
      continue;
    }
    if (unit.hp < 40) {
      unit.fortified = true;
      unit.moves = 0;
      continue;
    }
    const shots = rangedTargets(state, unit).sort((a, b) => {
      const av = combatPreview(state, unit, a.id, true)!,
        bv = combatPreview(state, unit, b.id, true)!;
      return (
        bv.dealt -
        (bv.enemy?.hp ?? bv.city?.hp ?? bv.power!.hp) -
        (av.dealt - (av.enemy?.hp ?? av.city?.hp ?? av.power!.hp))
      );
    });
    if (shots[0]) {
      rangedAttack(state, unit.id, shots[0].id);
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
            state.cities.every((c) => distance(t, state.tiles[c.tile]) >= 4) &&
            (state.independentPowers ?? []).every((p) => distance(t, state.tiles[p.tile]) >= 4),
        )
        .sort(
          (a, b) => distance(a, state.tiles[unit.tile]) - distance(b, state.tiles[unit.tile]),
        )[0];
    else if (unit.kind === 'merchant') {
      const origin = merchantOrigin(state, unit);
      target = state.cities
        .filter(
          (c) =>
            c.id !== origin?.id &&
            !atWar(state, owner, c.owner) &&
            origin &&
            tradePath(state, origin, c, owner) &&
            !(state.tradeRoutes ?? []).some((r) => r.owner === owner && r.destination === c.id),
        )
        .sort(
          (a, b) =>
            distance(state.tiles[a.tile], state.tiles[unit.tile]) -
            distance(state.tiles[b.tile], state.tiles[unit.tile]),
        )
        .map((c) => state.tiles[c.tile])[0];
    } else if (relation.status === 'war' && UNITS[unit.kind].strength > 0)
      target = state.cities
        .filter((c) => c.owner === 0)
        .sort(
          (a, b) =>
            distance(state.tiles[a.tile], state.tiles[unit.tile]) -
            distance(state.tiles[b.tile], state.tiles[unit.tile]),
        )
        .map((c) => state.tiles[c.tile])[0];
    if (!target && UNITS[unit.kind].strength > 0 && unit.kind !== 'scout') {
      const power = knownPowers
        .filter(
          (p) =>
            (state.independentPowers ?? []).includes(p) &&
            p.hostileTo.includes(owner) &&
            distance(state.tiles[p.tile], state.tiles[unit.tile]) <= 6,
        )
        .sort(
          (a, b) =>
            distance(state.tiles[a.tile], state.tiles[unit.tile]) -
            distance(state.tiles[b.tile], state.tiles[unit.tile]),
        )[0];
      if (power) target = state.tiles[power.tile];
    }
    if (target) {
      const preferred =
        unit.kind === 'commander'
          ? 2
          : unit.kind === 'merchant'
            ? 1
            : (UNITS[unit.kind].range ?? 0);
      options.sort(
        (a, b) =>
          Math.abs(distance(state.tiles[a], target!) - preferred) -
          Math.abs(distance(state.tiles[b], target!) - preferred),
      );
    }
    const chosen = target ? options[0] : options[Math.floor(random(state) * options.length)];
    moveUnit(state, unit.id, chosen);
    const shot = rangedTargets(state, unit)[0];
    if (shot) rangedAttack(state, unit.id, shot.id);
    if (unit.kind === 'merchant') {
      const destination = merchantDestinations(state, unit)[0];
      if (destination) establishTradeRoute(state, unit.id, destination.id, owner);
    }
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
    if (state.age === 2 && cities.some((c) => c.buildings.includes('launch'))) {
      state.winner = player.id;
      state.victory = 'Scientific';
    } else if (
      state.age === 2 &&
      cities.length &&
      player.culture >= CULTURE_TARGET &&
      player.civics.includes('massmedia')
    ) {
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
  if (state.winner !== null || state.transition) return;
  cleanTradeRoutes(state);
  cleanResourceAssignments(state);
  for (const player of state.players) {
    const income = empireYields(state, player.id);
    player.gold = Math.max(0, player.gold + income.gold);
    player.culture += income.culture;
    player.science += income.science;
    const civic = advanceCivics(state, player, income);
    if (civic && player.id === 0)
      log(state, `${civic.name} completed. ${civic.description}`, 'good');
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
    if (tickHappiness(state, city) && city.owner === 0)
      log(state, `${city.name} begins a celebration: +20% yields for 10 turns.`, 'good');
    const threshold = 14 + city.population * 8;
    if (city.food >= threshold) {
      city.food -= threshold;
      city.population++;
      city.pendingGrowth++;
      if (city.owner === 0)
        log(
          state,
          `${city.name} has grown to ${city.population}. Choose a rural expansion or specialist.`,
          'good',
        );
    }
    const product = productInfo(city.production);
    if (city.kind === 'city' && city.progress >= product.cost) {
      let completed = true;
      if (isUnit(city.production)) {
        const spawn = spawnTile(state, city, city.production);
        if (spawn) {
          const unit = addUnit(state, city.owner, city.production, spawn.id);
          if (unit.kind === 'merchant') unit.homeCityId = city.id;
        } else {
          completed = false;
          city.progress = product.cost;
        }
      } else {
        const site =
          buildingSites(state, city, city.production).find((t) => t.id === city.projectTile) ??
          buildingSites(state, city, city.production)[0];
        completed = !!site && placeBuilding(state, city, city.production, site.id);
        if (!completed) city.progress = product.cost;
      }
      if (completed) {
        if (city.owner === 0) log(state, `${city.name} completed ${product.name}.`, 'good');
        delete city.projectProgress[city.production];
        city.progress = Math.max(0, city.progress - product.cost);
        city.production = city.owner === 0 ? 'warrior' : chooseAIProduction(state, city);
        city.projectTile = isUnit(city.production)
          ? null
          : (buildingSites(state, city, city.production)[0]?.id ?? null);
      }
    }
  }
  for (const unit of state.units) {
    if (unit.fortified || unit.moves === unitMoves(unit))
      unit.hp = Math.min(100, unit.hp + (unit.fortified ? 18 : 10));
    unit.moves = deployed(unit) ? unitMoves(unit) : 0;
  }
  for (const relation of state.relations) if (relation.trade > 0) relation.trade--;
  tickDiplomacy(state);
  tickTrade(state);
  tickIndependents(state);
  for (const player of state.players.slice(1))
    if (state.cities.some((c) => c.owner === player.id)) aiTurn(state, player.id);
  state.turn++;
  for (const unit of state.units.filter((u) => u.owner === 0 && deployed(u)))
    reveal(state, state.tiles[unit.tile], unit.kind === 'scout' ? 3 : 2);
  cleanTradeRoutes(state);
  cleanResourceAssignments(state);
  checkVictory(state);
  if (state.winner === null && tickAge(state))
    log(
      state,
      `${AGES[state.age]} draws to a close. Choose the civilization that will carry your legacy into the next age.`,
      'good',
    );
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
    ![1, 2].includes(Number(s.version)) ||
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
        (t.improvement !== undefined &&
          !['farm', 'mine', 'lumber', 'fishery'].includes(t.improvement)),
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
        u.moves > unitMoves(u) ||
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
    new Set(s.units.filter(deployed).map((u) => u.tile)).size !== s.units.filter(deployed).length ||
    new Set(s.cities.map((c) => c.tile)).size !== s.cities.length
  )
    throw new Error('This save contains conflicting entities.');
  if ((s.winner === null) !== (s.victory === null))
    throw new Error('This save has an incomplete victory result.');
  if (Number(s.version) === 1) upgradeLegacySave(s);
  initializeIndependents(s);
  validateCampaign(s);
  return s;
}
