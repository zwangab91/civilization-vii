import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newGame,
  serialize,
  deserialize,
  reveal,
  distance,
  neighbors,
  tileAt,
  addUnit,
  canSettle,
  growthSites,
  independentAction,
  tickIndependents,
  refreshSuzerainty,
  empireYields,
  strength,
  incorporateIndependent,
  levyIndependent,
  moveUnit,
  rangedAttack,
  combatPreview,
  rangedTargets,
  reachable,
  deploymentSites,
  packUnit,
  transitionAge,
  endTurn,
  removeIndependent,
  tradePath,
  type GameState,
} from '../src/engine';

function encounter(index = 0) {
  const s = newGame(),
    power = s.independentPowers![index];
  s.units = [];
  for (const t of s.tiles)
    if (distance(t, s.tiles[power.tile]) <= 3) {
      t.terrain = 'grassland';
      t.revealed = true;
    }
  reveal(s, s.tiles[power.tile], 3);
  s.players[0].influence = 400;
  s.players[0].gold = 1000;
  return { s, power, near: neighbors(s, s.tiles[power.tile]) };
}
function suzerain(s: GameState, id: number, owner = 0) {
  const power = s.independentPowers!.find((p) => p.id === id)!;
  if (!power.metBy.includes(owner)) power.metBy.push(owner);
  power.hostileTo = power.hostileTo.filter((p) => p !== owner);
  power.standing[owner] = 100;
  refreshSuzerainty(s, power);
}
function valid(s: GameState) {
  assert.equal(serialize(deserialize(serialize(s))), serialize(s));
}

test('independent settlements generate deterministically, reserve territory and require discovery', () => {
  const s = newGame();
  assert.deepEqual(s.independentPowers, newGame().independentPowers);
  assert.equal(s.independentPowers!.length, 5);
  for (const p of s.independentPowers!) {
    assert.ok(s.cities.every((c) => distance(s.tiles[c.tile], s.tiles[p.tile]) >= 5));
    assert.equal(s.tiles[p.tile].independentId, p.id);
    assert.ok(s.tiles.filter((t) => t.independentId === p.id).every((t) => t.owner === null));
  }
  const hidden = s.independentPowers!.find((p) => !p.metBy.includes(0))!;
  assert.ok(independentAction(s, hidden.id, 'befriend'));
  reveal(s, s.tiles[hidden.tile], 1);
  assert.ok(hidden.metBy.includes(0));
  assert.equal(independentAction(s, hidden.id, 'befriend'), null);
  const settler = addUnit(s, 0, 'settler', neighbors(s, s.tiles[hidden.tile])[0].id);
  assert.equal(canSettle(s, settler), false);
  for (const city of s.cities)
    assert.ok(growthSites(s, city).every((t) => t.independentId === undefined));
  valid(s);
});

test('pre-independent version-two saves migrate once without moving settlements or units', () => {
  const s = newGame();
  for (const power of [...s.independentPowers!]) removeIndependent(s, power.id);
  delete s.independentPowers;
  const migrated = deserialize(serialize(s));
  assert.equal(migrated.independentPowers!.length, 5);
  assert.deepEqual(migrated.cities, s.cities);
  assert.deepEqual(migrated.units, s.units);
  valid(migrated);
  migrated.independentPowers = [];
  migrated.tiles.forEach((t) => delete t.independentId);
  assert.equal(deserialize(serialize(migrated)).independentPowers!.length, 0);
});

test('envoys restore peace and earn standing over time, while support spends influence immediately', () => {
  const { s, power } = encounter(2);
  assert.ok(independentAction(s, power.id, 'support'));
  assert.equal(independentAction(s, power.id, 'befriend'), null);
  assert.ok(!power.hostileTo.includes(0));
  assert.equal(s.players[0].influence, 380);
  assert.equal(power.standing[0] ?? 0, 0);
  const before = serialize(s);
  assert.ok(independentAction(s, power.id, 'befriend'));
  assert.equal(serialize(s), before);
  for (let i = 0; i < 10; i++) tickIndependents(s);
  assert.equal(power.standing[0], 50);
  assert.equal(power.envoys[0], 0);
  assert.equal(independentAction(s, power.id, 'support'), null);
  assert.equal(power.standing[0], 70);
  assert.equal(s.players[0].influence, 365);
  while (power.standing[0] < 200) assert.equal(independentAction(s, power.id, 'support'), null);
  const capped = serialize(s);
  assert.ok(independentAction(s, power.id, 'befriend'));
  assert.ok(independentAction(s, power.id, 'support'));
  assert.equal(serialize(s), capped);
  valid(s);
});

