// Utasok a kocsikban: az üléseken és az ajtók terében. Az üléshelyek az utastér modelljéből jönnek (tools/blender/mxa_saloon.py, seats): ülésosztás, válaszfalak, padok.
// Megállóban a leszállók felállnak és az ajtóhoz mennek, a felszállók az ajtótól a helyükre sétálnak. A hely a kocsi saját rendszerében értendő: x jobbra, −Z a kocsi eleje.
import { rng } from '../core/rng.ts';
import { ACT, Body, drive, type Act } from './motion.ts';
import { dress, KINDS, SIZE } from './crowd.ts';

export const FLOOR_Y = 0.825, DOORS_M = [-6.355, -0.105, 6.145], DOORS_P = [-6.2, 0, 6.2];
const PO = 0.93, END = 8.455, BACK = 0.3, SEAT_X = [0.58, 1.0];
export interface Seat { x: number; z: number; /** irány: 0 = +Z felé néz */ yaw: number; sit: boolean }
/** ülő- és állóhelyek egy kocsiban */
export function seats(motor: boolean): Seat[] {
  const D = motor ? DOORS_M : DOORS_P, o: Seat[] = [], bench = (z: number, d: number) => { for (const s of [-1, 1]) for (const x of SEAT_X) o.push({ x: s * x, z: z + d * (0.2 + BACK), yaw: d > 0 ? 0 : Math.PI, sit: true }); };
  for (let i = 0; i < D.length - 1; i++) { const a = D[i] + PO + 0.016, b = D[i + 1] - PO - 0.016, st = (b - a) / 3; bench(a, 1); bench(b, -1); for (const k of [1, 2]) { bench(a + k * st, 1); bench(a + k * st, -1); } }
  bench(D[2] + PO + 0.016, 1); if (!motor) bench(D[0] - PO - 0.016, -1);
  for (const [z, d] of motor ? [[END, -1]] : [[END, -1], [-END, 1]]) for (const x of [-0.98, -0.49, 0, 0.49, 0.98]) o.push({ x, z: z + d * (0.2 + BACK), yaw: d > 0 ? 0 : Math.PI, sit: true });
  for (const d of D) for (const s of [-1, 1]) for (const q of [-1, 1]) o.push({ x: s * 0.62, z: d + q * 0.4, yaw: (s * Math.PI) / 2 + q * 0.6, sit: false }); // az ajtók terében, a függő kapaszkodókeret alatt
  return o;
}
export type RiderPhase = 'off' | 'in' | 'stay' | 'out';
export interface Rider { car: number; seat: Seat; phase: RiderPhase; x: number; z: number; yaw: number; down: number; kind: number; look: number[]; body: Body; hobby: Act; path: [number, number][]; speed: number; seed: number; door: number; side: number; wait: number }
const turnTo = (a: number, b: number): number => { const d = b - a; return Math.atan2(Math.sin(d), Math.cos(d)); };

