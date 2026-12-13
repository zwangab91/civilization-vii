import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newGame,
  addUnit,
  tileAt,
  neighbors,
  distance,
  rangedTargets,
  rangedAttack,
  combatPreview,
  moveUnit,
  reachable,
  strength,
  packUnit,
  packedUnits,
  deployUnit,
  deploymentSites,
  promoteCommander,
  commanderCapacity,
  promotionCostCommander,
  unitMoves,
  removeUnit,
  availableProducts,
  purchaseProduct,
  endTurn,
  serialize,
  deserialize,
  CIVILIZATIONS,
  transitionAge,
  type GameState,
  type UnitKind,
} from '../src/engine';

function battlefield() {
  const s = newGame();
  s.units = [];
  s.relations[0].met = true;
  s.relations[0].status = 'war';
  const center = s.tiles[s.cities[0].tile];
  for (const tile of s.tiles)
    if (distance(tile, center) <= 5) {
      tile.terrain = 'grassland';
      tile.revealed = true;
    }
  const at = (q: number, r: number) => tileAt(s, center.q + q, center.r + r)!;
  const unit = (owner: number, kind: UnitKind, q: number, r: number) =>
    addUnit(s, owner, kind, at(q, r).id);
  return { s, at, unit };
}
function valid(s: GameState) {
  assert.equal(serialize(deserialize(serialize(s))), serialize(s));
}

test('ranged attacks require war, range and line of sight and cause no retaliation', () => {
  const { s, at, unit } = battlefield(),
    archer = unit(0, 'archer', 0, 0),
    enemy = unit(1, 'warrior', 2, 0);
  s.relations[0].status = 'peace';
  assert.ok(rangedAttack(s, archer.id, enemy.tile));
  s.relations[0].status = 'war';
  at(1, 0).terrain = 'mountain';
  assert.equal(rangedTargets(s, archer).length, 0);
  at(1, 0).terrain = 'grassland';
  assert.ok(rangedTargets(s, archer).some((t) => t.id === enemy.tile));
  assert.equal(rangedAttack(s, archer.id, enemy.tile), null);
  assert.ok(enemy.hp < 100);
  assert.equal(archer.hp, 100);
  assert.equal(archer.moves, 0);
  assert.equal(archer.tile, at(0, 0).id);
  assert.ok(rangedAttack(s, archer.id, enemy.tile));
  valid(s);
});

test('siege bombardment leaves a settlement for melee troops to capture', () => {
  const s = newGame();
  s.units = [];
  s.relations[0].met = true;
  s.relations[0].status = 'war';
  const city = s.cities[1],
    center = s.tiles[city.tile];
  for (const t of s.tiles)
    if (distance(t, center) <= 2) {
      t.terrain = 'grassland';
      t.revealed = true;
    }
  const tiles = neighbors(s, center),
    siege = addUnit(s, 0, 'siege', tiles[0].id),
    melee = addUnit(s, 0, 'warrior', tiles[1].id);
  city.hp = 10;
  const estimate = combatPreview(s, siege, city.tile, true)!;
  assert.ok(estimate.attack > strength(s, siege, false, true));
  assert.equal(rangedAttack(s, siege.id, city.tile), null);
  assert.equal(city.hp, 1);
  assert.equal(city.owner, 1);
  assert.equal(moveUnit(s, melee.id, city.tile), null);
  assert.equal(city.owner, 0);
  valid(s);
});

test('naval recruitment requires a coast, ships spawn in water and cannot march inland', () => {
  const { s, at } = battlefield(),
    c = s.cities[0];
  s.players[0].techs = ['pottery', 'sailing'];
  s.players[0].research = null;
  s.players[0].gold = 500;
  assert.ok(!availableProducts(s, c).includes('galley'));
  at(1, 0).terrain = 'ocean';
  at(2, 0).terrain = 'ocean';
  assert.ok(availableProducts(s, c).includes('galley'));
  assert.equal(purchaseProduct(s, c.id, 'galley'), null);
  const ship = s.units.find((u) => u.kind === 'galley')!;
  assert.equal(ship.tile, at(1, 0).id);
  assert.equal(moveUnit(s, ship.id, at(2, 0).id), null);
  assert.ok(!reachable(s, ship).has(at(2, 1).id));
  assert.ok(!s.players[0].techs.includes('navigation'));
  valid(s);
});