test('suzerainty requires 100 standing and challengers must exceed incumbents by 20', () => {
  const { s, power } = encounter();
  power.metBy = [0, 1, 2];
  power.hostileTo = [];
  power.standing = { 0: 100, 1: 110 };
  refreshSuzerainty(s, power);
  assert.equal(power.suzerain, 1);
  power.standing[0] = 129;
  refreshSuzerainty(s, power);
  assert.equal(power.suzerain, 1);
  power.standing[0] = 130;
  refreshSuzerainty(s, power);
  assert.equal(power.suzerain, 0);
  tickIndependents(s);
  assert.equal(power.suzerainTurns, 1);
  assert.equal(independentAction(s, power.id, 'hostility'), null);
  assert.equal(power.suzerain, 1);
  assert.equal(power.suzerainTurns, 0);
  assert.equal(power.standing[0], 0);
  valid(s);
});

test('patron bonuses contribute science, culture, gold, influence and military strength', () => {
  const { s } = encounter();
  const warrior = addUnit(s, 0, 'warrior', s.cities[0].tile),
    before = empireYields(s),
    attack = strength(s, warrior),
    influence = s.players[0].influence;
  for (const p of s.independentPowers!) suzerain(s, p.id);
  const after = empireYields(s);
  assert.equal(after.science, before.science + 3);
  assert.equal(after.culture, before.culture + 3);
  assert.equal(after.gold, before.gold + 10);
  assert.equal(strength(s, warrior), attack + 2);
  tickIndependents(s);
  assert.equal(s.players[0].influence, influence + 5);
  valid(s);
});

test('incorporation requires five turns and resources and creates a developed town', () => {
  const { s, power } = encounter();
  suzerain(s, power.id);
  assert.ok(incorporateIndependent(s, power.id));
  for (let i = 0; i < 5; i++) tickIndependents(s);
  s.players[0].gold = 99;
  const before = serialize(s);
  assert.ok(incorporateIndependent(s, power.id));
  assert.equal(serialize(s), before);
  s.players[0].gold = 100;
  const influence = s.players[0].influence;
  assert.equal(levyIndependent(s, power.id), null);
  const levy = s.units.find((u) => u.levyOrigin === power.id)!;
  s.players[0].gold = 100;
  assert.equal(incorporateIndependent(s, power.id), null);
  const town = s.cities.find((c) => c.tile === power.tile)!;
  assert.equal(town.name, power.name);
  assert.equal(town.population, 3);
  assert.equal(town.kind, 'town');
  assert.equal(
    s.tiles.filter((t) => t.settlementId === town.id && t.district === 'rural').length,
    2,
  );
  assert.equal(s.players[0].gold, 0);
  assert.equal(s.players[0].influence, influence - 100);
  assert.equal(levy.levyTurns, undefined);
  assert.equal(levy.levyOrigin, undefined);
  assert.ok(!s.independentPowers!.includes(power));
  assert.ok(s.tiles.every((t) => t.independentId !== power.id));
  valid(s);
});

test('levied troops expire even inside an army and levy cooldowns prevent duplicate recruitment', () => {
  const { s, power, near } = encounter();
  suzerain(s, power.id);
  assert.equal(levyIndependent(s, power.id), null);
  const levy = s.units.find((u) => u.levyOrigin === power.id)!;
  assert.equal(levy.moves, 0);
  assert.equal(levy.levyTurns, 10);
  const before = serialize(s);
  assert.ok(levyIndependent(s, power.id));
  assert.equal(serialize(s), before);
  const site = neighbors(s, s.tiles[levy.tile]).find(
    (t) => t.id !== power.tile && t.id !== levy.tile && t.terrain === 'grassland',
  )!;
  const commander = addUnit(s, 0, 'commander', site.id);
  levy.moves = 2;
  assert.equal(packUnit(s, commander.id, levy.id), null);
  valid(s);
  for (let i = 0; i < 10; i++) tickIndependents(s);
  assert.ok(!s.units.includes(levy));
  assert.ok(s.units.includes(commander));
  assert.equal(power.levyCooldown, 5);
  valid(s);
  power.levyCooldown = 0;
  assert.equal(levyIndependent(s, power.id), null);
  independentAction(s, power.id, 'hostility');
  assert.ok(!s.units.some((u) => u.levyOrigin === power.id));
  valid(s);
});

test('garrisons block peaceful entry, trade traversal and commander deployment', () => {
  const { s, power, near } = encounter(),
    unit = addUnit(s, 0, 'warrior', near[0].id);
  assert.ok(!reachable(s, unit).has(power.tile));
  const commander = addUnit(s, 0, 'commander', near[1].id);
  assert.ok(!deploymentSites(s, commander).some((t) => t.id === power.tile));
  const route = tradePath(s, s.cities[0], s.cities[1], 1);
  if (route) assert.ok(!route.includes(power.tile));
  independentAction(s, power.id, 'hostility');
  assert.ok(reachable(s, unit).has(power.tile));
  valid(s);
});

