// Fényjelzők állapota a vonatok helyzetéből. A tényleges H8-biztosítóberendezés adatai nem nyilvánosak: a térköz-logika egyszerűsített (C), a jelzők helye A (OSM).
import type { TrackNetwork } from '../core/track.ts';
import type { TrainPose } from '../core/types.ts';
export interface SignalSpot { ref: string; line: string; s: number; dir: 1 | -1; x: number; y: number; h: number; heading: number; red: boolean }
export type Aspect = 'red' | 'yellow' | 'green';
const BLOCK = 900;
/** Fővágányon, a helyes irányban: vörös, ha vonat van a jelző utáni szakaszon; sárga, ha a következő szakaszon. Más vágányon mindig vörös. */
export function aspectOf(q: SignalSpot, all: SignalSpot[], trains: TrainPose[]): Aspect {
  if ((q.line !== 'out' && q.line !== 'in') || q.dir !== 1) return 'red';
  const next = Math.min(BLOCK, ...all.filter((o) => o.line === q.line && o.dir === 1 && o.s > q.s + 60).map((o) => o.s - q.s)); let a: Aspect = 'green';
  for (const t of trains) { if (t.track !== q.line) continue; const len = t.spec.units * 53.43, front = t.s - q.s, tail = front - len; if (front > 0 && tail < next) return 'red'; if (front > 0 && tail < next + BLOCK) a = 'yellow'; }
  return a;
}
/** a saját vonat előtti első fényjelző */
export function nextSignal(all: SignalSpot[], me: TrainPose, _net: TrackNetwork): { spot: SignalSpot; dist: number } | null { let b: { spot: SignalSpot; dist: number } | null = null; for (const q of all) { if (q.line !== me.track || q.dir !== 1) continue; const d = q.s - me.s; if (d > -2 && (!b || d < b.dist)) b = { spot: q, dist: d }; } return b; }
