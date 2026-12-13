import { transitionIndependents } from './independents';
import {
  AGE_LENGTH,
  AGES,
  TECHS,
  UNITS,
  type Age,
  type City,
  type GameState,
  type LegacyPath,
  type Player,
  type Yields,
} from './catalog';

export const LEADERS = [
  {
    id: 'lyra',
    name: 'Lyra the Founder',
    icon: 'flag',
    description: '+1 settlement limit. Town promotion costs 20% less.',
    bonus: 'expansion',
  },
  {
    id: 'nasir',
    name: 'Nasir the Envoy',
    icon: 'handshake',
    description: '+2 influence and +2 gold per settlement each turn.',
    bonus: 'diplomacy',
  },
  {
    id: 'elara',
    name: 'Elara the Scholar',
    icon: 'book-open',
    description: '+2 science and +1 culture per settlement each turn.',
    bonus: 'science',
  },
];
export const CIVILIZATIONS = [
  {
    id: 'aurelia',
    name: 'Aurelian Republic',
    age: 0,
    icon: 'sun',
    description: '+2 culture in cities and +2 happiness in every settlement.',
    bonus: 'culture',
  },
  {
    id: 'saffron',
    name: 'Saffron Dominion',
    age: 0,
    icon: 'coins',
    description: '+3 gold in every settlement and +1 resource slot.',
    bonus: 'economic',
  },
  {
    id: 'verdant',
    name: 'Verdant League',
    age: 0,
    icon: 'tree',
    description: '+2 food and +2 science in every settlement.',
    bonus: 'science',
  },
  {
    id: 'mariner',
    name: 'Mariner Commonwealth',
    age: 1,
    icon: 'ship',
    description: '+4 gold per settlement and +1 settlement limit.',
    bonus: 'economic',
  },
  {
    id: 'celestial',
    name: 'Celestial Principality',
    age: 1,
    icon: 'telescope',
    description: '+4 science in cities and +2 happiness.',
    bonus: 'science',
  },
  {
    id: 'highland',
    name: 'Highland Confederacy',
    age: 1,
    icon: 'shield',
    description: '+6 combat strength and +3 production in cities.',
    bonus: 'military',
  },
  {
    id: 'meridian',
    name: 'Meridian Federation',
    age: 2,
    icon: 'cog',
    description: '+6 production in cities and +2 resource slots.',
    bonus: 'economic',
  },
  {
    id: 'aurora',
    name: 'Aurora Union',
    age: 2,
    icon: 'science',
    description: '+6 science and +2 culture in cities.',
    bonus: 'science',
  },
  {
    id: 'elysian',
    name: 'Elysian Assembly',
    age: 2,
    icon: 'landmark',
    description: '+6 culture in cities and +4 happiness.',
    bonus: 'culture',
  },
] as const;
export const CIVICS = [
  {
    id: 'chiefdom',
    name: 'Chiefdom',
    cost: 18,
    age: 0,
    requires: [] as string[],
    icon: 'crown',
    description: 'Unlock Tradition and Surveyors policies.',
  },
  {
    id: 'citizenship',
    name: 'Citizenship',
    cost: 30,
    age: 0,
    requires: ['chiefdom'],
    icon: 'users',
    description: 'Unlock Public Works and a third policy slot.',
  },
  {
    id: 'discipline',
    name: 'Discipline',
    cost: 25,
    age: 0,
    requires: ['chiefdom'],
    icon: 'shield',
    description: 'Unlock the Martial Law policy.',
  },
  {
    id: 'commerce',
    name: 'Commerce',
    cost: 35,
    age: 0,
    requires: ['citizenship'],
    icon: 'coins',
    description: 'Unlock Trade Charters.',
  },
  {
    id: 'feudalism',
    name: 'Feudalism',
    cost: 65,
    age: 1,
    requires: [],
    icon: 'landmark',
    description: 'Unlock Land Grants and a fourth policy slot.',
  },
  {
    id: 'guilds',
    name: 'Guilds',
    cost: 80,
    age: 1,
    requires: ['feudalism'],
    icon: 'hammer',
    description: 'Unlock Craft Guilds.',
  },
  {
    id: 'scholarship',
    name: 'Scholarship',
    cost: 90,
    age: 1,
    requires: ['feudalism'],
    icon: 'book-open',
    description: 'Unlock Scientific Patronage.',
  },
  {
    id: 'tolerance',
    name: 'Tolerance',
    cost: 90,
    age: 1,
    requires: ['feudalism'],
    icon: 'sun',
    description: 'Unlock Civic Tolerance.',
  },
  {
    id: 'nationalism',
    name: 'Nationalism',
    cost: 140,
    age: 2,
    requires: [],
    icon: 'flag',
    description: 'Unlock Mobilization and a fifth policy slot.',
  },
  {
    id: 'democracy',
    name: 'Democracy',
    cost: 170,
    age: 2,
    requires: ['nationalism'],
    icon: 'users',
    description: 'Unlock Universal Education.',
  },
  {
    id: 'massmedia',
    name: 'Mass Media',
    cost: 190,
    age: 2,
    requires: ['democracy'],
    icon: 'culture',
    description: 'Unlock Cultural Exchange; required for a cultural victory.',
  },
];
export const POLICIES = [
  {
    id: 'tradition',
    name: 'Tradition',
    civic: 'chiefdom',
    icon: 'landmark',
    description: '+2 culture per settlement.',
  },
  {
    id: 'surveyors',
    name: 'Surveyors',
    civic: 'chiefdom',
    icon: 'compass',
    description: '+1 settlement limit.',
  },
  {
    id: 'public-works',
    name: 'Public Works',
    civic: 'citizenship',
    icon: 'wheat',
    description: '+2 food and +1 production per settlement.',
  },
  {
    id: 'martial',
    name: 'Martial Law',
    civic: 'discipline',
    icon: 'shield',
    description: '+4 combat strength.',
  },
  {
    id: 'charters',
    name: 'Trade Charters',
    civic: 'commerce',
    icon: 'coins',
    description: '+3 gold per settlement.',
  },
  {
    id: 'land-grants',
    name: 'Land Grants',
    civic: 'feudalism',
    icon: 'flag',
    description: '+1 settlement limit and +2 food.',
  },
  {
    id: 'craft-guilds',
    name: 'Craft Guilds',
    civic: 'guilds',
    icon: 'hammer',
    description: '+3 production per settlement.',
  },
  {
    id: 'patronage',
    name: 'Scientific Patronage',
    civic: 'scholarship',
    icon: 'science',
    description: '+3 science per settlement.',
  },
  {
    id: 'tolerance',
    name: 'Civic Tolerance',
    civic: 'tolerance',
    icon: 'sun',
    description: '+4 happiness per settlement.',
  },
  {
    id: 'mobilization',
    name: 'Mobilization',
    civic: 'nationalism',
    icon: 'swords',
    description: '+8 combat strength; -2 happiness.',
  },
  {
    id: 'education',
    name: 'Universal Education',
    civic: 'democracy',
    icon: 'book-open',
    description: '+5 science and +1 culture per settlement.',
  },
  {
    id: 'exchange',
    name: 'Cultural Exchange',
    civic: 'massmedia',
    icon: 'culture',
    description: '+5 culture per settlement.',
  },
];
export const LEGACY_PATHS: LegacyPath[] = ['science', 'culture', 'economic', 'military'];
export function civilization(player: Player) {
  return CIVILIZATIONS.find((c) => c.id === player.civilization)!;
}
export function policySlots(player: Player) {
  return (
    2 + ['citizenship', 'feudalism', 'nationalism'].filter((c) => player.civics.includes(c)).length
  );
}
export function availableCivics(player: Player) {
  return CIVICS.filter(
    (c) =>
      c.age <= player.age &&
      !player.civics.includes(c.id) &&
      c.requires.every((r) => player.civics.includes(r)),
  );
}
export function chooseCivic(state: GameState, id: string, owner = 0): string | null {
  if (state.winner !== null || state.transition)
    return 'Resolve the current campaign decision first.';
  const p = state.players[owner];
  if (!availableCivics(p).some((c) => c.id === id)) return 'This civic is not available.';
  if (p.civic !== id) {
    p.civic = id;
    p.civicProgress = 0;
  }
  return null;
}
export function choosePolicy(state: GameState, slot: number, id: string, owner = 0): string | null {
  const p = state.players[owner],
    policy = POLICIES.find((p) => p.id === id);
  if (
    state.winner !== null ||
    state.transition ||
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot >= policySlots(p)
  )
    return 'This policy slot is unavailable.';
  if (id !== '' && (!policy || !p.civics.includes(policy.civic)))
    return 'Research the required civic first.';
  if (id && p.policies.some((x, i) => x === id && i !== slot))
    return 'That policy is already active.';
  while (p.policies.length <= slot) p.policies.push('');
  p.policies[slot] = id;
  return null;
}
export function settlementLimit(p: Player) {
  return (
    3 +
    p.age * 2 +
    (p.leaderId === 'lyra' ? 1 : 0) +
    (p.civilization === 'mariner' ? 1 : 0) +
    ['surveyors', 'land-grants'].filter((id) => p.policies.includes(id)).length
  );
}
export function governanceYields(p: Player, city: City, y: Yields) {
  if (p.leaderId === 'nasir') y.gold += 2;
  if (p.leaderId === 'elara') {
    y.science += 2;
    y.culture++;
  }
  const bonuses: Record<string, Partial<Yields>> = {
    tradition: { culture: 2 },
    'public-works': { food: 2, production: 1 },
    charters: { gold: 3 },
    'land-grants': { food: 2 },
    'craft-guilds': { production: 3 },
    patronage: { science: 3 },
    education: { science: 5, culture: 1 },
    exchange: { culture: 5 },
  };
  for (const id of p.policies)
    for (const [key, value] of Object.entries(bonuses[id] ?? {})) y[key as keyof Yields] += value;
  if (p.civilization === 'verdant') {
    y.food += 2;
    y.science += 2;
  }
  if (p.civilization === 'saffron') y.gold += 3;
  if (p.civilization === 'mariner') y.gold += 4;
  if (city.kind === 'city') {
    if (p.civilization === 'aurelia') y.culture += 2;
    if (p.civilization === 'celestial') y.science += 4;
    if (p.civilization === 'highland') y.production += 3;
    if (p.civilization === 'meridian') y.production += 6;
    if (p.civilization === 'aurora') {
      y.science += 6;
      y.culture += 2;
    }
    if (p.civilization === 'elysian') y.culture += 6;
  }
  for (const bonus of p.legacyBonuses)
    if (bonus !== 'military') y[bonus === 'economic' ? 'gold' : bonus] += 2;
}
export function governanceStrength(p: Player) {
  return (
    (p.policies.includes('martial') ? 4 : 0) +
    (p.policies.includes('mobilization') ? 8 : 0) +
    (p.civilization === 'highland' ? 6 : 0) +
    p.legacyBonuses.filter((b) => b === 'military').length * 4
  );
}
export function legacyProgress(state: GameState, owner = 0) {
  const p = state.players[owner],
    settlements = state.cities.filter((c) => c.owner === owner);
  const values = {
    science: p.techs.filter((id) => TECHS.find((t) => t.id === id)?.era === state.age).length,
    culture: settlements.reduce((n, c) => n + c.buildings.length, 0),
    economic: Object.keys(p.resourceAssignments).length,
    military: settlements.length,
  };
  const thresholds: Record<LegacyPath, number[]> = {
    science: [3, 5, 7],
    culture: [3 + state.age * 3, 6 + state.age * 3, 9 + state.age * 3],
    economic: [2, 4, 6],
    military: [2, 3, 5],
  };
  return LEGACY_PATHS.map((path) => ({
    path,
    value: values[path],
    thresholds: thresholds[path],
    milestones: thresholds[path].filter((t) => values[path] >= t).length,
  }));
}
export function advanceCivics(state: GameState, p: Player, income: Yields) {
  p.influence += 2 + (p.leaderId === 'nasir' ? 2 : 0) + Math.floor(income.culture / 5);
  if (!p.civic) return null;
  p.civicProgress += income.culture;
  const civic = CIVICS.find((c) => c.id === p.civic)!;
  if (p.civicProgress < civic.cost) return null;
  p.civics.push(civic.id);
  p.civic = null;
  p.civicProgress = 0;
  return civic;
}
export function tickAge(state: GameState): boolean {
  if (state.winner !== null || state.transition) return false;
  state.ageTurn++;
  state.ageProgress = Math.min(100, Math.floor((state.ageTurn / AGE_LENGTH) * 100));
  if (state.ageProgress < 100 || state.age === 2) return false;
  state.transition = { from: state.age, to: (state.age + 1) as Age };
  return true;
}
export function transitionAge(
  state: GameState,
  civilizationId: string,
  bonus: LegacyPath | null,
): string | null {
  if (!state.transition) return 'No age transition is pending.';
  const chosen = CIVILIZATIONS.find(
    (c) => c.id === civilizationId && c.age === state.transition!.to,
  );
  if (!chosen) return 'Choose a civilization from the coming age.';
  const earned = legacyProgress(state).reduce((n, p) => n + p.milestones, 0);
  if (bonus && (!LEGACY_PATHS.includes(bonus) || state.players[0].legacyPoints + earned < 2))
    return 'A legacy bonus requires two legacy points.';
  const next = state.transition.to;
  for (const p of state.players) {
    const progress = legacyProgress(state, p.id),
      points = progress.reduce((n, t) => n + t.milestones, 0);
    p.legacies.push({
      age: state.age,
      civilization: p.civilization,
      milestones: Object.fromEntries(progress.map((t) => [t.path, t.milestones])) as Record<
        LegacyPath,
        number
      >,
      points,
    });
    p.legacyPoints += points;
    const reward =
      p.id === 0 ? bonus : progress.sort((a, b) => b.milestones - a.milestones)[0].path;
    if (reward && p.legacyPoints >= 2) {
      p.legacyBonuses.push(reward);
      p.legacyPoints -= 2;
    }
    const civ = p.id === 0 ? chosen : CIVILIZATIONS.filter((c) => c.age === next)[p.id % 3];
    p.civilization = civ.id;
    p.name = civ.name;
    p.age = next;
    p.research = TECHS.find((t) => t.era === next && t.requires.length === 0)?.id ?? null;
    p.researchProgress = 0;
    p.civic = CIVICS.find((c) => c.age === next && c.requires.length === 0)?.id ?? null;
    p.civicProgress = 0;
    p.gold += 60;
    p.influence += 20;
    p.resourceAssignments = {};
  }
  for (const city of state.cities) {
    city.kind = 'town';
    city.focus = 'growth';
    city.progress = 0;
    city.projectTile = null;
    city.projectProgress = {};
    city.production = 'warrior';
    city.celebrationTurns = 0;
    city.hp = 100;
  }
  for (const p of state.players) {
    const owned = state.cities.filter((c) => c.owner === p.id);
    const capital = owned.find((c) => c.capital) ?? owned[0];
    if (capital) capital.kind = 'city';
  }
  for (const relation of state.relations) {
    relation.status = 'peace';
    relation.trade = 0;
    relation.agreements = [];
    relation.warSupport = 0;
    relation.warTurns = 0;
    relation.sanctionsTurns = 0;
    delete relation.sanctionedBy;
    delete relation.offer;
    delete relation.offerTurn;
    relation.favor = Math.max(0, relation.favor);
  }
  for (const unit of state.units) {
    unit.hp = 100;
    unit.fortified = false;
    unit.moves =
      unit.commanderId === undefined
        ? UNITS[unit.kind].moves + (unit.promotions?.includes('mobility') ? 1 : 0)
        : 0;
  }
  state.age = next;
  state.ageTurn = 0;
  state.ageProgress = 0;
  state.transition = null;
  state.tradeRoutes = [];
  transitionIndependents(state);
  state.events.unshift({
    turn: state.turn,
    type: 'good',
    text: `The ${AGES[next]} Age begins. Civilizations transform; your leader and legacy endure.`,
  });
  return null;
}
