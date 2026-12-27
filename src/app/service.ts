// Menet értékelése: menetrend, megállási pontosság, utasok, kényelem, korlát. DOM nélkül.
import type { TrackNetwork } from '../core/track.ts';
import type { StationData } from '../core/types.ts';
import { hash, rng } from '../core/rng.ts';
import type { SimEvent, Simulation, StartOptions } from '../sim/contract.ts';

export interface StopLog { station: number; miss: number; delay: number; on: number; off: number; points: number }
/** a mentéshez: minden, ami a menet értékeléséhez kell; origin: az induló megálló (a menetrend innen számol) */
export interface ServiceState { score: number; onboard: number; stops: StopLog[]; overSeconds: number; jerks: number; served: number; emergency: number; t0: number; origin: number }
const quality = (m: number): [number, string] => (m < 2 ? [100, 'Tökéletes megállás'] : m < 5 ? [80, 'Szép megállás'] : m < 12 ? [50, 'Elfogadható megállás'] : [15, 'Pontatlan megállás']);
/** napszaki utasforgalom szorzója */
const demand = (t: number): number => { const h = t / 3600, g = (c: number, w: number) => Math.exp(-(((h - c) / w) ** 2)); return 0.25 + 1.5 * g(7.4, 1.3) + 0.6 * g(12.5, 3.2) + 1.3 * g(16.6, 1.9); };

export class Service {
  score = 0; onboard = 0; stops: StopLog[] = []; overSeconds = 0; jerks = 0; finished = false; private o!: StartOptions; private t0 = 0; private st!: StationData[]; private net!: TrackNetwork; private lastV = 0; private smooth = 0; private jerkCool = 0; private served = 0; private emergency = 0;
  start(o: StartOptions, sim: Simulation, stations: StationData[], net: TrackNetwork): void {
    this.o = o; this.st = stations; this.net = net; this.t0 = sim.time + 25; this.score = 0; this.stops = []; this.overSeconds = this.jerks = this.served = this.emergency = 0; this.finished = false; this.lastV = this.smooth = 0; this.jerkCool = 3;
    this.onboard = Math.round((12 + 40 * rng(hash('utas', o.station, Math.floor(sim.time / 60)))()) * demand(sim.time) * o.units);
  }
  state(): ServiceState { return { score: this.score, onboard: this.onboard, stops: this.stops.map((q) => ({ ...q })), overSeconds: this.overSeconds, jerks: this.jerks, served: this.served, emergency: this.emergency, t0: this.t0, origin: this.o.station }; }
  /** félbehagyott menet folytatása: a start() után hívandó */
  restore(s: ServiceState): void { this.score = s.score; this.onboard = s.onboard; this.stops = s.stops.map((q) => ({ ...q })); this.overSeconds = s.overSeconds; this.jerks = s.jerks; this.served = s.served; this.emergency = s.emergency; this.t0 = s.t0; this.o = { ...this.o, station: s.origin }; }
  /** menetrend szerinti érkezés, a nap kezdetétől s */
  planned(station: number): number { return this.t0 + Math.abs(this.st[station].minutes - this.st[this.o.station].minutes) * 60; }
  /** késés másodpercben a következő megállóig becsülve; + = késés */
  delay(sim: Simulation): number { const n = sim.nextStation, d = Math.max(0, sim.distanceToStop), prev = this.stops.at(-1)?.station ?? this.o.station, s = this.net.path(this.o.dir).data.stops, seg = Math.abs(s[n] - s[prev]) || 1, plan = this.planned(prev) + (this.planned(n) - this.planned(prev)) * Math.min(1, Math.max(0, 1 - d / seg)); return sim.time - plan; }
  /** Visszatérés: rövid üzenet a játékosnak, vagy null. */
  event(e: SimEvent, sim: Simulation): string | null {
    if (e.type === 'emergency') { this.emergency++; this.score -= 30; return null; }
    if (e.type === 'arrive') {
      const s = this.net.path(this.o.dir).data.stops[e.station], miss = Math.abs(s - sim.player.s), [p, text] = quality(miss), delay = sim.time - this.planned(e.station), r = rng(hash('csere', e.station, Math.floor(sim.time / 60))), last = e.station === (this.o.dir === 'out' ? this.st.length - 1 : 0), cap = 420 * this.o.units;
      const off = last ? this.onboard : Math.round(this.onboard * (0.04 + r() * 0.16)), on = last ? 0 : Math.min(cap - this.onboard + off, Math.round((2 + r() * 14) * demand(sim.time) * this.o.units)), time = Math.abs(delay) < 45 ? 50 : Math.abs(delay) < 120 ? 25 : 0, points = p + time + on; this.onboard += on - off; this.served++; this.score += points; this.stops.push({ station: e.station, miss, delay, on, off, points });
      return `${text}: ${miss < 1 ? `${Math.round(miss * 100)} cm` : `${miss.toFixed(1).replace('.', ',')} m`} · ${on} felszálló, ${off} leszálló · +${points} pont`;
    }
    if (e.type === 'finish') this.finished = true; return null;
  }
  tick(sim: Simulation, dt: number): void {
    if (dt <= 0 || this.finished) return; const i = sim.indicators; if (i.speedKmh > i.speedLimitKmh + 3) { this.overSeconds += dt; this.score -= 4 * dt; }
    const a = (sim.player.speed - this.lastV) / dt; this.lastV = sim.player.speed; this.smooth += (a - this.smooth) * Math.min(1, dt * 4); this.jerkCool -= dt; if (Math.abs(this.smooth) > 1.7 && this.jerkCool <= 0) { this.jerks++; this.jerkCool = 6; this.score -= 10; }
  }
  grade(): string { const n = Math.max(1, this.stops.length), m = this.stops.reduce((a, s) => a + s.miss, 0) / n, late = this.stops.reduce((a, s) => a + Math.abs(s.delay), 0) / n, bad = m * 2 + late / 40 + this.overSeconds / 6 + this.jerks * 2 + this.emergency * 4; return bad < 8 ? 'Mestervezető' : bad < 18 ? 'Rutinos vezető' : bad < 35 ? 'Gyakorló vezető' : 'Tanuló vezető'; }
}
