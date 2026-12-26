// Útátjáró: zárás a vonat érkezése előtt, nyitás a szerelvény távozása után.
import type { TrackNetwork } from '../core/track.ts';
import type { CrossingData, TrainPose } from '../core/types.ts';
import { consistMass } from './physics.ts';

export interface CrossingRuntime {
  node: number;
  sOut: number;
  sIn: number;
  barrier: number;
  warning: boolean;
}

const WARN_S = 28;
const CLOSE_S = 18;
const CLEAR_M = 12;

export function buildCrossings(net: TrackNetwork): CrossingRuntime[] {
  return net.crossings.map((c: CrossingData) => ({
    node: c.node,
    sOut: c.km,
    sIn: net.fromKm('in', c.km),
    barrier: 0,
    warning: false,
  }));
}

function occupy(pose: TrainPose, sCross: number): { approaching: boolean; covering: boolean; dist: number; tta: number } {
  const len = consistMass(pose.spec.units).length;
  const front = pose.s;
  const rear = pose.s - pose.dir * len;
  const lo = Math.min(front, rear) - 2, hi = Math.max(front, rear) + 2;
  const covering = sCross >= lo && sCross <= hi;
  const dist = (sCross - front) * pose.dir;
  const approaching = dist > 0 && dist < 900;
  const v = Math.max(pose.speed, 4);
  return { approaching, covering, dist, tta: approaching ? dist / v : 1e9 };
}

export function stepCrossings(list: CrossingRuntime[], trains: TrainPose[], dt: number): void {
  for (const x of list) {
    let warn = false, needClose = false, held = false;
    for (const tr of trains) {
      const sCross = tr.track === 'out' ? x.sOut : x.sIn;
      const o = occupy(tr, sCross);
      if (o.covering) { held = true; warn = true; needClose = true; }
      else if (o.approaching && o.tta < WARN_S) warn = true;
      if (o.approaching && (o.tta < CLOSE_S || o.dist < 220)) needClose = true;
      // távozás után: a hátulja CLEAR_M-rel túlment
      if (!o.covering && o.dist < 0 && o.dist > -(consistMass(tr.spec.units).length + CLEAR_M + 8) && Math.abs(o.dist) < consistMass(tr.spec.units).length + 40) {
        held = true; warn = true; needClose = true;
      }
    }
    x.warning = warn || needClose || held;
    const target = needClose || held ? 1 : 0;
    const rate = target > x.barrier ? 0.18 : 0.14;
    if (x.barrier < target) x.barrier = Math.min(1, x.barrier + rate * dt * 5);
    else x.barrier = Math.max(0, x.barrier - rate * dt * 5);
    if (!needClose && !held && x.barrier < 0.02) { x.barrier = 0; if (!warn) x.warning = false; }
  }
}

export function crossingState(list: CrossingRuntime[], node: number): { barrier: number; warning: boolean } {
  const x = list.find((c) => c.node === node);
  return x ? { barrier: x.barrier, warning: x.warning } : { barrier: 0, warning: false };
}