test('commanders carry units through movement, persist, and deploy them exhausted', () => {
  const { s, at, unit } = battlefield(),
    commander = unit(0, 'commander', 0, 0),
    warrior = unit(0, 'warrior', 1, 0),
    archer = unit(0, 'archer', 0, 1);
  assert.equal(packUnit(s, commander.id, warrior.id), null);
  assert.equal(packUnit(s, commander.id, archer.id), null);
  assert.equal(packedUnits(s, commander).length, 2);
  assert.equal(reachable(s, warrior).size, 0);
  assert.equal(moveUnit(s, commander.id, at(2, 0).id), null);
  assert.equal(warrior.tile, commander.tile);
  assert.equal(archer.tile, commander.tile);
  valid(s);
  const site = deploymentSites(s, commander)[0];
  assert.equal(deployUnit(s, commander.id, warrior.id, site.id), null);
  assert.equal(warrior.commanderId, undefined);
  assert.equal(warrior.moves, 0);
  assert.equal(warrior.tile, site.id);
  endTurn(s);
  assert.equal(warrior.moves, unitMoves(warrior));
  assert.equal(archer.moves, 0);
  valid(s);
});

test('army capacity, ownership and unit type constrain packing', () => {
  const { s, at, unit } = battlefield(),
    commander = unit(0, 'commander', 0, 0);
  const nearby = neighbors(s, at(0, 0));
  for (const tile of nearby.slice(0, 4))
    assert.equal(packUnit(s, commander.id, addUnit(s, 0, 'warrior', tile.id).id), null);
  const fifth = addUnit(s, 0, 'archer', nearby[4].id);
  assert.ok(packUnit(s, commander.id, fifth.id));
  commander.experience = 15;
  assert.equal(promoteCommander(s, commander.id, 'logistics'), null);
  assert.equal(commanderCapacity(commander), 6);
  assert.equal(packUnit(s, commander.id, fifth.id), null);
  const settler = addUnit(s, 0, 'settler', nearby[5].id);
  assert.ok(packUnit(s, commander.id, settler.id));
  assert.ok(deployUnit(s, commander.id, fifth.id, s.cities[1].tile));
  valid(s);
});

test('nearby battles award commander experience and promotions strengthen support', () => {
  const { s, unit } = battlefield(),
    commander = unit(0, 'commander', 0, 0),
    warrior = unit(0, 'warrior', 1, 0),
    enemy = unit(1, 'warrior', 2, 0);
  const supported = strength(s, warrior);
  assert.equal(moveUnit(s, warrior.id, enemy.tile), null);
  assert.ok((commander.experience ?? 0) > 0);
  assert.ok(promoteCommander(s, commander.id, 'tactics'));
  commander.experience = 15;
  const wounded = strength(s, warrior);
  assert.equal(promoteCommander(s, commander.id, 'tactics'), null);
  assert.equal(strength(s, warrior), wounded + 5);
  assert.equal(promotionCostCommander(commander), 30);
  assert.ok(promoteCommander(s, commander.id, 'tactics'));
  assert.ok(supported > 24);
  valid(s);
});

test('a lost commander also loses its packed army, and corrupted packing is rejected', () => {
  const { s, unit } = battlefield(),
    commander = unit(0, 'commander', 0, 0),
    warrior = unit(0, 'warrior', 1, 0);
  packUnit(s, commander.id, warrior.id);
  const broken = structuredClone(s);
  broken.units.find((u) => u.id === warrior.id)!.commanderId = 999;
  assert.throws(() => deserialize(serialize(broken)));
  removeUnit(s, commander.id);
  assert.ok(!s.units.some((u) => u.id === warrior.id));
  valid(s);
});

test('AI uses ranged fire and develops mixed armies over a saved campaign', () => {
  const { s, unit } = battlefield(),
    enemy = unit(1, 'archer', 2, 0),
    defender = unit(0, 'warrior', 0, 0);
  endTurn(s);
  assert.ok(defender.hp < 100);
  assert.equal(enemy.moves, 0);
  valid(s);
  const campaign = newGame(42);
  campaign.players.slice(1).forEach((p) => {
    p.techs = ['pottery', 'mining', 'bronze', 'archery', 'sailing', 'engineering'];
    p.research = null;
  });
  campaign.relations.forEach((r) => {
    r.met = true;
    r.status = 'peace';
  });
  const seen = new Set<string>();
  for (let i = 0; i < 90 && campaign.winner === null; i++) {
    if (i === 35) campaign.relations.forEach((r) => (r.status = 'war'));
    if (campaign.transition)
      transitionAge(
        campaign,
        CIVILIZATIONS.find((c) => c.age === campaign.transition!.to)!.id,
        null,
      );
    endTurn(campaign);
    for (const unit of campaign.units.filter((u) => u.owner !== 0)) seen.add(unit.kind);
    valid(campaign);
  }
  assert.ok(['archer', 'siege', 'commander', 'cavalry', 'galley'].some((kind) => seen.has(kind)));
});
