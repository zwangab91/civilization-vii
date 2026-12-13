import type { GameState } from '../catalog';

/** Only visible geometry can invalidate a rendered scene; economy/UI changes are separate. */
export function sceneGeometryKeys(state: GameState, artReady: boolean) {
  const terrain =
    `${state.seed}:` +
    state.tiles
      .map((t) =>
        t.revealed
          ? `${t.terrain}:${t.resource ?? ''}:${t.owner ?? 'n'}:${t.improvement ?? ''}:${t.district ?? ''}:${t.independentId ?? ''}`
          : '?',
      )
      .join('|');
  const cities =
    `${artReady}:${terrain}:${state.players.map((p) => p.civilization).join(',')}:` +
    state.cities
      .filter((c) => state.tiles[c.tile].revealed)
      .map((c) => `${c.id},${c.tile},${c.owner},${c.population},${c.kind},${c.buildings.join('.')}`)
      .join('|') +
    ':' +
    state.tiles
      .filter((t) => t.revealed && t.district === 'urban')
      .map((t) => `${t.id}:${t.settlementId}:${t.buildings?.join('.')}`)
      .join('|') +
    ':' +
    (state.independentPowers ?? [])
      .filter((p) => state.tiles[p.tile].revealed)
      .map((p) => `${p.id}:${p.tile}:${p.kind}`)
      .join('|');
  const units =
    `${artReady}:${terrain}:` +
    state.units
      .filter((u) => u.commanderId === undefined && state.tiles[u.tile].revealed)
      .map((u) => `${u.id},${u.kind},${u.owner},${u.tile}`)
      .join('|');
  return { terrain, cities, units };
}
