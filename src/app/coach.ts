// Vezetési tanácsadó: a vonat állapotából megmondja, mi a következő teendő. DOM nélkül, így teszt is követheti.
import type { Simulation } from '../sim/contract.ts';
import { lookLimit } from '../sim/autopilot.ts';
import { platformSide } from '../sim/doors.ts';
import { doorStation, type EasyDriver, type EasyWorld } from './easy.ts';

export type AdviceKind = 'go' | 'hold' | 'brake' | 'doors' | 'wait' | 'done';
export interface Step { text: string; key?: string; done: boolean }
export interface Advice { kind: AdviceKind; title: string; detail: string; /** a most megnyomandó gomb */ key?: string; /** az egyszerű kar ajánlott állása */ handle: number; doors?: 'open' | 'close'; reverse?: boolean; steps?: Step[]; /** féktávolságon belüli arány 0..1 (a sávhoz) */ urge: number }

const DWELL = 12;
/** Állomási tartózkodás követése: mióta van nyitva az ajtó. */
export class Coach {
  /** a legutóbb kért fékfokozat: csak érezhető változásra vált, hogy a tanács ne ugráljon */
  private lvl = 0; private openFor = 0; private departed = false; private finished = false;
  reset(): void { this.lvl = 0; this.openFor = 0; this.departed = false; this.finished = false; }
  finish(): void { this.finished = true; }
  /** hátralévő utascsere, s */
  get dwellLeft(): number { return Math.max(0, DWELL - this.openFor); }
  advise(sim: Simulation, w: EasyWorld, easy: EasyDriver | null, dt: number): Advice {
    const i = sim.indicators, c = sim.controls, v = i.speedKmh, d = sim.distanceToStop, open = i.lamps.ajto_nyitva_bal || i.lamps.ajto_nyitva_jobb, here = doorStation(sim, w), st = w.stations[sim.nextStation], E = !!easy;
    this.openFor = Math.max(sim.player.doorL, sim.player.doorR) > 0.9 ? this.openFor + dt : open ? this.openFor : 0; if (v > 8) this.departed = true;
    const sideOf = (k: number) => platformSide(w.stations[k], w.dir), sideName = (k: number) => (sideOf(k) === 'left' ? 'bal' : 'jobb');
    if (this.finished) return { kind: 'done', title: 'Végállomás', detail: 'Megérkeztél. Az Esc megnyitja a menüt, ott új menetet indíthatsz.', key: 'Esc', handle: 0, urge: 0 };
    const target = here === sim.nextStation;
    if (v < 0.6) {
      if (target && !open && Math.abs(d) <= 45) return { kind: 'doors', title: `Nyisd ki az ajtókat (${sideName(here)} oldal)`, detail: `${st.name}: ${Math.abs(d) < 2 ? 'pontos megállás!' : `${Math.abs(d).toFixed(0)} m-re álltál meg a jeltől.`}`, key: E ? 'E' : sideOf(here) === 'left' ? 'J' : 'L', handle: 0, doors: 'open', urge: 0 };
      if (open && this.dwellLeft > 0) return { kind: 'wait', title: 'Utascsere', detail: `Várj még ${Math.ceil(this.dwellLeft)} másodpercet, amíg felszállnak.`, handle: 0, urge: 1 - this.dwellLeft / DWELL };
      if (!open && d < -2) return { kind: 'brake', title: 'Túlfutottál, tolass vissza', detail: `${Math.round(-d)} m-t kell visszamenni.`, key: E ? 'R' : 'A, W', handle: 0, reverse: true, urge: 1 };
      return { kind: 'go', title: this.departed ? 'Indulhatsz tovább' : 'Így indulsz el', detail: `Következő megálló: ${st.name}`, key: E ? 'W' : undefined, handle: 3, doors: open ? 'close' : undefined, urge: 0, steps: E
        ? [{ text: 'Ajtók zárása', key: 'E', done: !open }, { text: 'Gáz: a kar előre', key: 'W', done: easy!.handle > 0 }]
        : [{ text: 'Ajtók zárása', key: 'K', done: i.lamps.ajto_zarva }, { text: 'Rögzítőfék oldása', key: 'P', done: c.get('rogzitofek') === 0 }, { text: 'Légfék oldása „Menet” állásig', key: 'T', done: c.get('knorr') <= 1 && i.brakeCylinder < 0.35 }, { text: 'Villa soros állásba', key: 'D', done: c.get('villa') >= 6 }, { text: 'Menetgomb nyomva tartása', key: 'W', done: c.get('menetgomb') === 2 }] };
    }
    // féktávolság a megállópontig; az utolsó métereken a légfék lassabban épül fel, ezért a cél 1,5 m-rel előbb van
    const left = d - 1.5, ms = v / 3.6, need = left > 0.5 ? (ms * ms) / (2 * left) : 9, near = left < 700, cap = lookLimit(w.net.path(w.dir), sim.player.s) + 1.6, urge = near ? Math.min(1, need / 0.62) : 0, m = `${Math.max(0, Math.round(d))} m a megállóig`;
    if (sim.player.speed < 0) return d > -1 ? { kind: 'brake', title: 'Elég, állj meg', detail: 'Visszaértél a megállóhoz.', key: E ? 'S' : 'G', handle: -2, urge: 1 } : { kind: 'hold', title: 'Tolatás', detail: `Még ${Math.round(-d)} m`, handle: 0, reverse: true, urge: 0.5 };
    { const up = [0.34, 0.62, 0.92], down = [0.24, 0.42, 0.72]; let l = near ? this.lvl : 0; while (l < 3 && need > up[l]) l++; while (l > 0 && need < down[l - 1]) l--; this.lvl = near ? l : 0; }
    if (near && this.lvl === 3) return { kind: 'brake', title: 'Fékezz erősen!', detail: m, key: E ? 'S' : 'F, G', handle: -3, urge };
    if (near && this.lvl === 2) return { kind: 'brake', title: 'Fékezz', detail: `${st.name}: ${m}`, key: E ? 'S' : 'F', handle: -2, urge };
    if (near && this.lvl === 1) return { kind: 'brake', title: 'Finoman fékezz', detail: `${st.name}: ${m}`, key: E ? 'S' : 'F', handle: -1, urge };
    if (v > cap + 2) return { kind: 'brake', title: `Lassíts ${Math.round(cap)} km/h alá`, detail: `Korlát most ${i.speedLimitKmh} km/h, előtted lassabb szakasz jöhet.`, key: E ? 'S' : 'F', handle: v > cap + 6 ? -2 : -1, urge: 0.6 };
    if (near && need > 0.2) return { kind: 'hold', title: 'Vedd el a gázt, gurulj', detail: `Hamarosan fékezni kell. ${m}`, key: E ? 'S' : 'S', handle: 0, urge };
    if (v < cap - 6) return { kind: 'go', title: near && left < 60 ? 'Húzz előre lassan' : 'Gyorsíts', detail: `Korlát ${i.speedLimitKmh} km/h. ${st.name}: ${d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d)} m`}`, key: 'W', handle: near && left < 60 ? 1 : 3, urge };
    return { kind: 'hold', title: 'Tartsd a sebességet', detail: `Korlát ${i.speedLimitKmh} km/h. ${st.name} felé haladsz.`, handle: E ? Math.max(easy!.handle, 0) : 0, urge };
  }
}
