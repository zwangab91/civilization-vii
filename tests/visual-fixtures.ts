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
