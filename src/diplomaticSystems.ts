import { type AgreementKind, type GameState, type Relation, type Yields } from './catalog';

export const AGREEMENTS: {
  id: AgreementKind;
  name: string;
  cost: number;
  favor: number;
  icon: string;
  description: string;
}[] = [
  {
    id: 'research',
    name: 'Research collaboration',
    cost: 20,
    favor: 0,
    icon: 'science',
    description: '+3 science to both civilizations for 15 turns. Support adds +2 science.',
  },
  {
    id: 'culture',
    name: 'Cultural exchange',
    cost: 20,
    favor: 0,
    icon: 'culture',
    description: '+3 culture to both civilizations for 15 turns. Support adds +2 culture.',
  },
  {
    id: 'open-borders',
    name: 'Open borders',
    cost: 15,
    favor: 10,
    icon: 'globe',
    description: 'Peaceful access to each other’s settlements for 15 turns.',
  },
  {
    id: 'alliance',
    name: 'Alliance',
    cost: 40,
    favor: 50,
    icon: 'handshake',
    description:
      '+2 gold and +1 influence to both sides each turn. Lasts 25 turns and prevents surprise AI wars.',
  },
];
export function relationBetween(state: GameState, a: number, b: number): Relation | undefined {
  if (a === b || (a !== 0 && b !== 0)) return undefined;
  return state.relations.find((r) => r.player === (a === 0 ? b : a));
}
function event(state: GameState, text: string, type: 'info' | 'good' | 'war' = 'info') {
  state.events.unshift({ turn: state.turn, text, type });
  state.events = state.events.slice(0, 60);
}
export function hasAgreement(state: GameState, a: number, b: number, kind: AgreementKind) {
  const r = relationBetween(state, a, b);
  return r?.status === 'peace' && r.agreements?.some((x) => x.kind === kind && x.remaining > 0);
}
export function proposeAgreement(
  state: GameState,
  partner: number,
  kind: AgreementKind,
  owner = 0,
): string | null {
  const r = relationBetween(state, owner, partner),
    rule = AGREEMENTS.find((a) => a.id === kind),
    p = state.players[owner],
    other = state.players[partner];
  if (state.winner !== null || state.transition || !r?.met || r.status !== 'peace' || !rule)
    return 'Meet this civilization and make peace before proposing an agreement.';
  if (hasAgreement(state, owner, partner, kind)) return 'This agreement is already active.';
  if (r.favor < rule.favor)
    return `${rule.name} requires ${rule.favor} relationship. Send a gift or build cooperation first.`;
  if (p.influence < rule.cost) return `This proposal requires ${rule.cost} influence.`;
  if (other.influence < rule.cost)
    return 'Your partner does not have enough influence to participate yet.';
  p.influence -= rule.cost;
  other.influence -= rule.cost;
  r.agreements ??= [];
  r.agreements.push({ kind, remaining: kind === 'alliance' ? 25 : 15, supported: false });
  r.favor = Math.min(100, r.favor + 10);
  delete r.offer;
  delete r.offerTurn;
  event(state, `${p.name} and ${other.name} begin ${rule.name.toLowerCase()}.`, 'good');
  return null;
}
export function supportAgreement(
  state: GameState,
  partner: number,
  kind: AgreementKind,
  owner = 0,
): string | null {
  const r = relationBetween(state, owner, partner),
    agreement = r?.agreements?.find((a) => a.kind === kind);
  if (
    state.winner !== null ||
    state.transition ||
    r?.status !== 'peace' ||
    !agreement ||
    !['research', 'culture'].includes(kind) ||
    agreement.supported
  )
    return 'Choose an active research or cultural agreement that is not yet supported.';
  if (state.players[owner].influence < 10)
    return 'Supporting this agreement requires 10 influence.';
  state.players[owner].influence -= 10;
  agreement.supported = true;
  event(state, 'Additional diplomatic support strengthens your shared endeavor.', 'good');
  return null;
}
export function declineOffer(state: GameState, partner: number): string | null {
  const r = state.relations.find((r) => r.player === partner);
  if (!r?.offer || state.transition || state.winner !== null)
    return 'No diplomatic offer is pending.';
  delete r.offer;
  delete r.offerTurn;
  r.favor = Math.max(-100, r.favor - 5);
  return null;
}
export function influenceAction(
  state: GameState,
  partner: number,
  action: 'sanction' | 'war-support',
  owner = 0,
): string | null {
  const r = relationBetween(state, owner, partner),
    p = state.players[owner];
  if (state.winner !== null || state.transition || !r?.met)
    return 'This diplomatic action is unavailable.';
  if (action === 'sanction') {
    if ((r.sanctionsTurns ?? 0) > 0) return 'Sanctions are already in force.';
    if (p.influence < 30) return 'Sanctions require 30 influence.';
    p.influence -= 30;
    r.sanctionedBy = owner;
    r.sanctionsTurns = 10;
    r.favor = Math.max(-100, r.favor - 30);
    event(
      state,
      `${p.name} imposes economic sanctions on ${state.players[partner].name}: −4 gold per turn for 10 turns.`,
      'war',
    );
  } else {
    if (r.status !== 'war') return 'War support can only be raised during a war.';
    const direction = owner === 0 ? 1 : -1;
    if ((r.warSupport ?? 0) * direction >= 6)
      return 'Your war support advantage is already at its maximum.';
    if (p.influence < 25) return 'Raising war support requires 25 influence.';
    p.influence -= 25;
    r.warSupport = Math.max(-6, Math.min(6, (r.warSupport ?? 0) + direction * 2));
    event(state, `${p.name} rallies diplomatic support for the war.`, 'war');
  }
  return null;
}
export function diplomacyYields(state: GameState, owner: number): Yields {
  const y: Yields = { food: 0, production: 0, gold: 0, science: 0, culture: 0 };
  for (const r of state.relations.filter((r) => owner === 0 || r.player === owner)) {
    if (r.status === 'peace')
      for (const a of r.agreements ?? []) {
        if (a.kind === 'research') y.science += 3 + (a.supported ? 2 : 0);
        if (a.kind === 'culture') y.culture += 3 + (a.supported ? 2 : 0);
        if (a.kind === 'alliance') y.gold += 2;
      }
    if ((r.sanctionsTurns ?? 0) > 0 && r.sanctionedBy !== owner) y.gold -= 4;
  }
  return y;
}
export function warSupport(state: GameState, owner: number) {
  return state.relations
    .filter((r) => r.status === 'war' && (owner === 0 || r.player === owner))
    .reduce((sum, r) => sum + (r.warSupport ?? 0) * (owner === 0 ? 1 : -1), 0);
}
export function warWeariness(state: GameState, owner: number) {
  return state.relations
    .filter((r) => r.status === 'war' && (owner === 0 || r.player === owner))
    .reduce(
      (sum, r) =>
        sum +
        Math.max(
          0,
          Math.floor((r.warTurns ?? 0) / 5) - (r.warSupport ?? 0) * (owner === 0 ? 1 : -1),
        ),
      0,
    );
}
export function tickDiplomacy(state: GameState) {
  for (const r of state.relations) {
    if (r.offer && (r.status === 'war' || state.turn - (r.offerTurn ?? 0) > 5)) {
      delete r.offer;
      delete r.offerTurn;
    }
    if (r.status === 'war') {
      r.warTurns = (r.warTurns ?? 0) + 1;
      r.agreements = [];
    } else {
      r.warTurns = 0;
      r.warSupport = 0;
      for (const a of r.agreements ?? []) {
        if (a.kind === 'alliance') {
          state.players[0].influence++;
          state.players[r.player].influence++;
        }
        a.remaining--;
        if (a.remaining === 0)
          event(
            state,
            `${AGREEMENTS.find((x) => x.id === a.kind)!.name} with ${state.players[r.player].name} has expired.`,
          );
      }
      r.agreements = r.agreements?.filter((a) => a.remaining > 0);
    }
    if ((r.sanctionsTurns ?? 0) > 0) r.sanctionsTurns!--;
    if (r.sanctionsTurns === 0) delete r.sanctionedBy;
  }
}
