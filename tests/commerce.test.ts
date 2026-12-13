import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newGame,
  addUnit,
  neighbors,
  diplomacy,
  empireYields,
  proposeAgreement,
  supportAgreement,
  influenceAction,
  hasAgreement,
  tickDiplomacy,
  warWeariness,
  endTurn,
  moveUnit,
  serialize,
  deserialize,
  establishTradeRoute,
  importedResources,
  tradeYields,
  tradePath,
  routeActive,
  assignResource,
  cancelTradeRoute,
  plunderTradeRoute,
  cityYields,
  type GameState,
} from '../src/engine';

function connectedWorld() {
  const s = newGame();
  s.units = [];
  for (const t of s.tiles) {
    t.terrain = 'grassland';
    t.revealed = true;
  }
  for (const r of s.relations) r.met = true;
  const from = s.cities[0],
    to = s.cities[1];
  const merchant = addUnit(s, 0, 'merchant', neighbors(s, s.tiles[to.tile])[0].id);
  merchant.homeCityId = from.id;
  return { s, from, to, merchant };
}
function valid(s: GameState) {
  assert.equal(serialize(deserialize(serialize(s))), serialize(s));
}

test('agreements spend influence on both sides and support boosts their shared yield', () => {
  const s = newGame();
  s.relations[0].met = true;
  s.players.forEach((p) => (p.influence = 100));
  const before = empireYields(s).science;
  assert.equal(proposeAgreement(s, 1, 'research'), null);
  assert.equal(s.players[0].influence, 80);
  assert.equal(s.players[1].influence, 80);
  assert.equal(empireYields(s).science, before + 3);
  assert.equal(supportAgreement(s, 1, 'research'), null);
  assert.equal(empireYields(s).science, before + 5);
  assert.equal(s.players[0].influence, 70);
  assert.ok(supportAgreement(s, 1, 'research'));
  for (let i = 0; i < 15; i++) tickDiplomacy(s);
  assert.equal(empireYields(s).science, before);
  valid(s);
});

test('alliances require friendship and are canceled immediately by war', () => {
  const s = newGame();
  s.relations[0].met = true;
  s.players.forEach((p) => (p.influence = 100));
  const before = serialize(s);
  assert.ok(proposeAgreement(s, 1, 'alliance'));
  assert.equal(serialize(s), before);
  s.relations[0].favor = 60;
  assert.equal(proposeAgreement(s, 1, 'alliance'), null);
  assert.ok(hasAgreement(s, 0, 1, 'alliance'));
  assert.equal(diplomacy(s, 1, 'war'), null);
  assert.equal(s.relations[0].agreements?.length, 0);
  valid(s);
});

test('AI offers wait for a player decision without spending human influence', () => {
  const s = newGame();
  s.turn = 8;
  s.relations[0].met = true;
  s.players.forEach((p) => (p.influence = 100));
  endTurn(s);
  assert.equal(s.relations[0].offer, 'research');
  assert.ok(s.players[0].influence > 100);
  assert.equal(s.relations[0].agreements?.length ?? 0, 0);
  assert.equal(proposeAgreement(s, 1, 'research'), null);
  assert.equal(s.relations[0].offer, undefined);
  valid(s);
});

test('sanctions reduce the target economy and war support offsets exhaustion', () => {
  const s = newGame();
  s.relations[0].met = true;
  s.players[0].influence = 100;
  const gold = empireYields(s, 1).gold;
  assert.equal(influenceAction(s, 1, 'sanction'), null);
  assert.equal(empireYields(s, 1).gold, gold - 4);
  assert.equal(empireYields(s).gold, empireYields(newGame()).gold);
  diplomacy(s, 1, 'war');
  s.relations[0].warTurns = 20;
  const weary = warWeariness(s, 0);
  assert.equal(influenceAction(s, 1, 'war-support'), null);
  assert.equal(s.relations[0].warSupport, 2);
  assert.equal(warWeariness(s, 0), weary - 2);
  assert.ok(warWeariness(s, 1) > weary);
  valid(s);
});

test('open borders permit peaceful settlement entry without triggering combat', () => {
  const { s, to, merchant } = connectedWorld();
  s.units = [];
  const visitor = addUnit(s, 0, 'warrior', merchant.tile);
  assert.ok(moveUnit(s, visitor.id, to.tile));
  assert.equal(proposeAgreement(s, 1, 'open-borders'), null);
  assert.equal(moveUnit(s, visitor.id, to.tile), null);
  assert.equal(visitor.tile, to.tile);
  assert.equal(to.owner, 1);
  assert.equal(to.hp, 100);
  valid(s);
});

