import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  newGame,
  distance,
  serialize,
  deserialize,
  endTurn,
  transitionAge,
  tickAge,
  AGE_LENGTH,
  addUnit,
  canSettle,
  settle,
  availableProducts,
  setProduction,
  purchaseProduct,
  cityYields,
  allocateGrowth,
  growthSites,
  buildingSites,
  placeBuilding,
  buildingAdjacency,
  specialistSites,
  availableResources,
  resourceSlots,
  assignResource,
  promoteTown,
  promotionCost,
  setTownFocus,
  townSupply,
  settlementHappiness,
  settlementLimit,
  choosePolicy,
  policySlots,
  chooseCivic,
  availableTechs,
  CULTURE_TARGET,
  checkVictory,
  type GameState,
} from '../src/engine';

function foundTown(s: GameState) {
  const settler = addUnit(s, 0, 'settler', s.cities[0].tile);
  const target = s.tiles.find((t) => {
    settler.tile = t.id;
    return canSettle(s, settler);
  })!;
  settler.tile = target.id;
  assert.equal(settle(s, settler.id), null);
  return s.cities.at(-1)!;
}
function addCitizen(s: GameState, cityId = s.cities[0].id) {
  const c = s.cities.find((c) => c.id === cityId)!;
  c.population++;
  c.pendingGrowth++;
  return c;
}
function assertSave(s: GameState) {
  assert.equal(serialize(deserialize(serialize(s))), serialize(s));
}

test('real version-one save migrates without losing cities, units, or treasury', () => {
  const text = readFileSync(new URL('./fixtures/legacy-v1.json', import.meta.url), 'utf8');
  const old = JSON.parse(text),
    s = deserialize(text);
  assert.equal(s.version, 2);
  assert.equal(s.turn, old.turn);
  assert.deepEqual(s.units, old.units);
  assert.deepEqual(
    s.cities.map((c) => [c.id, c.population, c.buildings]),
    old.cities.map((c: any) => [c.id, c.population, c.buildings]),
  );
  assert.equal(s.players[0].gold, old.players[0].gold);
  assert.ok(s.cities.every((c) => c.kind === 'city'));
  assertSave(s);
  endTurn(s);
  assertSave(s);
});

test('population expands adjacent rural districts and supports urban specialists', () => {
  const s = newGame(),
    c = addCitizen(s),
    center = s.tiles[c.tile];
  const site = growthSites(s, c).find((t) => t.terrain === 'grassland')!;
  assert.equal(allocateGrowth(s, c.id, site.id), null);
  assert.equal(site.district, 'rural');
  assert.equal(site.improvement, 'farm');
  assert.equal(site.settlementId, c.id);
  assert.ok(allocateGrowth(s, c.id, site.id));
  assert.ok(placeBuilding(s, c, 'monument', center.id));
  assert.ok(placeBuilding(s, c, 'granary', center.id));
  assert.ok(!buildingSites(s, c, 'library').some((t) => t.id === center.id));
  addCitizen(s);
  assert.ok(specialistSites(s, c).includes(center));
  assert.equal(allocateGrowth(s, c.id, center.id, true), null);
  assert.equal(center.specialists, 1);
  assert.equal(c.pendingGrowth, 0);
  assertSave(s);
});

test('urban conversion removes the rural improvement and resource allocation, and adds adjacency', () => {
  const s = newGame(),
    c = s.cities[0];
  const rural = s.tiles.find((t) => t.settlementId === c.id && t.district === 'rural')!;
  rural.resource = 'gold';
  assert.equal(assignResource(s, rural.id, c.id), null);
  assert.ok(placeBuilding(s, c, 'monument', rural.id));
  assert.equal(rural.district, 'urban');
  assert.equal(rural.improvement, undefined);
  assert.equal(s.players[0].resourceAssignments[rural.id], undefined);
  assert.equal(buildingAdjacency(s, s.tiles[c.tile], 'library'), 1);
  assertSave(s);
});

test('project switching preserves work and purchases validate funds before changing the map', () => {
  const s = newGame(),
    c = s.cities[0];
  c.progress = 17;
  assert.equal(setProduction(s, c.id, 'warrior'), null);
  assert.equal(setProduction(s, c.id, 'monument', c.tile), null);
  assert.equal(c.progress, 17);
  const before = serialize(s);
  assert.ok(purchaseProduct(s, c.id, 'monument', c.tile));
  assert.equal(serialize(s), before);
  s.players[0].gold = 1000;
  assert.equal(purchaseProduct(s, c.id, 'monument', c.tile), null);
  assert.equal(s.players[0].gold, 880);
  assert.ok(s.tiles[c.tile].buildings?.includes('monument'));
  assert.ok(!availableProducts(s, c).includes('builder'));
  assertSave(s);
});

test('settlers create towns that convert production to gold and can be promoted', () => {
  const s = newGame(),
    town = foundTown(s);
  assert.equal(town.kind, 'town');
  assert.equal(cityYields(s, town).production, 0);
  assert.ok(cityYields(s, town).gold > 3);
  assert.ok(setProduction(s, town.id, 'warrior'));
  assert.ok(promoteTown(s, town.id));
  const cost = promotionCost(s, town);
  s.players[0].gold = cost;
  assert.equal(promoteTown(s, town.id), null);
  assert.equal(town.kind, 'city');
  assert.equal(s.players[0].gold, 0);
  assert.ok(cityYields(s, town).production > 0);
  assertSave(s);
});

