import { AGE_LENGTH, BUILDINGS, TECHS, UNITS, type Age, type GameState } from './catalog';
import { CIVICS, CIVILIZATIONS, LEADERS, LEGACY_PATHS, POLICIES, policySlots } from './governance';
import { initializeSettlement, availableResources } from './settlements';
import { commanderCapacity, COMMANDER_PROMOTIONS, deployed, packedUnits } from './warfare';
import { AGREEMENTS } from './diplomaticSystems';
import { distance } from './hex';
import { INDEPENDENT_KINDS } from './independents';

export function upgradeLegacySave(state: GameState) {
  const age = Math.min(
    2,
    Math.max(
      0,
      ...state.players.flatMap((p) =>
        [...p.techs, ...(p.research ? [p.research] : [])].map(
          (id) => TECHS.find((t) => t.id === id)?.era ?? 0,
        ),
      ),
    ),
  ) as Age;
  state.version = 2;
  state.age = age;
  state.ageTurn = Math.min(AGE_LENGTH - 1, Math.max(0, state.turn - 1 - age * AGE_LENGTH));
  state.ageProgress = Math.floor((state.ageTurn / AGE_LENGTH) * 100);
  state.transition = null;
  for (const p of state.players) {
    p.age = age;
    p.leaderId = LEADERS[p.id].id;
    p.civilization = CIVILIZATIONS.filter((c) => c.age === age)[p.id].id;
    p.name = CIVILIZATIONS.find((c) => c.id === p.civilization)!.name;
    p.civic = CIVICS.find((c) => c.age === age && c.requires.length === 0)!.id;
    p.civicProgress = 0;
    p.civics = [];
    p.policies = [];
    p.influence = 25;
    p.resourceAssignments = {};
    p.legacies = [];
    p.legacyPoints = 0;
    p.legacyBonuses = [];
  }
  for (const city of state.cities) {
    initializeSettlement(state, city, true);
    const developed = state.tiles.filter((t) => t.settlementId === city.id && t.district).length;
    city.pendingGrowth = Math.max(0, city.population - developed);
  }
  state.events.unshift({
    turn: state.turn,
    type: 'info',
    text: 'Your saved empire was upgraded with towns, districts, civic research, and campaign ages. Existing cities and progress were retained.',
  });
}
export function validateCampaign(state: GameState) {
  const fail = () => {
    throw new Error('The campaign development data in this save is invalid.');
  };
  const count = (v: unknown, max = 1e7) =>
    typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
  const record = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v);
  if (state.tradeRoutes !== undefined && !Array.isArray(state.tradeRoutes)) fail();
  const entityIds = new Set([...state.units, ...state.cities].map((e) => e.id));
  for (const route of state.tradeRoutes ?? []) {
    if (
      !route ||
      !count(route.id) ||
      route.id >= state.nextId ||
      entityIds.has(route.id) ||
      !state.players.some((p) => p.id === route.owner) ||
      !state.players.some((p) => p.id === route.partner) ||
      !count(route.remaining, 25) ||
      route.remaining === 0 ||
      !Array.isArray(route.path) ||
      route.path.length < 2 ||
      route.path.length > 36 ||
      route.path.some((id) => !count(id, state.tiles.length - 1))
    )
      fail();
    entityIds.add(route.id);
    const origin = state.cities.find((c) => c.id === route.origin),
      destination = state.cities.find((c) => c.id === route.destination);
    if (
      !origin ||
      !destination ||
      origin.owner !== route.owner ||
      destination.owner !== route.partner ||
      route.path[0] !== origin.tile ||
      route.path.at(-1) !== destination.tile ||
      new Set(route.path).size !== route.path.length ||
      route.path.some(
        (id, i) => i > 0 && distance(state.tiles[id], state.tiles[route.path[i - 1]]) !== 1,
      )
    )
      fail();
  }
  for (const relation of state.relations) {
    if (
      relation.agreements !== undefined &&
      (!Array.isArray(relation.agreements) ||
        new Set(relation.agreements.map((a) => a?.kind)).size !== relation.agreements.length ||
        relation.agreements.some(
          (a) =>
            !a ||
            !AGREEMENTS.some((rule) => rule.id === a.kind) ||
            !count(a.remaining, 25) ||
            a.remaining === 0 ||
            typeof a.supported !== 'boolean',
        ))
    )
      fail();
    if (
      relation.warSupport !== undefined &&
      (!Number.isInteger(relation.warSupport) || Math.abs(relation.warSupport) > 6)
    )
      fail();
    if (relation.warTurns !== undefined && !count(relation.warTurns, 10000)) fail();
    if (relation.sanctionsTurns !== undefined && !count(relation.sanctionsTurns, 10)) fail();
    if (
      (relation.sanctionsTurns ?? 0) > 0 &&
      ![0, relation.player].includes(relation.sanctionedBy!)
    )
      fail();
    if (
      relation.offer !== undefined &&
      (!AGREEMENTS.some((a) => a.id === relation.offer) || !count(relation.offerTurn))
    )
      fail();
  }
  if (state.independentPowers !== undefined && !Array.isArray(state.independentPowers)) fail();
  const powerTiles = new Set<number>();
  const owners = (v: unknown): v is number[] =>
    Array.isArray(v) && new Set(v).size === v.length && v.every((id) => [0, 1, 2].includes(id));
  for (const power of state.independentPowers ?? []) {
    if (
      !power ||
      !count(power.id) ||
      power.id >= state.nextId ||
      entityIds.has(power.id) ||
      !count(power.tile, state.tiles.length - 1) ||
      powerTiles.has(power.tile) ||
      typeof power.name !== 'string' ||
      !power.name.trim() ||
      power.name.length > 80 ||
      !Object.hasOwn(INDEPENDENT_KINDS, power.kind) ||
      !['welcoming', 'hostile'].includes(power.temperament) ||
      !count(power.hp, 100) ||
      power.hp === 0 ||
      !owners(power.metBy) ||
      !owners(power.hostileTo) ||
      !record(power.standing) ||
      !record(power.envoys) ||
      !count(power.suzerainTurns) ||
      !count(power.levyCooldown, 15)
    )
      fail();
    entityIds.add(power.id);
    powerTiles.add(power.tile);
    const center = state.tiles[power.tile];
    if (
      center.owner !== null ||
      center.independentId !== power.id ||
      ['ocean', 'mountain'].includes(center.terrain) ||
      state.cities.some((c) => c.tile === power.tile) ||
      state.units.some((u) => u.tile === power.tile)
    )
      fail();
    for (const [id, value] of Object.entries(power.standing))
      if (!['0', '1', '2'].includes(id) || !count(value, 200)) fail();
    for (const [id, value] of Object.entries(power.envoys))
      if (
        !['0', '1', '2'].includes(id) ||
        !count(value, 10) ||
        (Number(value) > 0 &&
          (!power.metBy.includes(Number(id)) || power.hostileTo.includes(Number(id))))
      )
        fail();
    if (
      power.suzerain !== null &&
      (![0, 1, 2].includes(power.suzerain) ||
        !power.metBy.includes(power.suzerain) ||
        power.hostileTo.includes(power.suzerain) ||
        (power.standing[power.suzerain] ?? 0) < 100)
    )
      fail();
    if (power.suzerain === null && power.suzerainTurns !== 0) fail();
  }
  if (
    ![0, 1, 2].includes(state.age) ||
    !count(state.ageTurn, 10000) ||
    !count(state.ageProgress, 100) ||
    !(
      state.transition === null ||
      (record(state.transition) &&
        state.transition.from === state.age &&
        state.transition.to === state.age + 1 &&
        state.transition.to <= 2)
    )
  )
    fail();
  for (const p of state.players) {
    if (
      p.age !== state.age ||
      !LEADERS.some((l) => l.id === p.leaderId) ||
      !CIVILIZATIONS.some((c) => c.id === p.civilization && c.age === p.age) ||
      !Array.isArray(p.civics) ||
      p.civics.some((id) => !CIVICS.some((c) => c.id === id)) ||
      new Set(p.civics).size !== p.civics.length ||
      !count(p.civicProgress) ||
      !(
        p.civic === null ||
        CIVICS.some(
          (c) =>
            c.id === p.civic &&
            c.age <= p.age &&
            !p.civics.includes(c.id) &&
            c.requires.every((r) => p.civics.includes(r)),
        )
      ) ||
      !Array.isArray(p.policies) ||
      p.policies.length > policySlots(p) ||
      p.policies.some(
        (id) => id !== '' && !POLICIES.some((c) => c.id === id && p.civics.includes(c.civic)),
      ) ||
      new Set(p.policies.filter(Boolean)).size !== p.policies.filter(Boolean).length ||
      !count(p.influence) ||
      !record(p.resourceAssignments) ||
      !count(p.legacyPoints) ||
      !Array.isArray(p.legacyBonuses) ||
      p.legacyBonuses.some((b) => !LEGACY_PATHS.includes(b)) ||
      !Array.isArray(p.legacies)
    )
      fail();
    for (const [id, city] of Object.entries(p.resourceAssignments)) {
      const tile = state.tiles[Number(id)];
      if (
        !tile ||
        !availableResources(state, p.id).some((t) => t.id === tile.id) ||
        !tile.resource ||
        tile.district !== 'rural' ||
        !state.cities.some((c) => c.owner === p.id && c.id === city)
      )
        fail();
    }
    for (const legacy of p.legacies)
      if (
        !legacy ||
        ![0, 1, 2].includes(legacy.age) ||
        !count(legacy.points, 12) ||
        !CIVILIZATIONS.some((c) => c.id === legacy.civilization && c.age === legacy.age) ||
        !record(legacy.milestones) ||
        LEGACY_PATHS.some((path) => !count(legacy.milestones[path], 3))
      )
        fail();
  }
  for (const unit of state.units) {
    if (unit.levyOrigin !== undefined || unit.levyTurns !== undefined) {
      if (
        !(state.independentPowers ?? []).some((p) => p.id === unit.levyOrigin) ||
        !count(unit.levyTurns, 10) ||
        unit.levyTurns === 0 ||
        !['warrior', 'infantry'].includes(unit.kind)
      )
        fail();
    }
    if (unit.homeCityId !== undefined && !state.cities.some((c) => c.id === unit.homeCityId))
      fail();
    if (unit.experience !== undefined && !count(unit.experience)) fail();
    if (
      unit.promotions !== undefined &&
      (!Array.isArray(unit.promotions) ||
        new Set(unit.promotions).size !== unit.promotions.length ||
        unit.promotions.some((id) => !COMMANDER_PROMOTIONS.some((p) => p.id === id)) ||
        unit.kind !== 'commander')
    )
      fail();
    if (unit.commanderId !== undefined) {
      const commander = state.units.find((c) => c.id === unit.commanderId);
      if (
        !commander ||
        commander.kind !== 'commander' ||
        commander.owner !== unit.owner ||
        !deployed(commander) ||
        unit.kind === 'commander' ||
        UNITS[unit.kind].strength === 0 ||
        UNITS[unit.kind].domain === 'sea' ||
        unit.tile !== commander.tile ||
        unit.moves !== 0
      )
        fail();
    }
    if (unit.kind === 'commander' && packedUnits(state, unit).length > commanderCapacity(unit))
      fail();
  }
  for (const c of state.cities) {
    if (
      !['town', 'city'].includes(c.kind) ||
      !['growth', 'farming', 'mining', 'trade', 'military'].includes(c.focus) ||
      !count(c.pendingGrowth, c.population) ||
      !count(c.celebrationProgress) ||
      !count(c.celebrationTurns, 10) ||
      !record(c.projectProgress) ||
      Object.entries(c.projectProgress).some(
        ([id, value]) =>
          !(Object.hasOwn(UNITS, id) || Object.hasOwn(BUILDINGS, id)) || !count(value),
      ) ||
      !(
        c.projectTile === null ||
        (count(c.projectTile, state.tiles.length - 1) &&
          state.tiles[c.projectTile].settlementId === c.id)
      )
    )
      fail();
    const center = state.tiles[c.tile];
    if (center.settlementId !== c.id || center.district !== 'urban') fail();
    const placed = state.tiles
      .filter((t) => t.settlementId === c.id)
      .flatMap((t) => t.buildings ?? []);
    if (
      placed.length !== c.buildings.length ||
      new Set(placed).size !== placed.length ||
      placed.some((b) => !c.buildings.includes(b))
    )
      fail();
  }
  for (const tile of state.tiles) {
    if (tile.independentId !== undefined) {
      const power = state.independentPowers?.find((p) => p.id === tile.independentId);
      if (
        !power ||
        distance(tile, state.tiles[power.tile]) > 1 ||
        tile.owner !== null ||
        tile.settlementId !== undefined ||
        tile.district !== undefined
      )
        fail();
    }
    if (tile.settlementId !== undefined) {
      const city = state.cities.find((c) => c.id === tile.settlementId);
      if (!city || tile.owner !== city.owner) fail();
    }
    if (tile.district !== undefined && !['rural', 'urban'].includes(tile.district)) fail();
    if (tile.district !== undefined && tile.settlementId === undefined) fail();
    if (
      tile.buildings !== undefined &&
      (!Array.isArray(tile.buildings) ||
        tile.buildings.length > 2 ||
        tile.buildings.some((b) => !Object.hasOwn(BUILDINGS, b)) ||
        tile.district !== 'urban')
    )
      fail();
    if (
      tile.specialists !== undefined &&
      (!count(tile.specialists, 2) ||
        tile.district !== 'urban' ||
        (tile.buildings?.length ?? 0) !== 2)
    )
      fail();
  }
}
