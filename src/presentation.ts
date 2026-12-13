import type { GameState, Unit, UnitKind } from './catalog';

export interface UnitAppearance {
  id: number;
  owner: number;
  kind: UnitKind;
  tile: number;
}
export const appearance = (unit: Unit): UnitAppearance => ({
  id: unit.id,
  owner: unit.owner,
  kind: unit.kind,
  tile: unit.tile,
});
export interface TravelCue {
  type: 'travel';
  unit: UnitAppearance;
  path: number[];
  visible: boolean[];
  mode: 'move' | 'pack' | 'deploy';
}
export interface BattleCue {
  type: 'battle';
  attacker: UnitAppearance | null;
  defender?: UnitAppearance;
  from: number;
  to: number;
  path: number[];
  visible: boolean[];
  ranged: boolean;
  damage: number;
  retaliation: number;
  attackerAlive: boolean;
  defenderAlive: boolean;
  finalTile: number;
}
export type PresentationCue = TravelCue | BattleCue;

// Presentation is transient: it is never a save field or an input to the simulation.
const queues = new WeakMap<GameState, PresentationCue[]>();
function enqueue(state: GameState, cue: PresentationCue) {
  if (!cue.visible.some(Boolean)) return;
  const queue = queues.get(state) ?? [];
  queue.push(cue);
  if (queue.length > 96) queue.shift();
  queues.set(state, queue);
}
export function recordTravel(
  state: GameState,
  unit: UnitAppearance,
  path: number[],
  mode: TravelCue['mode'] = 'move',
) {
  enqueue(state, {
    type: 'travel',
    unit: { ...unit },
    path: [...path],
    visible: path.map((id) => state.tiles[id].revealed),
    mode,
  });
}
export function recordBattle(state: GameState, cue: Omit<BattleCue, 'type' | 'visible'>) {
  enqueue(state, {
    ...cue,
    type: 'battle',
    attacker: cue.attacker ? { ...cue.attacker } : null,
    defender: cue.defender ? { ...cue.defender } : undefined,
    path: [...cue.path],
    visible: cue.path.map((id) => state.tiles[id].revealed),
  });
}
export function drainPresentation(state: GameState): PresentationCue[] {
  const queue = queues.get(state) ?? [];
  queues.delete(state);
  return queue;
}
