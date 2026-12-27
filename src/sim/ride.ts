// A kocsiszekrények mozgása a rugózáson: tömeg–rugó–csillapító rendszer kocsinként, a saját metrós játék (jatek/src/sim/ride.ts) modelljéből továbbvive.
// Gerjesztés: gyorsulás és fékezés, ív (a túlemeléssel csökkentve), pályaegyenetlenség a két forgóváz alatt, sínillesztések és kitérők tengelyenként.
// A vonat haladására nem hat vissza. Erősség: C (fülkevideók és szokásos lengésszámok alapján); three nélkül, Node-ban is fut.
import type { TrackNetwork, TrackPath } from '../core/track.ts';
import type { TrackId } from '../core/types.ts';

/** sínillesztések távolsága, m; ugyanitt kopog a hang is (app/sound.ts) */
export const JOINT = 25;
/** az M/P kocsi méretei: kocsihossz, forgócsaptáv fele, forgóváz-tengelytáv fele */
const CAR = 17.81, PIVOT = 4.9, AXLE = 1;
/** a tengelyek távolsága a kocsi elejétől, m */
export const AXLES = [CAR / 2 - PIVOT - AXLE, CAR / 2 - PIVOT + AXLE, CAR / 2 + PIVOT - AXLE, CAR / 2 + PIVOT + AXLE];
export interface Mode { x: number; v: number }
const mode = (): Mode => ({ x: 0, v: 0 });
const spring = (m: Mode, force: number, w: number, z: number, dt: number): void => { m.v += (force - w * w * m.x - 2 * z * w * m.v) * dt; m.x += m.v * dt; };
/** Sima, ismételhető pályahiba a hely szerint: különböző hullámhosszú szinuszok összege. */
const rough = (s: number, seed: number): number => 0.55 * Math.sin(s * 0.51 + seed) + 0.32 * Math.sin(s * 0.93 + seed * 2.3) + 0.22 * Math.sin(s * 1.71 + seed * 4.1) + 0.12 * Math.sin(s * 3.3 + seed * 7.7);
/** átlépett-e a tengely egy illesztést s0 és s1 között */
export const overJoint = (s0: number, s1: number): boolean => Math.floor(s0 / JOINT) !== Math.floor(s1 / JOINT);

/** Egy kocsi. Előjelek a haladó s irányába nézve: pitch + = orr le, roll + = jobb oldal le, side + = jobbra, heave + = fel (rad, m). */
export class CarRide {
  readonly pitch = mode(); readonly roll = mode(); readonly heave = mode(); readonly side = mode(); private last = NaN;
  reset(): void { for (const m of [this.pitch, this.roll, this.heave, this.side]) m.x = m.v = 0; this.last = NaN; }
  /** c: a kocsi közepe a vágányon; v: sebesség nagysága; a: gyorsulás +s irányban; lat: kiegyenlítetlen oldalgyorsulás jobbra; kicks: kitérők helye */
  step(dt: number, c: number, v: number, a: number, lat: number, kicks: readonly number[] = []): void {
    const jump = Number.isNaN(this.last) || Math.abs(c - this.last) > 6, k = Math.min(1, v / 16.5), h = Math.min(dt, 0.05), n = Math.max(1, Math.ceil(h / 0.008)), d = h / n;
    if (!jump && v > 0.8) for (const [o, front] of [[PIVOT + AXLE, 1], [PIVOT - AXLE, 1], [-PIVOT + AXLE, -1], [-PIVOT - AXLE, -1]] as const) {
      const p = this.last + o, q = c + o, lo = Math.min(p, q), hi = Math.max(p, q); let f = 0; if (overJoint(p, q)) f = 1; for (const s of kicks) if (s > lo && s <= hi) f += 1.7; if (!f) continue;
      const sg = Math.sin(Math.floor(q / JOINT) * 12.9898) > 0 ? 1 : -1; this.heave.v -= f * (0.007 + 0.017 * k); this.pitch.v += f * front * (0.0012 + 0.0032 * k); this.roll.v += f * sg * 0.0034 * k; if (f > 1.5) this.side.v += sg * 0.03 * k;
    }
    this.last = c; const F = c + PIVOT, R = c - PIVOT, up = (rough(F, 9) + rough(R, 9)) / 2, nod = rough(R, 9) - rough(F, 9), tw = (rough(F * 0.7, 5) + rough(R * 0.7, 5)) / 2, al = (rough(F * 0.8, 13) + rough(R * 0.8, 13)) / 2;
    for (let i = 0; i < n; i++) {
      spring(this.pitch, -a * 0.36 + nod * 0.11 * k, 7.0, 0.28, d); spring(this.roll, lat * 0.42 + tw * 0.30 * k, 5.2, 0.24, d);
      spring(this.heave, up * 1.0 * k, 8.6, 0.22, d); spring(this.side, lat * 0.6 + al * 0.72 * k, 5.8, 0.28, d);
    }
  }
}
/** Egy szerelvény összes kocsija, és a vezető feje az első kocsiban. */
export class TrainRide {
  readonly cars: CarRide[]; /** a fej előre (+) és jobbra (+) mozgása a kocsihoz képest, m */ readonly head = mode(); readonly nod = mode(); private v = NaN; private a = 0; private path: TrackPath; private kicks: number[];
  constructor(net: Pick<TrackNetwork, 'path' | 'turnouts'>, track: TrackId, cars: number) {
    this.path = net.path(track); this.cars = Array.from({ length: cars }, () => new CarRide()); this.kicks = (net.turnouts ?? []).filter((t) => t.parent === track).map((t) => t.s);
  }
  reset(): void { for (const c of this.cars) c.reset(); this.head.x = this.head.v = this.nod.x = this.nod.v = 0; this.v = NaN; this.a = 0; }
  /** kiegyenlítetlen oldalgyorsulás jobbra (m/s²): az ív kifelé tol, a túlemelés visszahúz */
  private lateral(s: number, v: number): number { const p = this.path.at(s); return v * v * this.path.curvature(s) - (9.81 * p.cant) / 1.505; }
  /** s: a vonat eleje; dir: menetirány a vágányon; speed: sebesség a menetirányban (tolatásnál negatív) */
  step(dt: number, s: number, dir: 1 | -1, speed: number): void {
    if (dt <= 0) return; const v = Math.abs(speed), raw = Number.isNaN(this.v) ? 0 : Math.max(-3, Math.min(3, ((speed - this.v) / dt) * dir)); this.v = speed; this.a += (raw - this.a) * Math.min(1, dt * 9);
    this.cars.forEach((q, i) => { const c = s - dir * (i + 0.5) * CAR; q.step(dt, c, v, this.a, this.lateral(c, v), this.kicks); });
    const lat = this.lateral(s, v), h = Math.min(dt, 0.05), n = Math.max(1, Math.ceil(h / 0.008)); for (let i = 0; i < n; i++) { spring(this.head, -this.a * dir * 1.3, 6.5, 0.62, h / n); spring(this.nod, lat * dir * 0.9, 6.0, 0.6, h / n); }
  }
}
