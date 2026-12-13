import { WIDTH, HEIGHT, DIRECTIONS, type GameState, type Tile } from './catalog';

export function tileAt(state: Pick<GameState, 'tiles'>, q: number, r: number) {
  const col = q + Math.floor(r / 2);
  return r >= 0 && r < HEIGHT && col >= 0 && col < WIDTH ? state.tiles[r * WIDTH + col] : undefined;
}
export function distance(a: Pick<Tile, 'q' | 'r'>, b: Pick<Tile, 'q' | 'r'>) {
  return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
}
export function neighbors(state: Pick<GameState, 'tiles'>, tile: Tile) {
  return DIRECTIONS.map(([q, r]) => tileAt(state, tile.q + q, tile.r + r)).filter(
    (t): t is Tile => !!t,
  );
}
