import {
  TERRAIN,
  UNITS,
  type GameState,
  type IndependentKind,
  type IndependentPower,
  type Unit,
  type Yields,
} from './catalog';
import { distance, neighbors } from './hex';
import { appearance, recordBattle } from './presentation';

export const INDEPENDENT_KINDS: Record<
  IndependentKind,
  { name: string; icon: string; description: string }
> = {
  scientific: {
    name: 'Scientific',
    icon: 'science',
    description: '+3 science and +1 influence each turn while you are suzerain.',
  },
  cultural: {
    name: 'Cultural',
    icon: 'culture',
    description: '+3 culture and +1 influence each turn while you are suzerain.',
  },
  mercantile: {
    name: 'Mercantile',
    icon: 'coins',
    description: '+5 gold and +1 influence each turn while you are suzerain.',
  },
  militaristic: {
    name: 'Militaristic',
    icon: 'swords',
    description: '+2 combat strength and +1 influence each turn while you are suzerain.',
  },
};
const NAMES = [
  'Kestrel Vale',
  'Azure Haven',
  'Amber Crossing',
  'Stonewatch',
  'Willow Court',
  'Sunspire',
];
const KINDS: IndependentKind[] = [
  'scientific',
  'mercantile',
  'militaristic',
  'cultural',
  'mercantile',
  'scientific',
];
function recordEvent(s: GameState, text: string, type: 'info' | 'good' | 'war' = 'info') {
  s.events.unshift({ turn: s.turn, text, type });
  s.events = s.events.slice(0, 60);
}
export function independentCivilizationName(s: GameState, owner: number) {
  return owner === 0 || s.relations.find((r) => r.player === owner)?.met
    ? s.players[owner].name
    : 'An unmet civilization';
}
export function independentEvent(
  s: GameState,
  power: IndependentPower,
  text: string,
  type: 'info' | 'good' | 'war' = 'info',
) {
  if (power.metBy.includes(0)) recordEvent(s, text, type);
}
export function initializeIndependents(s: GameState) {
  if (s.independentPowers !== undefined) return;
  s.independentPowers = [];
  const hash = (id: number) => (Math.imul(id + 1, 2654435761) ^ (s.seed * 101)) >>> 0;
  const candidates = s.tiles.filter(
    (t) =>
      t.owner === null &&
      !['ocean', 'mountain'].includes(t.terrain) &&
      neighbors(s, t).filter((n) => !['ocean', 'mountain'].includes(n.terrain)).length >= 3 &&
      s.cities.every((c) => distance(t, s.tiles[c.tile]) >= 5) &&
      !s.units.some((u) => distance(t, s.tiles[u.tile]) <= 1),
  );
  candidates.sort((a, b) => hash(a.id) - hash(b.id));
  for (const tile of candidates) {
    if (s.independentPowers.length >= 5) break;
    if (
      s.independentPowers.some((p) => distance(tile, s.tiles[p.tile]) < 4) ||
      neighbors(s, tile).some((t) => t.owner !== null)
    )
      continue;
    const i = s.independentPowers.length,
      hostile = i % 3 === 2;
    const power: IndependentPower = {
      id: s.nextId++,
      tile: tile.id,
      name: NAMES[i],
      kind: KINDS[i],
      temperament: hostile ? 'hostile' : 'welcoming',
      hp: 100,
      metBy: [],
      hostileTo: hostile ? s.players.map((p) => p.id) : [],
      standing: {},
      envoys: {},
      suzerain: null,
      suzerainTurns: 0,
      levyCooldown: 0,
    };
    s.independentPowers.push(power);
    for (const t of [tile, ...neighbors(s, tile)])
      if (t.owner === null && t.independentId === undefined) t.independentId = power.id;
  }
  discoverIndependents(s);
}
export function powerAt(s: GameState, tileId: number) {
  return s.independentPowers?.find((p) => p.tile === tileId);
}
export function discoverIndependents(s: GameState) {
  for (const power of s.independentPowers ?? [])
    for (const player of s.players) {
      if (power.metBy.includes(player.id)) continue;
      const seen =
        player.id === 0
          ? s.tiles[power.tile].revealed
          : s.units.some(
              (u) => u.owner === player.id && distance(s.tiles[u.tile], s.tiles[power.tile]) <= 3,
            ) ||
            s.cities.some(
              (c) => c.owner === player.id && distance(s.tiles[c.tile], s.tiles[power.tile]) <= 4,
            );
      if (seen) {
        power.metBy.push(player.id);
        if (player.id === 0)
          recordEvent(
            s,
            `You have encountered ${power.name}, a ${INDEPENDENT_KINDS[power.kind].name.toLowerCase()} independent power.`,
          );
      }
    }
}
export function independentYields(s: GameState, owner: number): Yields {
  const y: Yields = { food: 0, production: 0, gold: 0, science: 0, culture: 0 };
  for (const power of s.independentPowers ?? [])
    if (power.suzerain === owner) {
      if (power.kind === 'scientific') y.science += 3;
      if (power.kind === 'cultural') y.culture += 3;
      if (power.kind === 'mercantile') y.gold += 5;
    }
  return y;
}
export function independentStrength(s: GameState, owner: number) {
  return (
    (s.independentPowers ?? []).filter((p) => p.suzerain === owner && p.kind === 'militaristic')
      .length * 2
  );
}
export function refreshSuzerainty(s: GameState, power: IndependentPower) {
  const contenders = s.players
    .filter((p) => !power.hostileTo.includes(p.id) && (power.standing[p.id] ?? 0) >= 100)
    .sort((a, b) => (power.standing[b.id] ?? 0) - (power.standing[a.id] ?? 0));
  const leader = contenders[0];
  let next = power.suzerain;
  if (next !== null && (power.hostileTo.includes(next) || (power.standing[next] ?? 0) < 100))
    next = null;
  if (
    leader &&
    (next === null ||
      leader.id === next ||
      (power.standing[leader.id] ?? 0) >= (power.standing[next] ?? 0) + 20)
  )
    next = leader.id;
  if (next !== power.suzerain) {
    const previous = power.suzerain;
    power.suzerain = next;
    power.suzerainTurns = 0;
    if (power.metBy.includes(0))
      recordEvent(
        s,
        next === null
          ? `${power.name} is no longer under a civilization’s suzerainty.`
          : `${independentCivilizationName(s, next)} becomes suzerain of ${power.name}.`,
        next === 0 ? 'good' : previous === 0 ? 'war' : 'info',
      );
  }
}
export function independentAction(
  s: GameState,
  id: number,
  action: 'befriend' | 'support' | 'hostility',
  owner = 0,
): string | null {
  const power = s.independentPowers?.find((p) => p.id === id),
    player = s.players[owner];
  if (s.winner !== null || s.transition || !power || !player || !power.metBy.includes(owner))
    return 'Discover this independent power before sending an envoy.';
  if (action === 'hostility') {
    if (power.hostileTo.includes(owner))
      return 'This power is already hostile to your civilization.';
    power.hostileTo.push(owner);
    s.units = s.units.filter((u) => u.levyOrigin !== power.id || u.owner !== owner);
    power.standing[owner] = 0;
    delete power.envoys[owner];
    refreshSuzerainty(s, power);
    independentEvent(
      s,
      power,
      `${independentCivilizationName(s, owner)} begins hostilities against ${power.name}.`,
      'war',
    );
    return null;
  }
  if (action === 'befriend') {
    if ((power.envoys[owner] ?? 0) > 0) return 'Your envoy mission is already underway.';
    if ((power.standing[owner] ?? 0) >= 200) return 'Your standing is already at its maximum.';
    if (player.influence < 20) return 'An envoy mission requires 20 influence.';
    player.influence -= 20;
    power.hostileTo = power.hostileTo.filter((id) => id !== owner);
    power.envoys[owner] = 10;
    independentEvent(
      s,
      power,
      `${independentCivilizationName(s, owner)} sends envoys to ${power.name}: +5 standing each turn for 10 turns.`,
      owner === 0 ? 'good' : 'info',
    );
  } else {
    if (power.hostileTo.includes(owner))
      return 'Send envoys to establish peaceful relations first.';
    if ((power.standing[owner] ?? 0) >= 200) return 'Your standing is already at its maximum.';
    if (player.influence < 15) return 'Supporting this power requires 15 influence.';
    player.influence -= 15;
    power.standing[owner] = Math.min(200, (power.standing[owner] ?? 0) + 20);
  }
  refreshSuzerainty(s, power);
  return null;
}
export function incorporationError(s: GameState, id: number, owner = 0): string | null {
  const power = s.independentPowers?.find((p) => p.id === id);
  if (s.winner !== null || s.transition || !power || power.suzerain !== owner)
    return 'Only the suzerain may incorporate this power.';
  if (power.suzerainTurns < 5) return 'Maintain suzerainty for five turns before incorporation.';
  if (s.players[owner].influence < 80 || s.players[owner].gold < 100)
    return 'Incorporation requires 80 influence and 100 gold.';
  return null;
}
export function levyError(s: GameState, id: number, owner = 0): string | null {
  const power = s.independentPowers?.find((p) => p.id === id);
  if (s.winner !== null || s.transition || !power || power.suzerain !== owner)
    return 'Only the suzerain may levy troops.';
  if (power.levyCooldown > 0)
    return `This power can provide troops again in ${power.levyCooldown} turns.`;
  if (s.players[owner].influence < 20 || s.players[owner].gold < 50)
    return 'Levying troops requires 20 influence and 50 gold.';
  return null;
}
export function removeIndependent(s: GameState, id: number, incorporatedBy?: number) {
  s.independentPowers = s.independentPowers?.filter((p) => p.id !== id);
  for (const tile of s.tiles) if (tile.independentId === id) delete tile.independentId;
  s.units = s.units.filter((unit) => unit.levyOrigin !== id || unit.owner === incorporatedBy);
  for (const unit of s.units)
    if (unit.levyOrigin === id) {
      delete unit.levyOrigin;
      delete unit.levyTurns;
    }
}
export function independentDefense(s: GameState, power: IndependentPower) {
  return 22 + 8 * s.age + TERRAIN[s.tiles[power.tile].terrain].defense;
}
export function independentCombatPreview(
  s: GameState,
  unit: Unit,
  power: IndependentPower,
  attack: number,
  ranged = false,
) {
  const defense = independentDefense(s, power);
  return {
    attack,
    defense,
    dealt: Math.max(12, Math.round(30 + (attack - defense) * 1.1)),
    received: ranged ? 0 : Math.max(10, Math.round(20 + (defense - attack) * 0.7)),
  };
}
export function damageIndependent(
  s: GameState,
  unit: Unit,
  power: IndependentPower,
  attack: number,
  ranged = false,
  path = [unit.tile, power.tile],
) {
  const before = appearance(unit);
  const preview = independentCombatPreview(s, unit, power, attack, ranged);
  power.hp -= preview.dealt;
  unit.hp -= preview.received;
  unit.moves = 0;
  unit.fortified = false;
  if (unit.hp <= 0) s.units = s.units.filter((u) => u.id !== unit.id && u.commanderId !== unit.id);
  if (power.hp <= 0) {
    if (ranged || unit.hp <= 0) power.hp = 1;
    else {
      removeIndependent(s, power.id);
      unit.tile = power.tile;
      s.players[unit.owner].gold += 60;
      independentEvent(
        s,
        power,
        `${power.name} has been dispersed by ${independentCivilizationName(s, unit.owner)}. The army recovered 60 gold.`,
        'war',
      );
    }
  } else if (unit.owner === 0)
    recordEvent(
      s,
      `${UNITS[unit.kind].name} attacks ${power.name}: ${preview.dealt} damage dealt, ${preview.received} received.`,
      'war',
    );
  recordBattle(s, {
    attacker: before,
    from: before.tile,
    to: power.tile,
    path,
    ranged,
    damage: preview.dealt,
    retaliation: preview.received,
    attackerAlive: unit.hp > 0,
    defenderAlive: true,
    finalTile: unit.tile,
  });
}
export function tickIndependents(s: GameState) {
  discoverIndependents(s);
  for (const power of s.independentPowers ?? []) {
    for (const player of s.players)
      if ((power.envoys[player.id] ?? 0) > 0) {
        power.standing[player.id] = Math.min(200, (power.standing[player.id] ?? 0) + 5);
        power.envoys[player.id]--;
      }
    refreshSuzerainty(s, power);
    if (power.suzerain !== null) {
      power.suzerainTurns++;
      s.players[power.suzerain].influence++;
    }
    power.levyCooldown = Math.max(0, power.levyCooldown - 1);
    power.hp = Math.min(100, power.hp + 3);
    if (s.turn < 8 || s.turn % 3 !== 0) continue;
    const target = s.units
      .filter(
        (u) =>
          u.commanderId === undefined &&
          power.hostileTo.includes(u.owner) &&
          distance(s.tiles[u.tile], s.tiles[power.tile]) <= 2,
      )
      .sort((a, b) => a.hp - b.hp)[0];
    if (target) {
      const before = appearance(target);
      const damage = Math.max(8, 18 + s.age * 5 - TERRAIN[s.tiles[target.tile].terrain].defense);
      target.hp -= damage;
      recordBattle(s, {
        attacker: null,
        defender: before,
        from: power.tile,
        to: target.tile,
        path: [power.tile, target.tile],
        ranged: true,
        damage,
        retaliation: 0,
        attackerAlive: true,
        defenderAlive: target.hp > 0,
        finalTile: power.tile,
      });
      if (target.owner === 0)
        recordEvent(
          s,
          `${power.name} raiders strike your ${UNITS[target.kind].name} for ${damage} damage.`,
          'war',
        );
      if (target.hp <= 0)
        s.units = s.units.filter((u) => u.id !== target.id && u.commanderId !== target.id);
    }
  }
  for (const unit of [...s.units])
    if (unit.levyTurns !== undefined) {
      unit.levyTurns--;
      if (unit.levyTurns <= 0) {
        s.units = s.units.filter((u) => u.id !== unit.id);
        if (unit.owner === 0)
          recordEvent(s, 'A levied unit has completed its service and returned home.');
      }
    }
}
export function transitionIndependents(s: GameState) {
  for (const power of s.independentPowers ?? []) {
    for (const player of s.players)
      power.standing[player.id] = Math.floor((power.standing[player.id] ?? 0) / 2);
    power.envoys = {};
    power.suzerain = null;
    power.suzerainTurns = 0;
    power.levyCooldown = 0;
    power.hp = 100;
    refreshSuzerainty(s, power);
  }
}
