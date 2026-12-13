import {
  newGame,
  distance,
  growthSites,
  allocateGrowth,
  buildingSites,
  placeBuilding,
  serialize,
  deserialize,
  type Building,
  addUnit,
  tileAt,
  type UnitKind,
} from '../src/engine';

/** Reproducible developed city, built through the same district-placement functions as play. */
export function developedCity(civilization = 'aurelia') {
  const s = newGame(73421, { civilization });
  const city = s.cities[0];
  for (let i = 0; i < 12; i++) {
    const site = growthSites(s, city).sort(
      (a, b) =>
        distance(a, s.tiles[city.tile]) - distance(b, s.tiles[city.tile]) ||
        Number(a.terrain === 'hills') - Number(b.terrain === 'hills'),
    )[0];
    if (!site) break;
    city.population++;
    city.pendingGrowth++;
    const error = allocateGrowth(s, city.id, site.id);
    if (error) throw new Error(error);
  }
  for (const building of [
    'library',
    'granary',
    'market',
    'temple',
    'monument',
    'walls',
  ] as Building[]) {
    const site = buildingSites(s, city, building).find((t) => !t.buildings?.length);
    if (!site || !placeBuilding(s, city, building, site.id))
      throw new Error(`Could not place ${building}`);
  }
  return deserialize(serialize(s));
}

/** Valid review save with a clear field and coast for inspecting each authored unit class. */
export function unitShowcase() {
  const s = newGame(73421);
  const center = s.tiles[s.cities[0].tile];
  s.units = [];
  s.independentPowers = [];
  for (const tile of s.tiles) {
    delete tile.independentId;
    if (distance(tile, center) <= 7) {
      tile.revealed = true;
      tile.terrain = 'grassland';
      delete tile.resource;
      delete tile.improvement;
    }
  }
  const site = (q: number, r: number) => tileAt(s, center.q + q, center.r + r)!;
  for (let q = -5; q <= 5; q++)
    for (let r = 3; r <= 5; r++) {
      const tile = site(q, r);
      if (tile && tile.settlementId === undefined) tile.terrain = 'ocean';
    }
  for (const [kind, q, r] of [
    ['archer', -1, -2],
    ['cavalry', 1, -2],
    ['siege', 3, -2],
    ['merchant', 2, 0],
    ['scout', -2, 0],
    ['commander', 0, 1],
    ['galley', -3, 3],
    ['frigate', -1, 3],
    ['settler', 1, 3],
  ] as [UnitKind, number, number][]) {
    addUnit(s, 0, kind, site(q, r).id);
  }
  s.players[0].techs.push('navigation');
  return deserialize(serialize(s));
}