test('ranged attacks weaken independent garrisons and melee dispersal frees territory', () => {
  const { s, power, near } = encounter(2);
  const archer = addUnit(s, 0, 'archer', near[0].id),
    warrior = addUnit(s, 0, 'warrior', near[1].id);
  power.hp = 5;
  assert.ok(rangedTargets(s, archer).some((t) => t.id === power.tile));
  const prediction = combatPreview(s, archer, power.tile, true)!;
  assert.equal(prediction.received, 0);
  assert.equal(rangedAttack(s, archer.id, power.tile), null);
  assert.equal(power.hp, 1);
  assert.equal(archer.hp, 100);
  const gold = s.players[0].gold;
  assert.equal(moveUnit(s, warrior.id, power.tile), null);
  assert.equal(warrior.tile, power.tile);
  assert.equal(s.players[0].gold, gold + 60);
  assert.ok(!s.independentPowers!.includes(power));
  assert.ok(s.tiles.every((t) => t.independentId !== power.id));
  valid(s);
});

test('hostile raids can destroy a commander and packed army, and diplomacy prevents raids', () => {
  const { s, power, near } = encounter(2);
  const commander = addUnit(s, 0, 'commander', near[0].id),
    warrior = addUnit(s, 0, 'warrior', near[1].id);
  packUnit(s, commander.id, warrior.id);
  commander.hp = 1;
  s.turn = 9;
  tickIndependents(s);
  assert.ok(!s.units.includes(commander));
  assert.ok(!s.units.includes(warrior));
  const visitor = addUnit(s, 0, 'scout', near[0].id);
  independentAction(s, power.id, 'befriend');
  tickIndependents(s);
  assert.equal(visitor.hp, 100);
  valid(s);
});

test('age transitions retain half of standing, end missions and reassess suzerainty', () => {
  const { s, power } = encounter();
  suzerain(s, power.id);
  independentAction(s, power.id, 'befriend');
  power.suzerainTurns = 6;
  power.levyCooldown = 10;
  s.transition = { from: 0, to: 1 };
  assert.equal(transitionAge(s, 'celestial', null), null);
  assert.equal(power.standing[0], 50);
  assert.equal(power.suzerain, null);
  assert.equal(power.suzerainTurns, 0);
  assert.deepEqual(power.envoys, {});
  assert.equal(power.levyCooldown, 0);
  valid(s);
});

test('AI discovers powers, invests influence and incorporates a mature ally', () => {
  const { s, power, near } = encounter();
  addUnit(s, 1, 'scout', near[0].id);
  s.players[1].influence = 100;
  s.turn = 5;
  endTurn(s);
  assert.ok(power.metBy.includes(1));
  assert.ok((power.envoys[1] ?? 0) > 0);
  power.standing[1] = 150;
  power.hostileTo = power.hostileTo.filter((p) => p !== 1);
  refreshSuzerainty(s, power);
  power.suzerainTurns = 5;
  s.players[1].influence = 200;
  s.players[1].gold = 500;
  endTurn(s);
  assert.ok(!s.independentPowers!.includes(power));
  assert.equal(s.cities.find((c) => c.tile === power.tile)?.owner, 1);
  valid(s);
});

test('save validation rejects invalid suzerains, influence counters, territory and levy state', () => {
  for (const mutate of [
    (s: GameState) => {
      s.independentPowers![0].suzerain = 0;
    },
    (s: GameState) => {
      s.independentPowers![0].standing[0] = -1;
    },
    (s: GameState) => {
      s.independentPowers![0].envoys[0] = 11;
    },
    (s: GameState) => {
      s.independentPowers![0].id = s.cities[0].id;
    },
    (s: GameState) => {
      s.tiles[s.cities[0].tile].independentId = s.independentPowers![0].id;
    },
    (s: GameState) => {
      s.units[0].levyOrigin = s.independentPowers![0].id;
      s.units[0].levyTurns = 5;
    },
    (s: GameState) => {
      s.independentPowers = [];
    },
  ]) {
    const s = newGame();
    mutate(s);
    assert.throws(() => deserialize(serialize(s)));
  }
});

test('AI diplomacy does not reveal undiscovered powers in the player chronicle', () => {
  const s = newGame(),
    power = s.independentPowers!.find((p) => !p.metBy.includes(0))!;
  power.metBy.push(1);
  s.players[1].influence = 200;
  s.players[1].gold = 500;
  const events = structuredClone(s.events);
  assert.equal(independentAction(s, power.id, 'befriend', 1), null);
  suzerain(s, power.id, 1);
  power.suzerainTurns = 5;
  assert.equal(levyIndependent(s, power.id, 1), null);
  assert.equal(incorporateIndependent(s, power.id, 1), null);
  assert.deepEqual(s.events, events);
  valid(s);
});
