import type { GameState } from '../catalog';
import {
  appearance,
  type PresentationCue,
  type UnitAppearance,
  type BattleCue,
} from '../presentation';
import { coordinates, nearestTile } from './surface';

export interface UnitPose {
  x: number;
  z: number;
  angle: number;
  scale: number;
  lift: number;
  water: boolean;
  visible: boolean;
  progress: number;
}
export interface MotionClip {
  cue: PresentationCue;
  start: number;
  duration: number;
  role: 'travel' | 'attacker' | 'defender';
}
export interface BattleScene {
  cue: BattleCue;
  start: number;
  duration: number;
}
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => 0.5 - Math.cos(clamp(n) * Math.PI) / 2;
const angle = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.atan2(b.x - a.x, b.z - a.z);

function pathPose(
  state: GameState,
  path: number[],
  visible: boolean[],
  fraction: number,
): UnitPose {
  const f = clamp(fraction) * (path.length - 1),
    i = Math.min(path.length - 2, Math.floor(f)),
    a = coordinates(state.tiles[path[i]]),
    b = coordinates(state.tiles[path[i + 1]]),
    t = f - i;
  const x = a.x + (b.x - a.x) * t,
    z = a.z + (b.z - a.z) * t;
  return {
    x,
    z,
    angle: angle(a, b),
    scale: 1,
    lift: 0,
    water: nearestTile(state, x, z)?.terrain === 'ocean',
    visible:
      fraction >= 1 ? visible.at(-1)! : fraction <= 0 ? visible[0] : visible[i] && visible[i + 1],
    progress: clamp(fraction),
  };
}
export function clipPose(state: GameState, clip: MotionClip, now: number): UnitPose {
  const t = clamp((now - clip.start) / clip.duration),
    cue = clip.cue;
  if (cue.type === 'travel') {
    const pose = pathPose(state, cue.path, cue.visible, ease(t));
    pose.progress = t;
    pose.lift = pose.water
      ? 0
      : Math.sin(t * Math.PI) * Math.abs(Math.sin(t * cue.path.length * 12)) * 0.018;
    if (cue.mode === 'pack') pose.scale = 1 - ease(Math.max(0, (t - 0.55) / 0.45));
    if (cue.mode === 'deploy') pose.scale = ease(Math.min(1, t / 0.3));
    return pose;
  }
  const from = coordinates(state.tiles[cue.from]),
    to = coordinates(state.tiles[cue.to]);
  if (clip.role === 'defender') {
    const impact = cue.ranged ? 0.58 : 0.48,
      hit = clamp((t - impact) / (1 - impact));
    const recoil = Math.sin(hit * Math.PI) * 0.07;
    return {
      ...to,
      angle: angle(to, from),
      x: to.x + Math.sin(angle(from, to)) * recoil,
      z: to.z + Math.cos(angle(from, to)) * recoil,
      scale: cue.defenderAlive ? 1 : 1 - ease(hit),
      lift: cue.defenderAlive ? 0 : -0.12 * hit,
      water: state.tiles[cue.to].terrain === 'ocean',
      visible: cue.visible.at(-1)!,
      progress: t,
    };
  }
  if (cue.ranged) {
    const recoil = Math.sin(clamp((t - 0.12) / 0.34) * Math.PI) * 0.035;
    return {
      ...from,
      x: from.x - Math.sin(angle(from, to)) * recoil,
      z: from.z - Math.cos(angle(from, to)) * recoil,
      angle: angle(from, to),
      scale: 1,
      lift: 0,
      water: state.tiles[cue.from].terrain === 'ocean',
      visible: cue.visible[0],
      progress: t,
    };
  }
  const contact = 1 - 0.32 / (cue.path.length - 1),
    hit = clamp((t - 0.48) / 0.52);
  const progress =
    t < 0.48
      ? ease(t / 0.48) * contact
      : cue.attackerAlive
        ? contact + (cue.finalTile === cue.to ? 1 - contact : -contact) * ease(hit)
        : contact;
  const pose = pathPose(state, cue.path, cue.visible, progress);
  pose.angle = angle(from, to);
  pose.progress = t;
  if (!cue.attackerAlive) {
    pose.scale = 1 - ease(hit);
    pose.lift = -0.12 * hit;
  }
  return pose;
}

