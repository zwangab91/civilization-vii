import { UNITS, TERRAIN, type GameState, type Unit, type Tile } from './catalog';
import { distance, neighbors, tileAt } from './hex';
import { governanceStrength } from './governance';
import { warSupport } from './diplomaticSystems';
import { cleanTradeAssignments } from './trade';
import { appearance, recordTravel, recordBattle } from './presentation';
import {
  independentStrength,
  powerAt,
  independentCombatPreview,
  damageIndependent,
} from './independents';

export const COMMANDER_PROMOTIONS = [
  {
    id: 'tactics',
    name: 'Field tactics',
    description: '+5 strength to the commander’s support aura.',
    icon: 'swords',
  },
  {
    id: 'logistics',
    name: 'Army logistics',
    description: 'Carry six units instead of four.',
    icon: 'users',
  },
  {
    id: 'mobility',
    name: 'Rapid march',
    description: '+1 movement for the commander.',
    icon: 'move',
  },
];
export function deployed(unit: Unit) {
  return unit.commanderId === undefined;
}
export function unitMoves(unit: Unit) {
  return UNITS[unit.kind].moves + (unit.promotions?.includes('mobility') ? 1 : 0);
}
export function naval(unit: Unit) {
  return UNITS[unit.kind].domain === 'sea';
}
export function canMelee(unit: Unit) {
  return UNITS[unit.kind].strength > 0 && !UNITS[unit.kind].support && !UNITS[unit.kind].range;
}
export function atWar(state: GameState, a: number, b: number) {
  if (a === b || (a !== 0 && b !== 0)) return false;
  return state.relations.find((r) => r.player === (a === 0 ? b : a))?.status === 'war';
}
export function commanderCapacity(unit: Unit) {
  return unit.promotions?.includes('logistics') ? 6 : 4;
}
export function packedUnits(state: GameState, commander: Unit) {
  return state.units.filter((u) => u.commanderId === commander.id);
}
export function supportingCommander(state: GameState, unit: Unit) {
  if (
    naval(unit) ||
    unit.kind === 'commander' ||
    UNITS[unit.kind].strength === 0 ||
    !deployed(unit)
  )
    return undefined;
  return state.units
    .filter(
      (c) =>
        c.owner === unit.owner &&
        c.kind === 'commander' &&
        deployed(c) &&
        distance(state.tiles[c.tile], state.tiles[unit.tile]) <= 2,
    )
    .sort(
      (a, b) =>
        Number(b.promotions?.includes('tactics')) - Number(a.promotions?.includes('tactics')),
    )[0];
}
export function strength(state: GameState, unit: Unit, defending = false, ranged = false) {
  const p = state.players[unit.owner],
    data = UNITS[unit.kind],
    commander = supportingCommander(state, unit);
  if (data.strength === 0) return defending ? 5 : 0;
  return Math.max(
    1,
    (ranged ? (data.rangedStrength ?? data.strength) : data.strength) +
      (p.techs.includes('bronze') ? 6 : 0) +
      (p.techs.includes('gunpowder') ? 8 : 0) +
      (p.techs.includes('combustion') ? 12 : 0) +
      governanceStrength(p) +
      independentStrength(state, unit.owner) +
      Math.max(0, warSupport(state, unit.owner)) +
      (commander ? 3 + (commander.promotions?.includes('tactics') ? 5 : 0) : 0) -
      Math.floor((100 - unit.hp) / 10) +
      (defending ? TERRAIN[state.tiles[unit.tile].terrain].defense + (unit.fortified ? 5 : 0) : 0),
  );
}
export function settlementDefense(state: GameState, city: GameState['cities'][number]) {
  return (
    20 +
    state.age * 8 +
    (city.buildings.includes('walls') ? 12 : 0) +
    (city.focus === 'military' ? 12 : 0)
  );
}
export function lineOfSight(state: GameState, from: Tile, to: Tile) {
  const length = distance(from, to);
  for (let step = 1; step < length; step++) {
    const fraction = step / length,
      q = from.q + (to.q - from.q) * fraction + 1e-6,
      r = from.r + (to.r - from.r) * fraction + 1e-6;
    let rq = Math.round(q),
      rr = Math.round(r);
    const rs = Math.round(-q - r),
      dq = Math.abs(rq - q),
      dr = Math.abs(rr - r),
      ds = Math.abs(rs + q + r);
    if (dq > dr && dq > ds) rq = -rr - rs;
    else if (dr > ds) rr = -rq - rs;
    if (tileAt(state, rq, rr)?.terrain === 'mountain') return false;
  }
  return true;
}
export function rangedTargets(state: GameState, unit: Unit): Tile[] {
  const range = UNITS[unit.kind].range;
  if (!range || unit.moves < 1 || !deployed(unit) || state.transition || state.winner !== null)
    return [];
  const origin = state.tiles[unit.tile];
  return state.tiles.filter((t) => {
    if (unit.owner === 0 && !t.revealed) return false;
    const d = distance(origin, t);
    if (d === 0 || d > range || !lineOfSight(state, origin, t)) return false;
    const enemy =
      state.units.find(
        (u) => deployed(u) && u.tile === t.id && atWar(state, unit.owner, u.owner),
      ) ?? state.cities.find((c) => c.tile === t.id && atWar(state, unit.owner, c.owner));
    return !!enemy || !!powerAt(state, t.id)?.hostileTo.includes(unit.owner);
  });
}
export function combatPreview(state: GameState, unit: Unit, target: number, ranged = false) {
  const enemy = state.units.find(
    (u) => deployed(u) && u.tile === target && atWar(state, unit.owner, u.owner),
  );
  const city = state.cities.find((c) => c.tile === target && atWar(state, unit.owner, c.owner));
  const power = powerAt(state, target);
  if (power?.hostileTo.includes(unit.owner))
    return {
      enemy,
      city,
      power,
      ...independentCombatPreview(
        state,
        unit,
        power,
        strength(state, unit, false, ranged) + (ranged ? (UNITS[unit.kind].siegeBonus ?? 0) : 0),
        ranged,
      ),
      ranged,
    };
  if (!enemy && !city) return null;
  const attack =
    strength(state, unit, false, ranged) +
    (!enemy && city && ranged ? (UNITS[unit.kind].siegeBonus ?? 0) : 0);
  const defense = enemy ? strength(state, enemy, true) : settlementDefense(state, city!);
  return {
    enemy,
    city,
    power: undefined,
    attack,
    defense,
    dealt: Math.max(15, Math.round(32 + (attack - defense) * 1.3)),
    received:
      ranged || (enemy && UNITS[enemy.kind].strength === 0)
        ? 0
        : Math.max(10, Math.round(22 + (defense - attack) * 0.8)),
    ranged,
  };
}
export function awardCommanderExperience(state: GameState, unit: Unit, amount: number) {
  for (const commander of state.units.filter(
    (c) =>
      c.kind === 'commander' &&
      c.owner === unit.owner &&
      distance(state.tiles[c.tile], state.tiles[unit.tile]) <= 2,
  ))
    commander.experience = (commander.experience ?? 0) + amount;
}
export function removeUnit(state: GameState, id: number) {
  state.units = state.units.filter((u) => u.id !== id && u.commanderId !== id);
}
export function rangedAttack(state: GameState, id: number, target: number): string | null {
  const unit = state.units.find((u) => u.id === id);
  if (!unit || !rangedTargets(state, unit).some((t) => t.id === target))
    return 'Choose a visible enemy within firing range and line of sight, with movement remaining.';
  const preview = combatPreview(state, unit, target, true)!;
  if (preview.power) {
    awardCommanderExperience(state, unit, 4);
    damageIndependent(state, unit, preview.power, preview.attack, true);
    return null;
  }
  const defender = preview.enemy ?? preview.city!;
  const defenderBefore = preview.enemy ? appearance(preview.enemy) : undefined;
  defender.hp -= preview.dealt;
  unit.moves = 0;
  unit.fortified = false;
  awardCommanderExperience(state, unit, defender.hp <= 0 ? 8 : 4);
  if (preview.enemy) {
    awardCommanderExperience(state, preview.enemy, 3);
    if (preview.enemy.hp <= 0) removeUnit(state, preview.enemy.id);
  } else defender.hp = Math.max(1, defender.hp);
  recordBattle(state, {
    attacker: appearance(unit),
    defender: defenderBefore,
    from: unit.tile,
    to: target,
    path: [unit.tile, target],
    ranged: true,
    damage: preview.dealt,
    retaliation: 0,
    attackerAlive: true,
    defenderAlive: !preview.enemy || preview.enemy.hp > 0,
    finalTile: unit.tile,
  });
  if (unit.owner === 0 || defender.owner === 0) {
    state.events.unshift({
      turn: state.turn,
      type: 'war',
      text: `${UNITS[unit.kind].name} bombards ${preview.enemy ? UNITS[preview.enemy.kind].name : preview.city!.name}: ${preview.dealt} damage. ${preview.city && !preview.enemy && defender.hp === 1 ? 'A melee unit must capture the settlement.' : ''}`,
    });
    state.events = state.events.slice(0, 60);
  }
  return null;
}
export function packableUnits(state: GameState, commander: Unit) {
  if (
    commander.kind !== 'commander' ||
    !deployed(commander) ||
    commander.moves < 1 ||
    packedUnits(state, commander).length >= commanderCapacity(commander)
  )
    return [];
  return state.units.filter(
    (u) =>
      u.owner === commander.owner &&
      u.id !== commander.id &&
      deployed(u) &&
      !naval(u) &&
      u.kind !== 'commander' &&
      UNITS[u.kind].strength > 0 &&
      u.moves > 0 &&
      distance(state.tiles[u.tile], state.tiles[commander.tile]) <= 1,
  );
}
export function packUnit(
  state: GameState,
  commanderId: number,
  unitId: number,
  owner = 0,
): string | null {
  const commander = state.units.find((u) => u.id === commanderId && u.owner === owner),
    unit = state.units.find((u) => u.id === unitId);
  if (
    state.winner !== null ||
    state.transition ||
    !commander ||
    !unit ||
    !packableUnits(state, commander).includes(unit)
  )
    return 'Pack an adjacent land combat unit with movement remaining into a commander with a free army slot.';
  const before = appearance(unit);
  unit.commanderId = commander.id;
  unit.tile = commander.tile;
  unit.moves = 0;
  unit.fortified = false;
  recordTravel(state, before, [before.tile, commander.tile], 'pack');
  return null;
}
export function deploymentSites(state: GameState, commander: Unit): Tile[] {
  if (
    !deployed(commander) ||
    commander.kind !== 'commander' ||
    state.transition ||
    state.winner !== null
  )
    return [];
  return neighbors(state, state.tiles[commander.tile]).filter(
    (t) =>
      t.terrain !== 'ocean' &&
      t.terrain !== 'mountain' &&
      !powerAt(state, t.id) &&
      !state.units.some((u) => deployed(u) && u.tile === t.id) &&
      !state.cities.some((c) => c.tile === t.id && c.owner !== commander.owner),
  );
}
export function deployUnit(
  state: GameState,
  commanderId: number,
  unitId: number,
  tileId: number,
  owner = 0,
): string | null {
  const commander = state.units.find((u) => u.id === commanderId && u.owner === owner),
    unit = state.units.find((u) => u.id === unitId && u.commanderId === commanderId);
  if (!commander || !unit || !deploymentSites(state, commander).some((t) => t.id === tileId))
    return 'Deploy to a free land hex next to the commander.';
  const before = appearance(unit);
  delete unit.commanderId;
  unit.tile = tileId;
  unit.moves = 0;
  cleanTradeAssignments(state);
  recordTravel(state, before, [commander.tile, tileId], 'deploy');
  return null;
}
export function promotionCostCommander(unit: Unit) {
  return 15 + 15 * (unit.promotions?.length ?? 0);
}
export function promoteCommander(
  state: GameState,
  id: number,
  promotion: string,
  owner = 0,
): string | null {
  const commander = state.units.find(
    (u) => u.id === id && u.owner === owner && u.kind === 'commander',
  );
  if (
    state.winner !== null ||
    state.transition ||
    !commander ||
    !COMMANDER_PROMOTIONS.some((p) => p.id === promotion) ||
    commander.promotions?.includes(promotion)
  )
    return 'This commander promotion is unavailable.';
  const cost = promotionCostCommander(commander);
  if ((commander.experience ?? 0) < cost) return `This promotion requires ${cost} experience.`;
  commander.experience = (commander.experience ?? 0) - cost;
  commander.promotions ??= [];
  commander.promotions.push(promotion);
  return null;
}
