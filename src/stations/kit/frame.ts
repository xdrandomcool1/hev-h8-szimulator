// Pályakeret és elhelyezés a megálló-kithez.
import { Matrix4 } from 'three';
import type { TrackPath } from '../../core/track.ts';
import type { StationInput } from '../types.ts';
import { PLATFORM_H } from './dims.ts';

export interface KitPlace {
  /** alap: a kifelé vágány */
  path?: TrackPath;
  /** ívhossz a választott vágányon */
  s: number;
  /** oldaltávolság, + = menetirány szerint jobbra */
  lateral: number;
  /** magasság a sínkorona felett; alap: PLATFORM_H (peron teteje) */
  up?: number;
  /** extra forgatás a keret Y tengelye körül (rad) */
  yaw?: number;
}

export function kitPath(i: StationInput, path?: TrackPath): TrackPath { return path ?? i.world.track.out; }

/** Pályakeret a darab origójához: X jobbra, Y fel, −Z előre. */
export function kitFrame(i: StationInput, p: KitPlace): Matrix4 {
  const path = kitPath(i, p.path), up = p.up ?? PLATFORM_H;
  const m = path.frame(p.s, p.lateral, up, i.chunk.ox, i.chunk.oy, i.chunk.oh);
  if (p.yaw) m.multiply(new Matrix4().makeRotationY(p.yaw));
  return m;
}

/** A berendezés −Z tengelye a vágány felé nézzen. */
export function faceTrackYaw(lateral: number): number { return lateral >= 0 ? Math.PI / 2 : -Math.PI / 2; }

export function place(i: StationInput, p: KitPlace, fn: () => void, faceTrack = false): void {
  const yaw = (p.yaw ?? 0) + (faceTrack ? faceTrackYaw(p.lateral) : 0);
  i.b.with(kitFrame(i, { ...p, yaw }), fn);
}
