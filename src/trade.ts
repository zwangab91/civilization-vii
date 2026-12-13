import {
  UNITS,
  type GameState,
  type City,
  type Unit,
  type TradeRoute,
  type Yields,
} from './catalog';
import { neighbors, distance } from './hex';
import { relationBetween } from './diplomaticSystems';
import { powerAt } from './independents';

const hostile = (s: GameState, a: number, b: number) => relationBetween(s, a, b)?.status === 'war';
export function tradePath(
  s: GameState,
  from: City,
  to: City,
  owner: number,
  limit = 35,
): number[] | null {
  const previous = new Map<number, number | null>([[from.tile, null]]),
    queue = [from.tile],
    depth = new Map([[from.tile, 0]]);
  while (queue.length) {
    const id = queue.shift()!;
    if (id === to.tile) {
      const path: number[] = [];
      for (let at: number | null = id; at !== null; at = previous.get(at) ?? null) path.push(at);
      return path.reverse();
    }
    if (depth.get(id)! >= limit) continue;
    for (const t of neighbors(s, s.tiles[id])) {
      if (
        previous.has(t.id) ||
        t.terrain === 'mountain' ||
        !!powerAt(s, t.id) ||
        (t.terrain === 'ocean' && !s.players[owner].techs.includes('navigation')) ||
        (t.owner !== null && hostile(s, owner, t.owner))
      )
        continue;
      if (owner === 0 && !t.revealed) continue;
      previous.set(t.id, id);
      depth.set(t.id, depth.get(id)! + 1);
      queue.push(t.id);
    }
  }
  return null;
}
export function tradeCapacity(s: GameState, owner = 0) {
  return (
    1 +
    s.age +
    s.cities.filter((c) => c.owner === owner && c.buildings.includes('market')).length +
    (s.players[owner].civilization === 'saffron' ? 1 : 0)
  );
}
export function merchantOrigin(s: GameState, merchant: Unit) {
  return (
    s.cities.find((c) => c.id === merchant.homeCityId && c.owner === merchant.owner) ??
    s.cities
      .filter((c) => c.owner === merchant.owner)
      .sort(
        (a, b) =>
          distance(s.tiles[a.tile], s.tiles[merchant.tile]) -
          distance(s.tiles[b.tile], s.tiles[merchant.tile]),
      )[0]
  );
}
export function merchantDestinations(s: GameState, merchant: Unit): City[] {
  if (merchant.kind !== 'merchant' || merchant.moves < 1 || s.winner !== null || s.transition)
    return [];
  const origin = merchantOrigin(s, merchant);
  if (!origin) return [];
  return s.cities.filter(
    (c) =>
      c.id !== origin.id &&
      distance(s.tiles[c.tile], s.tiles[merchant.tile]) <= 1 &&
      !hostile(s, merchant.owner, c.owner) &&
      (merchant.owner !== 0 || s.tiles[c.tile].revealed) &&
      !(s.tradeRoutes ?? []).some(
        (r) => r.owner === merchant.owner && r.origin === origin.id && r.destination === c.id,
      ) &&
      tradePath(s, origin, c, merchant.owner),
  );
}
export function establishTradeRoute(
  s: GameState,
  unitId: number,
  destinationId: number,
  owner = 0,
): string | null {
  const merchant = s.units.find((u) => u.id === unitId && u.owner === owner),
    destination = s.cities.find((c) => c.id === destinationId);
  if (!merchant || !destination || !merchantDestinations(s, merchant).includes(destination))
    return 'Move a merchant next to another peaceful settlement, with an explored path from home and movement remaining.';
  if ((s.tradeRoutes ?? []).filter((r) => r.owner === owner).length >= tradeCapacity(s, owner))
    return 'Your trade route capacity is full. Build a market or advance to the next age.';
  const origin = merchantOrigin(s, merchant)!,
    path = tradePath(s, origin, destination, owner)!;
  s.tradeRoutes ??= [];
  s.tradeRoutes.push({
    id: s.nextId++,
    owner,
    origin: origin.id,
    destination: destination.id,
    partner: destination.owner,
    path,
    remaining: 25,
  });
  s.units = s.units.filter((u) => u.id !== merchant.id);
  if (owner === 0) {
    s.events.unshift({
      turn: s.turn,
      type: 'good',
      text: `A trade route now connects ${origin.name} and ${destination.name} for 25 turns.`,
    });
    s.events = s.events.slice(0, 60);
  }
  return null;
}
export function routeActive(s: GameState, route: TradeRoute) {
  const origin = s.cities.find((c) => c.id === route.origin),
    destination = s.cities.find((c) => c.id === route.destination);
  return (
    !!origin &&
    !!destination &&
    origin.owner === route.owner &&
    destination.owner === route.partner &&
    route.remaining > 0 &&
    !hostile(s, route.owner, route.partner) &&
    !s.units.some(
      (u) =>
        u.commanderId === undefined &&
        hostile(s, route.owner, u.owner) &&
        route.path.includes(u.tile),
    )
  );
}
export function importedResources(s: GameState, owner: number) {
  const destinations = (s.tradeRoutes ?? [])
    .filter((r) => r.owner === owner && r.partner !== owner && routeActive(s, r))
    .map((r) => r.destination);
  return s.tiles.filter(
    (t) =>
      t.resource &&
      t.district === 'rural' &&
      t.settlementId !== undefined &&
      destinations.includes(t.settlementId),
  );
}
export function tradeYields(s: GameState, owner: number): Yields {
  const y: Yields = { food: 0, production: 0, gold: 0, science: 0, culture: 0 };
  for (const route of s.tradeRoutes ?? [])
    if (routeActive(s, route)) {
      if (route.owner === owner) {
        y.gold += route.partner === owner ? 2 : 5;
        y.culture += route.partner === owner ? 0 : 1;
      }
      if (route.partner === owner && route.owner !== owner) y.gold += 2;
    }
  return y;
}
export function cancelTradeRoute(s: GameState, id: number, owner = 0): string | null {
  if (
    s.winner !== null ||
    s.transition ||
    !s.tradeRoutes?.some((r) => r.id === id && r.owner === owner)
  )
    return 'This route cannot be canceled.';
  s.tradeRoutes = s.tradeRoutes.filter((r) => r.id !== id);
  cleanTradeAssignments(s);
  return null;
}
export function plunderTradeRoute(
  s: GameState,
  id: number,
  unitId: number,
  owner = 0,
): string | null {
  const route = s.tradeRoutes?.find((r) => r.id === id),
    unit = s.units.find((u) => u.id === unitId && u.owner === owner);
  if (
    s.winner !== null ||
    s.transition ||
    !route ||
    !unit ||
    UNITS[unit.kind].strength === 0 ||
    unit.commanderId !== undefined ||
    unit.moves < 1 ||
    !hostile(s, owner, route.owner) ||
    !route.path.includes(unit.tile)
  )
    return 'A deployed military unit must stand on a hostile trade route with movement remaining.';
  s.players[owner].gold += 60;
  unit.moves = 0;
  s.tradeRoutes = s.tradeRoutes!.filter((r) => r.id !== id);
  cleanTradeAssignments(s);
  s.events.unshift({
    turn: s.turn,
    type: 'war',
    text: `${s.players[owner].name} plundered a trade route for 60 gold.`,
  });
  return null;
}
export function cleanTradeRoutes(s: GameState) {
  s.tradeRoutes = s.tradeRoutes?.filter(
    (r) =>
      s.cities.some((c) => c.id === r.origin && c.owner === r.owner) &&
      s.cities.some((c) => c.id === r.destination && c.owner === r.partner) &&
      r.remaining > 0 &&
      !hostile(s, r.owner, r.partner),
  );
  cleanTradeAssignments(s);
}
export function cleanTradeAssignments(s: GameState) {
  for (const player of s.players) {
    const imports = importedResources(s, player.id).map((t) => t.id);
    for (const id of Object.keys(player.resourceAssignments))
      if (s.tiles[Number(id)]?.owner !== player.id && !imports.includes(Number(id)))
        delete player.resourceAssignments[Number(id)];
  }
}
export function tickTrade(s: GameState) {
  for (const r of s.tradeRoutes ?? []) {
    r.remaining--;
    if (r.remaining === 0 && r.owner === 0)
      s.events.unshift({
        turn: s.turn,
        type: 'info',
        text: 'A merchant route has expired. Send another merchant to renew trade.',
      });
  }
  cleanTradeRoutes(s);
  s.events = s.events.slice(0, 60);
}