export class Riders {
  readonly list: Rider[] = []; private r = rng(4711); private d = drive(); private wasOpen = false;
  /** cars: kocsik száma (3 vagy 6); fill: foglaltság 0..1 */
  constructor(cars: number, fill: number, seed = 1) {
    const r = rng(seed * 977 + 13);
    for (let c = 0; c < cars; c++) for (const seat of seats(c % 3 !== 1)) { const kind = Math.floor(r() * KINDS), on = r() < (seat.sit ? fill : fill * 0.7 - 0.12); this.list.push({ car: c, seat, phase: on ? 'stay' : 'off', x: seat.x, z: seat.z, yaw: seat.yaw, down: seat.sit ? 1 : 0, kind, look: dress(r, kind), body: new Body(c * 97 + this.list.length + seed * 31), hobby: this.pick(seat, r), path: [], speed: 0, seed: r(), door: 1, side: 1, wait: 0 }); }
  }
  private pick(s: Seat, r: () => number): Act { const k = r(); return s.sit ? (k < 0.3 ? ACT.read : k < 0.38 ? ACT.phone : k < 0.44 ? ACT.doze : ACT.auto) : k < 0.6 ? (s.x < 0 ? ACT.holdL : ACT.holdR) : k < 0.8 ? ACT.phone : ACT.auto; }
  private doors(car: number): number[] { return car % 3 === 1 ? DOORS_P : DOORS_M; }
  private nearDoor(car: number, z: number): number { const D = this.doors(car); let b = 0; D.forEach((d, i) => { if (Math.abs(d - z) < Math.abs(D[b] - z)) b = i; }); return b; }
  /** felszálló: a kocsi ajtajánál lép be; igaz, ha jutott neki hely */
  enter(car: number, door: number, side: number, kind: number, look: number[]): boolean {
    let best: Rider | null = null, m = 1e9; const dz = this.doors(car)[door]; for (const q of this.list) { if (q.phase !== 'off' || q.car !== car) continue; const c = Math.abs(q.seat.z - dz) + (q.seat.sit ? 0 : 2.5) + this.r() * 2; if (c < m) { m = c; best = q; } } if (!best) return false;
    const q = best; q.phase = 'in'; q.kind = kind; q.look = look; q.x = side * 1.15; q.z = dz; q.yaw = -(side * Math.PI) / 2; q.down = 0; q.hobby = this.pick(q.seat, this.r); q.body.snap(); q.path = q.seat.sit ? [[0, dz], [0, q.seat.z], [q.seat.x, q.seat.z]] : [[q.seat.x * 0.5, dz], [q.seat.x, q.seat.z]]; return true;
  }
  /** open: nyitott ajtós oldal a kocsi saját rendszerében (0: zárva); left: mit tegyünk a leszállóval az ajtónál */
  step(dt: number, open: (car: number) => number, left: (q: Rider) => void): void {
    const any = open(0) !== 0; if (any && !this.wasOpen) for (const q of this.list) if (q.phase === 'stay' && this.r() < 0.13) { q.phase = 'out'; q.door = this.nearDoor(q.car, q.z); q.side = open(q.car); q.wait = this.r() * 4; const dz = this.doors(q.car)[q.door]; q.path = q.seat.sit ? [[0, q.z], [0, dz], [q.side * 1.2, dz]] : [[q.side * 1.2, dz]]; }
    this.wasOpen = any;
    for (const q of this.list) {
      if (q.phase === 'off') continue; q.speed = 0; let turn = 0; const face = (a: number, k: number) => { const e = turnTo(q.yaw, a), s = Math.sign(e) * Math.min(Math.abs(e), k * dt); q.yaw += s; turn = dt > 0 ? s / dt : 0; return Math.abs(e - s) < 0.25; };
      if (q.phase === 'stay') { face(q.seat.yaw, 3); if (q.seat.sit) q.down = Math.min(1, q.down + dt * 0.95); }
      else if (q.phase === 'out' && (q.wait > 0 || q.down > 0)) { if ((q.wait -= dt) <= 0) q.down = Math.max(0, q.down - dt * 1.15); }
      else if (q.path.length) {
        const [tx, tz] = q.path[0], dx = tx - q.x, dz = tz - q.z, L = Math.hypot(dx, dz); if (L < 0.04) { q.path.shift(); if (!q.path.length) { if (q.phase === 'out') { q.phase = 'off'; left(q); q.x = q.seat.x; q.z = q.seat.z; continue; } q.phase = 'stay'; } }
        else if (q.phase === 'out' && q.path.length === 1 && open(q.car) !== q.side) face(Math.atan2(dx, dz), 4); // becsukódott az ajtó: megvárja a következőt
        else if (face(Math.atan2(dx, dz), 5)) { const v = Math.min(L, 0.95 * dt); q.x += (dx / L) * v; q.z += (dz / L) * v; q.speed = 0.95; }
      }
      const D = this.d, s = SIZE[q.kind]; D.speed = q.speed / s; D.turn = turn; D.act = q.phase === 'stay' && (q.down > 0.6 || !q.seat.sit) ? q.hobby : ACT.auto; D.sit = q.down; D.back = q.seat.sit ? BACK / s : 0; D.look = NaN; D.bag = (q.look[6] & 4) !== 0; D.pack = (q.look[6] & 1) !== 0; q.body.step(D, dt);
    }
  }
}
