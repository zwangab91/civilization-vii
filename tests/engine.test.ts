import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newGame,
  neighbors,
  reachable,
  moveUnit,
  endTurn,
  setProduction,
  setResearch,
  addUnit,
  settle,
  canSettle,
  diplomacy,
  serialize,
  deserialize,
  checkVictory,
  availableTechs,
  WIDTH,
  CULTURE_TARGET,
  fortify,
  improve,
  cityYields,
  type GameState,
  transitionAge,
  CIVILIZATIONS,
  TURN_LIMIT,
} from '../src/engine.ts';

test('seeded worlds are repeatable and different seeds change geography', () => {
  assert.deepEqual(newGame(123), newGame(123));
  assert.notDeepEqual(newGame(123).tiles, newGame(124).tiles);
});
test('movement respects terrain, ownership, movement points, and reveals exploration', () => {
  const s = newGame();
  const u = s.units.find((u) => u.owner === 0 && u.kind === 'scout')!;
  const target = [...reachable(s, u)][0];
  const before = u.moves;
  assert.ok(target);
  assert.equal(moveUnit(s, u.id, target[0]), null);
  assert.equal(u.tile, target[0]);
  assert.equal(u.moves, before - target[1]);
  assert.notEqual(moveUnit(s, u.id, WIDTH * 19), null);
});
test('research, production, growth, and incomes advance through real turns', () => {
  const s = newGame();
  const c = s.cities[0];
  const initial = s.players[0].gold;
  assert.equal(setProduction(s, c.id, 'library'), 'This project is not available.');
  assert.equal(setProduction(s, c.id, 'monument'), null);
  for (let i = 0; i < 10; i++) endTurn(s);
  assert.ok(s.players[0].techs.includes('pottery'));
  assert.ok(c.buildings.includes('monument'));
  assert.ok(c.population > 2);
  assert.ok(s.players[0].gold > initial);
  assert.equal(s.turn, 11);
  assert.equal(setResearch(s, 'writing'), null);
});
test('settlers cannot found adjacent cities and are consumed on valid land', () => {
  const s = newGame();
  const u = addUnit(s, 0, 'settler', s.cities[0].tile);
  assert.equal(canSettle(s, u), false);
  assert.ok(settle(s, u.id));
  const valid = s.tiles.find((t) => {
    u.tile = t.id;
    return canSettle(s, u);
  });
  assert.ok(valid);
  u.tile = valid.id;
  assert.equal(settle(s, u.id), null);
  assert.equal(s.cities.filter((c) => c.owner === 0).length, 2);
  assert.ok(!s.units.includes(u));
});
test('combat requires war and spends the attacking unit’s turn', () => {
  const s = newGame();
  const u = s.units.find((u) => u.owner === 0 && u.kind === 'warrior')!;
  const target = neighbors(s, s.tiles[u.tile]).find(
    (t) => !s.units.some((o) => o.tile === t.id) && !s.cities.some((c) => c.tile === t.id),
  )!;
  target.terrain = 'grassland';
  target.revealed = true;
  const enemy = addUnit(s, 1, 'warrior', target.id);
  s.relations[0].met = true;
  assert.ok(moveUnit(s, u.id, target.id));
  assert.equal(diplomacy(s, 1, 'war'), null);
  assert.equal(moveUnit(s, u.id, target.id), null);
  assert.ok(enemy.hp < 100);
  assert.ok(u.hp < 100);
  assert.equal(u.moves, 0);
});
test('diplomacy validates treasury, maintains trade, and stops it on war', () => {
  const s = newGame();
  s.relations[0].met = true;
  const gold = s.players[0].gold;
  assert.equal(diplomacy(s, 1, 'trade'), null);
  assert.equal(s.players[0].gold, gold - 30);
  assert.equal(s.relations[0].trade, 15);
  assert.ok(diplomacy(s, 1, 'trade'));
  endTurn(s);
  assert.equal(s.relations[0].trade, 14);
  diplomacy(s, 1, 'war');
  assert.equal(s.relations[0].trade, 0);
  s.players[0].gold = 0;
  assert.ok(diplomacy(s, 1, 'peace'));
  assert.equal(s.relations[0].status, 'war');
});
test('builders improve owned land once and fortification heals units', () => {
  const s = newGame();
  const c = s.cities[0];
  const t = neighbors(s, s.tiles[c.tile]).find(
    (t) => !t.improvement && !s.units.some((u) => u.tile === t.id),
  )!;
  t.terrain = 'grassland';
  const u = addUnit(s, 0, 'builder', t.id);
  const food = cityYields(s, c).food;
  assert.equal(improve(s, u.id), null);
  assert.equal(t.improvement, 'farm');
  assert.ok(!s.units.includes(u));
  assert.ok(cityYields(s, c).food >= food);
  const warrior = s.units.find((u) => u.owner === 0)!;
  warrior.hp = 40;
  fortify(s, warrior.id);
  endTurn(s);
  assert.equal(warrior.hp, 58);
});
test('versioned saves round trip and reject broken state', () => {
  const s = newGame();
  endTurn(s);
  const restored = deserialize(serialize(s));
  assert.equal(serialize(restored), serialize(s));
  endTurn(s);
  endTurn(restored);
  assert.equal(serialize(restored), serialize(s));
  assert.throws(() => deserialize('{}'));
  const invalid = structuredClone(s);
  invalid.units[0].tile = -1;
  assert.throws(() => deserialize(JSON.stringify(invalid)));
  const badTech = structuredClone(s);
  badTech.players[0].research = 'missing';
  assert.throws(() => deserialize(JSON.stringify(badTech)));
});
test('all victory routes finish the game and prevent further turns', () => {
  for (const mode of ['culture', 'science', 'domination'] as const) {
    const s = newGame();
    if (mode === 'culture') {
      s.age = 2;
      s.players[0].culture = CULTURE_TARGET;
      s.players[0].civics.push('massmedia');
    }
    if (mode === 'science') {
      s.age = 2;
      s.cities[0].buildings.push('launch');
    }
    if (mode === 'domination') s.cities.forEach((c) => (c.owner = 0));
    checkVictory(s);
    assert.equal(s.winner, 0);
    endTurn(s);
    assert.equal(s.turn, 1);
  }
});
test('capturing a city transfers ownership, territory, and the surviving attacker', () => {
  const s = newGame();
  const city = s.cities[1];
  s.relations[0].met = true;
  diplomacy(s, 1, 'war');
  const tile = neighbors(s, s.tiles[city.tile]).find((t) => !s.units.some((u) => u.tile === t.id))!;
  tile.terrain = 'grassland';
  tile.revealed = true;
  s.tiles[city.tile].revealed = true;
  const unit = addUnit(s, 0, 'warrior', tile.id);
  city.hp = 1;
  assert.equal(moveUnit(s, unit.id, city.tile), null);
  assert.equal(city.owner, 0);
  assert.equal(s.tiles[city.tile].owner, 0);
  assert.equal(unit.tile, city.tile);
  assert.equal(city.hp, 60);
  assert.doesNotThrow(() => deserialize(serialize(s)));
});
test('save import rejects prototype names and inconsistent victory results', () => {
  const invalid = JSON.parse(serialize(newGame()));
  invalid.tiles[0].terrain = 'constructor';
  assert.throws(() => deserialize(JSON.stringify(invalid)));
  const incomplete = newGame();
  incomplete.winner = 0;
  assert.throws(() => deserialize(serialize(incomplete)));
});
test('long simulations preserve valid state and terminate with a winner', () => {
  for (const seed of [1, 73421, 42, 999]) {
    const s: GameState = newGame(seed);
    while (s.winner === null && s.turn < TURN_LIMIT) {
      if (s.transition)
        transitionAge(s, CIVILIZATIONS.find((c) => c.age === s.transition!.to)!.id, null);
      if (!s.players[0].research) {
        const tech = availableTechs(s.players[0])[0];
        if (tech) setResearch(s, tech.id);
      }
      endTurn(s);
      assert.doesNotThrow(() => deserialize(serialize(s)), `seed ${seed}, turn ${s.turn}`);
    }
    assert.notEqual(s.winner, null);
  }
});