/** A bounded visual timeline. Rules and saves have already resolved before cues enter it. */
export class Choreography {
  clips = new Map<number, MotionClip[]>();
  actors = new Map<number, UnitAppearance>();
  battles: BattleScene[] = [];
  facings = new Map<number, number>();
  revision = 0;
  get active() {
    return this.clips.size > 0 || this.battles.length > 0;
  }
  clear(forgetFacing = true) {
    this.clips.clear();
    this.actors.clear();
    this.battles = [];
    if (forgetFacing) this.facings.clear();
    this.revision++;
  }
  enqueue(cues: PresentationCue[], now: number) {
    const end = (id: number | undefined) =>
      id === undefined
        ? now
        : Math.max(now, ...(this.clips.get(id) ?? []).map((c) => c.start + c.duration));
    const add = (unit: UnitAppearance, clip: MotionClip) => {
      this.actors.set(unit.id, unit);
      const list = this.clips.get(unit.id) ?? [];
      list.push(clip);
      this.clips.set(unit.id, list);
    };
    for (const cue of cues) {
      let start =
        cue.type === 'travel'
          ? end(cue.unit.id)
          : Math.max(end(cue.attacker?.id), end(cue.defender?.id));
      // Repeated fast commands never create a long playback queue that blocks a new view.
      if (start - now > 2.5 || this.battles.length > 24 || this.actors.size > 64) {
        this.clear(false);
        start = now;
      }
      if (cue.type === 'travel') {
        const duration = Math.min(1.35, 0.55 + 0.28 * (cue.path.length - 2));
        add(cue.unit, { cue, start, duration, role: 'travel' });
      } else {
        const duration = cue.ranged ? 1.15 : Math.min(1.75, 1.15 + 0.2 * (cue.path.length - 2));
        if (cue.attacker) add(cue.attacker, { cue, start, duration, role: 'attacker' });
        if (cue.defender) add(cue.defender, { cue, start, duration, role: 'defender' });
        this.battles.push({ cue, start, duration });
      }
    }
    this.revision++;
  }
  finish(state: GameState, now: number) {
    if (!this.active) return false;
    const clips = [...this.clips.values()].flat();
    const end = Math.max(
      ...clips.map((c) => c.start + c.duration),
      ...this.battles.map((b) => b.start + b.duration),
    );
    if (now < end) return false;
    for (const [id, list] of this.clips)
      this.facings.set(id, clipPose(state, list.at(-1)!, now).angle);
    this.clear(false);
    return true;
  }
  units(state: GameState) {
    const units = new Map<number, UnitAppearance>();
    for (const [id, unit] of this.actors) units.set(id, unit);
    for (const unit of state.units)
      if (unit.commanderId === undefined && state.tiles[unit.tile].revealed)
        units.set(unit.id, appearance(unit));
    return [...units.values()];
  }
  variants(state: GameState, unit: UnitAppearance) {
    const modes = new Set([state.tiles[unit.tile].terrain === 'ocean']);
    for (const clip of this.clips.get(unit.id) ?? [])
      for (const id of clip.cue.path) modes.add(state.tiles[id].terrain === 'ocean');
    return [...modes];
  }
  pose(state: GameState, unit: UnitAppearance, now: number): UnitPose {
    const list = this.clips.get(unit.id);
    if (list?.length) {
      const clip = list.find((c) => now < c.start + c.duration) ?? list.at(-1)!;
      return clipPose(state, clip, now);
    }
    return {
      ...coordinates(state.tiles[unit.tile]),
      angle: this.facings.get(unit.id) ?? (unit.owner === 0 ? Math.PI / 2 : -Math.PI / 2),
      scale: 1,
      lift: 0,
      water: state.tiles[unit.tile].terrain === 'ocean',
      visible: state.tiles[unit.tile].revealed,
      progress: 1,
    };
  }
}