test('specialized towns stop growing and supply a nearby city', () => {
  const s = newGame(),
    town = foundTown(s),
    capital = s.cities[0];
  assert.ok(setTownFocus(s, town.id, 'farming'));
  town.population = 4;
  for (const tile of s.tiles)
    if (distance(tile, s.tiles[capital.tile]) <= 8) {
      tile.terrain = 'grassland';
      tile.revealed = true;
    }
  const before = cityYields(s, capital).food;
  assert.equal(setTownFocus(s, town.id, 'farming'), null);
  assert.equal(cityYields(s, town).food, 0);
  assert.ok(townSupply(s, town) > 0);
  assert.equal(cityYields(s, capital).food, before + townSupply(s, town));
  assertSave(s);
});

test('resource assignments obey slots, ownership and removal', () => {
  const s = newGame(),
    c = s.cities[0];
  const sites = s.tiles.filter(
    (t) => t.settlementId === c.id && t.id !== c.tile && t.terrain !== 'mountain',
  );
  for (const t of sites) {
    t.district = 'rural';
    t.improvement = 'farm';
    t.resource = 'wheat';
  }
  const limit = resourceSlots(s, c);
  assert.ok(sites.length > limit);
  for (const t of sites.slice(0, limit)) assert.equal(assignResource(s, t.id, c.id), null);
  assert.ok(assignResource(s, sites[limit].id, c.id));
  assert.ok(assignResource(s, sites[0].id, s.cities[1].id));
  const food = cityYields(s, c).food;
  assert.equal(assignResource(s, sites[0].id, null), null);
  assert.equal(cityYields(s, c).food, food - 2);
  assertSave(s);
});

test('civics unlock independent policies and extra slots, without duplicate policies', () => {
  const s = newGame(),
    p = s.players[0],
    c = s.cities[0];
  assert.ok(chooseCivic(s, 'nationalism'));
  assert.ok(choosePolicy(s, 0, 'tradition'));
  for (let i = 0; i < 10 && !p.civics.includes('chiefdom'); i++) endTurn(s);
  assert.ok(p.civics.includes('chiefdom'));
  const culture = cityYields(s, c).culture;
  assert.equal(choosePolicy(s, 0, 'tradition'), null);
  assert.equal(cityYields(s, c).culture, culture + 2);
  assert.ok(choosePolicy(s, 1, 'tradition'));
  assert.equal(chooseCivic(s, 'citizenship'), null);
  for (let i = 0; i < 15 && !p.civics.includes('citizenship'); i++) endTurn(s);
  assert.equal(policySlots(p), 3);
  const limit = settlementLimit(p);
  assert.equal(choosePolicy(s, 2, 'surveyors'), null);
  assert.equal(settlementLimit(p), limit + 1);
  assertSave(s);
});

test('negative happiness reduces yields and contented settlements celebrate', () => {
  const s = newGame(),
    c = s.cities[0];
  c.celebrationProgress = 99;
  const before = cityYields(s, c);
  endTurn(s);
  assert.equal(c.celebrationTurns, 10);
  assert.ok(cityYields(s, c).gold > before.gold);
  c.celebrationTurns = 0;
  c.population = 50;
  assert.ok(settlementHappiness(s, c) < 0);
  assert.ok(cityYields(s, c).production < before.production);
});

test('age boundary pauses commands and transitions preserve the leader and districts', () => {
  const s = newGame(73421, { leaderId: 'elara', civilization: 'verdant' }),
    c = s.cities[0],
    town = foundTown(s);
  s.players[0].gold = 1000;
  promoteTown(s, town.id);
  placeBuilding(s, c, 'monument', c.tile);
  s.players[0].legacyPoints = 2;
  s.ageTurn = AGE_LENGTH - 1;
  assert.equal(tickAge(s), true);
  const before = serialize(s);
  endTurn(s);
  assert.equal(serialize(s), before);
  assert.ok(setProduction(s, c.id, 'warrior'));
  assert.ok(transitionAge(s, 'aurelia', null));
  assert.equal(transitionAge(s, 'celestial', 'science'), null);
  assert.equal(s.age, 1);
  assert.equal(s.players[0].leaderId, 'elara');
  assert.equal(s.players[0].civilization, 'celestial');
  assert.equal(s.players[0].legacies[0].civilization, 'verdant');
  assert.ok(s.players[0].legacyBonuses.includes('science'));
  assert.equal(c.kind, 'city');
  assert.equal(town.kind, 'town');
  assert.ok(s.tiles[c.tile].buildings?.includes('monument'));
  assert.ok(availableTechs(s.players[0]).some((t) => t.id === 'cartography'));
  assertSave(s);
});

test('old quick-win thresholds no longer end an Antiquity campaign', () => {
  const s = newGame();
  s.players[0].culture = CULTURE_TARGET;
  placeBuilding(s, s.cities[0], 'observatory', s.cities[0].tile);
  checkVictory(s);
  assert.equal(s.winner, null);
});

test('save import rejects invalid district, policy and age ownership data', () => {
  for (const mutate of [
    (s: GameState) => {
      s.tiles[s.cities[0].tile].buildings = ['granary', 'library', 'monument'];
    },
    (s: GameState) => {
      s.players[0].policies = ['tradition'];
    },
    (s: GameState) => {
      s.players[0].age = 2;
    },
    (s: GameState) => {
      s.players[0].resourceAssignments[0] = s.cities[1].id;
    },
  ]) {
    const s = newGame();
    mutate(s);
    assert.throws(() => deserialize(serialize(s)));
  }
});
