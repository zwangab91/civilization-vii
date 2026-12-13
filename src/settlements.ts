import {
  BUILDINGS,
  TERRAIN,
  type Building,
  type City,
  type GameState,
  type Player,
  type Tile,
  type TownFocus,
  type Yields,
} from './catalog';
import { distance, neighbors } from './hex';
import { governanceYields, settlementLimit } from './governance';
import { importedResources, tradePath } from './trade';
import { warWeariness } from './diplomaticSystems';

export const TOWN_FOCUSES: { id: TownFocus; name: string; icon: string; description: string }[] = [
  {
    id: 'growth',
    name: 'Growing town',
    icon: 'sprout',
    description: 'Continue gaining population and rural territory.',
  },
  {
    id: 'farming',
    name: 'Farming town',
    icon: 'wheat',
    description: '+4 food. Send your food surplus to a connected city instead of growing.',
  },
  {
    id: 'mining',
    name: 'Mining town',
    icon: 'pickaxe',
    description: '+4 production, converted into gold. Supply food to a connected city.',
  },
  {
    id: 'trade',
    name: 'Trading town',
    icon: 'coins',
    description: '+6 gold and one extra resource slot. Supply food to a connected city.',
  },
  {
    id: 'military',
    name: 'Fortified town',
    icon: 'shield',
    description: '+12 settlement defense and +4 happiness. Supply food to a connected city.',
  },
];
export const RESOURCE_BONUSES = {
  wheat: {
    name: 'Wheat',
    icon: 'wheat',
    description: '+2 food in the assigned settlement.',
    yields: { food: 2 },
    happiness: 0,
  },
  fish: {
    name: 'Fish',
    icon: 'waves',
    description: '+2 food and +1 happiness.',
    yields: { food: 2 },
    happiness: 1,
  },
  deer: {
    name: 'Game',
    icon: 'leaf',
    description: '+1 food and +2 happiness.',
    yields: { food: 1 },
    happiness: 2,
  },
  iron: {
    name: 'Iron',
    icon: 'pickaxe',
    description: '+2 production in the assigned settlement.',
    yields: { production: 2 },
    happiness: 0,
  },
  gold: {
    name: 'Gold',
    icon: 'coins',
    description: '+3 gold and +2 happiness.',
    yields: { gold: 3 },
    happiness: 2,
  },
};
export function ruralImprovement(tile: Tile): Tile['improvement'] {
  return tile.terrain === 'ocean'
    ? 'fishery'
    : tile.terrain === 'hills'
      ? 'mine'
      : tile.terrain === 'forest'
        ? 'lumber'
        : 'farm';
}
export function initializeSettlement(state: GameState, city: City, migrated = false) {
  city.kind ??= migrated || city.capital ? 'city' : 'town';
  city.focus ??= 'growth';
  city.pendingGrowth ??= 0;
  city.projectTile ??= null;
  city.projectProgress ??= {};
  city.celebrationProgress ??= 0;
  city.celebrationTurns ??= 0;
  const center = state.tiles[city.tile];
  center.settlementId = city.id;
  center.district = 'urban';
  center.buildings ??= [];
  for (const tile of state.tiles)
    if (tile.owner === city.owner && tile.settlementId === undefined && distance(tile, center) <= 1)
      tile.settlementId = city.id;
  let ruralCount = state.tiles.filter(
    (t) => t.settlementId === city.id && t.district === 'rural',
  ).length;
  const near = neighbors(state, center)
    .filter((t) => t.settlementId === city.id && !t.district && t.terrain !== 'mountain')
    .sort((a, b) => TERRAIN[b.terrain].food - TERRAIN[a.terrain].food);
  for (const tile of near) {
    if (ruralCount >= city.population - 1) break;
    tile.district = 'rural';
    tile.improvement = ruralImprovement(tile);
    ruralCount++;
  }
  for (const building of city.buildings) {
    if (state.tiles.some((t) => t.settlementId === city.id && t.buildings?.includes(building)))
      continue;
    const site = [center, ...near, ...neighbors(state, center)].find(
      (t) =>
        t.settlementId === city.id &&
        t.terrain !== 'ocean' &&
        t.terrain !== 'mountain' &&
        (t.buildings?.length ?? 0) < 2,
    );
    if (site) {
      site.district = 'urban';
      site.improvement = undefined;
      site.buildings ??= [];
      site.buildings.push(building);
    }
  }
  if (Object.hasOwn(BUILDINGS, city.production))
    city.projectTile = buildingSites(state, city, city.production as Building)[0]?.id ?? null;
}
export function growthSites(state: GameState, city: City): Tile[] {
  const developed = state.tiles.filter((t) => t.settlementId === city.id && t.district);
  return state.tiles.filter(
    (t) =>
      !t.district &&
      t.independentId === undefined &&
      t.terrain !== 'mountain' &&
      (t.owner === null ||
        (t.owner === city.owner && (t.settlementId === city.id || t.settlementId === undefined))) &&
      distance(t, state.tiles[city.tile]) <= 3 &&
      developed.some((d) => distance(t, d) === 1),
  );
}
export function specialistSites(state: GameState, city: City) {
  return state.tiles.filter(
    (t) =>
      t.settlementId === city.id &&
      t.district === 'urban' &&
      (t.buildings?.length ?? 0) === 2 &&
      (t.specialists ?? 0) < 2,
  );
}
export function allocateGrowth(
  state: GameState,
  cityId: number,
  tileId: number,
  specialist = false,
  owner = 0,
): string | null {
  const city = state.cities.find((c) => c.id === cityId && c.owner === owner);
  if (state.winner !== null || state.transition || !city || city.pendingGrowth < 1)
    return 'No population is awaiting placement here.';
  const site = (specialist ? specialistSites(state, city) : growthSites(state, city)).find(
    (t) => t.id === tileId,
  );
  if (!site)
    return specialist
      ? 'A specialist needs an urban district with two buildings and a free specialist slot.'
      : 'Choose adjacent undeveloped land within three hexes of this settlement.';
  if (specialist) site.specialists = (site.specialists ?? 0) + 1;
  else {
    site.owner = owner;
    site.settlementId = city.id;
    site.district = 'rural';
    site.improvement = ruralImprovement(site);
    if (owner === 0) site.revealed = true;
  }
  city.pendingGrowth--;
  return null;
}
export function buildingSites(state: GameState, city: City, building: Building): Tile[] {
  if (city.buildings.includes(building)) return [];
  return state.tiles
    .filter(
      (t) =>
        t.settlementId === city.id &&
        (t.district === 'urban' || t.district === 'rural') &&
        !['mountain', 'ocean'].includes(t.terrain) &&
        (t.buildings?.length ?? 0) < 2,
    )
    .sort(
      (a, b) =>
        Number(b.id === city.tile) - Number(a.id === city.tile) ||
        (b.buildings?.length ?? 0) - (a.buildings?.length ?? 0),
    );
}
export function placeBuilding(
  state: GameState,
  city: City,
  building: Building,
  tileId: number | null,
): boolean {
  const site = buildingSites(state, city, building).find((t) => t.id === tileId);
  if (!site) return false;
  site.district = 'urban';
  site.improvement = undefined;
  site.buildings ??= [];
  site.buildings.push(building);
  city.buildings.push(building);
  cleanResourceAssignments(state);
  return true;
}
export function buildingAdjacency(state: GameState, tile: Tile, building: Building): number {
  const near = neighbors(state, tile);
  if (building === 'library' || building === 'university')
    return near.filter((t) => t.district === 'urban').length;
  if (building === 'observatory') return near.filter((t) => t.terrain === 'mountain').length * 2;
  if (building === 'workshop' || building === 'factory')
    return near.filter((t) => t.improvement === 'mine').length;
  if (building === 'market') return near.filter((t) => !!t.resource && !!t.district).length;
  if (building === 'monument' || building === 'museum')
    return near.filter((t) => t.district === 'urban').length;
  return 0;
}
export function resourceSlots(state: GameState, city: City) {
  const p = state.players[city.owner];
  return (
    (city.kind === 'city' ? 2 + Math.floor(city.population / 3) : 1) +
    (city.focus === 'trade' ? 1 : 0) +
    (p.civilization === 'saffron' ? 1 : p.civilization === 'meridian' ? 2 : 0)
  );
}
export function availableResources(state: GameState, owner = 0) {
  const imports = importedResources(state, owner);
  return state.tiles.filter(
    (t) => (t.owner === owner || imports.includes(t)) && t.resource && t.district === 'rural',
  );
}
export function assignResource(
  state: GameState,
  tileId: number,
  cityId: number | null,
  owner = 0,
): string | null {
  const player = state.players[owner];
  if (state.winner !== null || state.transition) return 'Resolve the campaign decision first.';
  if (!availableResources(state, owner).some((t) => t.id === tileId))
    return 'This resource is not improved in your territory.';
  if (cityId === null) {
    delete player.resourceAssignments[tileId];
    return null;
  }
  const city = state.cities.find((c) => c.id === cityId && c.owner === owner);
  if (!city) return 'Choose one of your settlements.';
  const count = Object.entries(player.resourceAssignments).filter(
    ([id, c]) => Number(id) !== tileId && c === cityId,
  ).length;
  if (count >= resourceSlots(state, city)) return 'This settlement has no free resource slots.';
  player.resourceAssignments[tileId] = cityId;
  return null;
}
export function cleanResourceAssignments(state: GameState) {
  for (const p of state.players)
    for (const [id, city] of Object.entries(p.resourceAssignments))
      if (
        !availableResources(state, p.id).some((t) => t.id === Number(id)) ||
        !state.cities.some((c) => c.id === city && c.owner === p.id)
      )
        delete p.resourceAssignments[Number(id)];
}
export function settlementHappiness(state: GameState, city: City) {
  const p = state.players[city.owner],
    excess = Math.max(0, state.cities.filter((c) => c.owner === p.id).length - settlementLimit(p));
  let happiness = 8 - city.population - excess * 5 - (city.kind === 'town' ? 0 : 1);
  happiness -= warWeariness(state, city.owner);
  if (city.buildings.includes('monument')) happiness += 3;
  if (city.buildings.includes('temple')) happiness += 4;
  if (city.focus === 'military') happiness += 4;
  if (p.policies.includes('tolerance')) happiness += 4;
  if (p.policies.includes('mobilization')) happiness -= 2;
  if (['aurelia', 'celestial'].includes(p.civilization)) happiness += 2;
  if (p.civilization === 'elysian') happiness += 4;
  for (const [tileId, assigned] of Object.entries(p.resourceAssignments))
    if (assigned === city.id) {
      const r = state.tiles[Number(tileId)]?.resource;
      if (r) happiness += RESOURCE_BONUSES[r].happiness;
    }
  happiness -= state.tiles
    .filter((t) => t.settlementId === city.id)
    .reduce((n, t) => n + (t.specialists ?? 0), 0);
  return happiness;
}
export function promotionCost(state: GameState, city: City) {
  return Math.round(
    Math.max(
      80,
      180 +
        state.cities.filter((c) => c.owner === city.owner && c.kind === 'city').length * 35 -
        city.population * 10,
    ) * (state.players[city.owner].leaderId === 'lyra' ? 0.8 : 1),
  );
}
export function promoteTown(state: GameState, cityId: number, owner = 0): string | null {
  const city = state.cities.find((c) => c.id === cityId && c.owner === owner);
  if (!city || city.kind !== 'town' || state.winner !== null || state.transition)
    return 'Choose one of your towns.';
  const cost = promotionCost(state, city);
  if (state.players[owner].gold < cost) return `Promotion requires ${cost} gold.`;
  state.players[owner].gold -= cost;
  city.kind = 'city';
  city.focus = 'growth';
  city.production = 'warrior';
  city.progress = 0;
  city.projectTile = null;
  return null;
}
export function setTownFocus(
  state: GameState,
  cityId: number,
  focus: TownFocus,
  owner = 0,
): string | null {
  const city = state.cities.find((c) => c.id === cityId && c.owner === owner);
  if (
    !city ||
    city.kind !== 'town' ||
    state.winner !== null ||
    state.transition ||
    !TOWN_FOCUSES.some((f) => f.id === focus)
  )
    return 'This town focus is unavailable.';
  if (focus !== 'growth' && city.population < 4)
    return 'A town needs four population before specializing.';
  city.focus = focus;
  return null;
}
export function suppliedCity(state: GameState, town: City): City | undefined {
  return state.cities
    .filter(
      (c) =>
        c.owner === town.owner &&
        c.kind === 'city' &&
        distance(state.tiles[c.tile], state.tiles[town.tile]) <= 8 &&
        !!tradePath(state, town, c, town.owner, 8),
    )
    .sort(
      (a, b) =>
        distance(state.tiles[a.tile], state.tiles[town.tile]) -
        distance(state.tiles[b.tile], state.tiles[town.tile]),
    )[0];
}
export function tileYields(tile: Tile): Pick<Yields, 'food' | 'production' | 'gold'> {
  if (tile.district === 'urban') return { food: 0, production: 0, gold: 0 };
  return {
    food:
      TERRAIN[tile.terrain].food +
      (['wheat', 'deer', 'fish'].includes(tile.resource ?? '') ? 1 : 0) +
      (['farm', 'fishery'].includes(tile.improvement ?? '') ? 2 : 0),
    production:
      TERRAIN[tile.terrain].production +
      (tile.resource === 'iron' ? 1 : 0) +
      (['mine', 'lumber'].includes(tile.improvement ?? '') ? 2 : 0),
    gold: tile.resource === 'gold' ? 3 : 0,
  };
}
function baseYields(state: GameState, city: City): Yields {
  const player = state.players[city.owner],
    developed = state.tiles.filter((t) => t.settlementId === city.id && t.district);
  const y: Yields = {
    food: 3,
    production: 4,
    gold: 3 + city.population,
    science: 2 + city.population,
    culture: 1,
  };
  for (const tile of developed) {
    const v = tileYields(tile);
    y.food += v.food;
    y.production += v.production;
    y.gold += v.gold;
    const workers = tile.specialists ?? 0;
    y.science += workers * 2;
    y.culture += workers * 2;
    y.food -= workers * 2;
    for (const building of tile.buildings ?? []) {
      const data = BUILDINGS[building];
      const yieldType =
        data.yieldType ??
        ({ granary: 'food', library: 'science', monument: 'culture', market: 'gold' } as const)[
          building as 'granary' | 'library' | 'monument' | 'market'
        ];
      if (yieldType) y[yieldType] += buildingAdjacency(state, tile, building) * (1 + workers * 0.5);
    }
  }
  y.food -= city.population;
  if (city.buildings.includes('granary')) y.food += 3;
  if (city.buildings.includes('library')) y.science += 4;
  if (city.buildings.includes('monument')) y.culture += 3;
  if (city.buildings.includes('market')) y.gold += 6;
  for (const b of city.buildings) {
    const data = BUILDINGS[b];
    if (data.yieldType) y[data.yieldType] += data.yieldAmount ?? 0;
  }
  if (player.techs.includes('writing')) y.science++;
  if (player.techs.includes('mathematics')) y.science += 3;
  if (player.techs.includes('masonry')) y.production++;
  if (player.techs.includes('engineering')) y.production += 3;
  if (player.techs.includes('currency')) y.gold += 2;
  if (player.techs.includes('philosophy')) y.culture += 2;
  if (player.techs.includes('humanism')) y.culture += 4;
  if (player.techs.includes('electricity')) y.science += 5;
  if (player.techs.includes('combustion')) y.production += 2;
  governanceYields(player, city, y);
  for (const [id, assigned] of Object.entries(player.resourceAssignments))
    if (assigned === city.id) {
      const resource = state.tiles[Number(id)]?.resource;
      if (resource)
        for (const [key, value] of Object.entries(RESOURCE_BONUSES[resource].yields))
          y[key as keyof Yields] += value;
    }
  if (city.kind === 'town') {
    if (city.focus === 'farming') y.food += 4;
    if (city.focus === 'mining') y.production += 4;
    if (city.focus === 'trade') y.gold += 6;
  }
  const happiness = settlementHappiness(state, city);
  const multiplier =
    (happiness < 0 ? Math.max(0.4, 1 + happiness * 0.03) : 1) *
    (city.celebrationTurns > 0 ? 1.2 : 1);
  for (const key of Object.keys(y) as (keyof Yields)[])
    y[key] = Math.max(key === 'food' ? 0 : 1, Math.floor(y[key] * multiplier));
  return y;
}
export function townSupply(state: GameState, town: City) {
  return town.kind === 'town' && town.focus !== 'growth' && suppliedCity(state, town)
    ? Math.max(0, baseYields(state, town).food)
    : 0;
}
export function cityYields(state: GameState, city: City): Yields {
  const y = baseYields(state, city);
  if (city.kind === 'town') {
    y.gold += y.production;
    y.production = 0;
    if (city.focus !== 'growth') y.food = 0;
  } else
    for (const town of state.cities.filter(
      (c) => c.owner === city.owner && c.kind === 'town' && c.focus !== 'growth',
    ))
      if (suppliedCity(state, town)?.id === city.id) y.food += townSupply(state, town);
  return y;
}
export function tickHappiness(state: GameState, city: City) {
  if (city.celebrationTurns > 0) {
    city.celebrationTurns--;
    return false;
  }
  city.celebrationProgress = Math.max(
    0,
    city.celebrationProgress + settlementHappiness(state, city),
  );
  if (city.celebrationProgress < 100) return false;
  city.celebrationProgress -= 100;
  city.celebrationTurns = 10;
  return true;
}