test('a merchant creates a traversable foreign route and imports assignable resources', () => {
  const { s, from, to, merchant } = connectedWorld();
  const resource = s.tiles.find((t) => t.settlementId === to.id && t.district === 'rural')!;
  resource.resource = 'iron';
  assert.equal(establishTradeRoute(s, merchant.id, to.id), null);
  assert.ok(!s.units.includes(merchant));
  const route = s.tradeRoutes![0];
  assert.equal(route.path[0], from.tile);
  assert.equal(route.path.at(-1), to.tile);
  assert.equal(tradeYields(s, 0).gold, 5);
  assert.equal(tradeYields(s, 1).gold, 2);
  assert.ok(importedResources(s, 0).includes(resource));
  const production = cityYields(s, from).production;
  assert.equal(assignResource(s, resource.id, from.id), null);
  assert.equal(cityYields(s, from).production, production + 2);
  valid(s);
});

test('route capacity, path barriers and war validate and clean imports', () => {
  const { s, from, to, merchant } = connectedWorld();
  const around = neighbors(s, s.tiles[from.tile]);
  around.forEach((t) => (t.terrain = 'mountain'));
  assert.equal(tradePath(s, from, to, 0), null);
  assert.ok(establishTradeRoute(s, merchant.id, to.id));
  around.forEach((t) => (t.terrain = 'grassland'));
  assert.equal(establishTradeRoute(s, merchant.id, to.id), null);
  const other = addUnit(s, 0, 'merchant', neighbors(s, s.tiles[s.cities[2].tile])[0].id);
  other.homeCityId = from.id;
  assert.ok(establishTradeRoute(s, other.id, s.cities[2].id));
  const resource = importedResources(s, 0)[0];
  assert.ok(resource);
  assignResource(s, resource.id, from.id);
  assert.equal(diplomacy(s, 1, 'war'), null);
  assert.equal(s.tradeRoutes!.length, 0);
  assert.equal(s.players[0].resourceAssignments[resource.id], undefined);
  valid(s);
});

test('a hostile army blocks a third-party trade route and can plunder it', () => {
  const { s, from, to } = connectedWorld();
  s.units = [];
  const merchant = addUnit(s, 1, 'merchant', neighbors(s, s.tiles[s.cities[2].tile])[0].id);
  merchant.homeCityId = to.id;
  assert.equal(establishTradeRoute(s, merchant.id, s.cities[2].id, 1), null);
  const route = s.tradeRoutes![0];
  const raider = addUnit(s, 0, 'warrior', route.path[1]);
  diplomacy(s, 1, 'war');
  assert.equal(routeActive(s, route), false);
  assert.equal(tradeYields(s, 1).gold, 0);
  const gold = s.players[0].gold;
  assert.equal(plunderTradeRoute(s, route.id, raider.id), null);
  assert.equal(s.players[0].gold, gold + 60);
  assert.equal(raider.moves, 0);
  assert.equal(s.tradeRoutes!.length, 0);
  valid(s);
});

test('canceling trade removes foreign resource assignments without invalidating a save', () => {
  const { s, from, to, merchant } = connectedWorld();
  establishTradeRoute(s, merchant.id, to.id);
  const resource = importedResources(s, 0)[0];
  assignResource(s, resource.id, from.id);
  assert.equal(cancelTradeRoute(s, s.tradeRoutes![0].id), null);
  assert.equal(s.players[0].resourceAssignments[resource.id], undefined);
  valid(s);
});

test('an expiring route pays its final turn and then removes its imports', () => {
  const { s, from, to, merchant } = connectedWorld();
  establishTradeRoute(s, merchant.id, to.id);
  const resource = importedResources(s, 0)[0];
  assignResource(s, resource.id, from.id);
  s.tradeRoutes![0].remaining = 1;
  const gold = s.players[0].gold,
    income = empireYields(s).gold;
  endTurn(s);
  assert.equal(s.players[0].gold, gold + income);
  assert.equal(s.tradeRoutes!.filter((r) => r.owner === 0).length, 0);
  assert.equal(s.players[0].resourceAssignments[resource.id], undefined);
  valid(s);
});

test('import rejects teleporting trade routes and invalid diplomatic agreements', () => {
  const { s, to, merchant } = connectedWorld();
  establishTradeRoute(s, merchant.id, to.id);
  const broken = structuredClone(s);
  broken.tradeRoutes![0].path.splice(1, 2);
  assert.throws(() => deserialize(serialize(broken)));
  s.relations[0].agreements = [{ kind: 'research', remaining: 100, supported: false }];
  assert.throws(() => deserialize(serialize(s)));
});
