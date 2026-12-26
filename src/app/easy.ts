// Egyszerű vezetés: egyetlen gáz/fék kar és egy ajtógomb. A valódi kezelőszerveket (villa, menetgomb, Knorr…) állítja, a fizika ugyanaz.
import type { TrackNetwork } from '../core/track.ts';
import type { StationData, TrackId } from '../core/types.ts';
import { clamp } from '../core/coords.ts';
import type { ControlId, Simulation } from '../sim/contract.ts';
import { lookLimit } from '../sim/autopilot.ts';
import { nearStop, platformSide } from '../sim/doors.ts';

export const HANDLE_MIN = -4, HANDLE_MAX = 3;
export const HANDLE_NAMES: Record<number, string> = { 3: 'Teljes gáz', 2: 'Közepes gáz', 1: 'Lassú gáz', 0: 'Gurulás', [-1]: 'Gyenge fék', [-2]: 'Közepes fék', [-3]: 'Erős fék', [-4]: 'VÉSZFÉK' };
/** Ezeket a kezelőket az egyszerű mód mozgatja, kézzel ilyenkor nem állíthatók. */
export const EASY_OWNED: ReadonlySet<ControlId> = new Set<ControlId>(['menetgomb', 'villa', 'villamosfek', 'knorr', 'rogzitofek', 'ajto_bal', 'ajto_jobb', 'ajto_zar']);

export interface EasyWorld { net: TrackNetwork; stations: StationData[]; dir: TrackId }

export class EasyDriver {
  /** −4 vészfék … 0 gurulás … +3 teljes gáz */
  handle = 0; doorsWanted = false; reversing = false; private cut = false; private guard = false;
  /** a sebességkorlát miatt épp visszafogja a vonatot */
  get limiting(): boolean { return this.cut || this.guard; }
  reset(sim?: Simulation): void { this.handle = 0; this.reversing = false; this.cut = this.guard = false; this.doorsWanted = !!sim && sim.player.doorL + sim.player.doorR > 0.05; }
  step(d: number): void { this.handle = clamp(this.handle + d, HANDLE_MIN + 1, HANDLE_MAX); if (this.handle > 0) this.doorsWanted = false; }
  /** Az ajtógomb. Visszatérés: hibaüzenet, vagy null. */
  toggleDoors(sim: Simulation, w: EasyWorld): string | null {
    if (this.doorsWanted) { this.doorsWanted = false; return null; }
    if (sim.indicators.speedKmh > 1) return 'Az ajtó csak álló vonaton nyitható.';
    if (doorStation(sim, w) < 0) return 'Itt nincs peron, az ajtó zárva marad.';
    this.handle = Math.min(this.handle, 0); this.doorsWanted = true; return null;
  }
  /** Képkockánként, a szimuláció lépése előtt. */
  drive(sim: Simulation, w: EasyWorld): void {
    const c = sim.controls, i = sim.indicators, v = i.speedKmh, set = (id: ControlId, n: number) => c.set(id, n), shut = i.lamps.ajto_zarva;
    set('rogzitofek', 0); set('aramszedo', 1); set('foaramkor', 1); if (c.get('kompresszor') === 0) set('kompresszor', 1);
    // ajtók
    const st = doorStation(sim, w), side = st >= 0 ? platformSide(w.stations[st], w.dir) : null, open = this.doorsWanted && v < 1 && side !== null;
    set('ajto_bal', open && side === 'left' ? 1 : 0); set('ajto_jobb', open && side === 'right' ? 1 : 0); set('ajto_zar', !this.doorsWanted && !shut ? 1 : 0);
    if (this.doorsWanted && side === null) this.doorsWanted = false;
    if (this.handle <= HANDLE_MIN) { set('menetgomb', 0); set('villa', 3); set('villamosfek', 0); set('knorr', 12); if (v < 0.2) this.handle = 0; return; }
    if (this.reversing) {
      if (!shut) this.reversing = false;
      else { const go = v < 6; set('villamosfek', 0); set('villa', go ? 1 : 3); set('menetgomb', go ? 1 : 0); set('knorr', go || v < 8 ? 1 : 5); return; }
    }
    if (this.handle > 0 && shut) {
      // a korlátot a kar nem lépi túl: a közelgő lassabb szakaszra is időben visszavesz
      const cap = lookLimit(w.net.path(w.dir), sim.player.s) + 1; this.cut = v > cap - (this.cut ? 3 : 0); this.guard = v > cap + (this.guard ? 0.3 : 2);
      set('villamosfek', this.guard ? (v > cap + 4 ? 3 : 2) : 0); set('knorr', 1); set('villa', this.cut ? 3 : 5 + this.handle); set('menetgomb', this.cut ? 0 : 2); return;
    }
    this.cut = false; this.guard = false; set('menetgomb', 0); set('villa', 3);
    const L = -Math.min(0, this.handle);
    if (v < 0.4) { set('villamosfek', 0); set('knorr', 8); return; } // álló vonat: magától befékezve marad
    if (L === 0) { const ex = v - lookLimit(w.net.path(w.dir), sim.player.s); this.guard = ex > (this.guard ? 0.6 : 1.8); set('villamosfek', this.guard ? (ex > 5 ? 3 : 2) : 0); set('knorr', 1); return; }
    const slow = v < 9, ex = v - lookLimit(w.net.path(w.dir), sim.player.s), help = ex > 3.6 ? 2 : ex > 1.2 ? 1 : 0; this.guard = !!help && L < 3; set('villamosfek', slow ? 0 : Math.min(4, L + 1 + help)); set('knorr', slow ? 3 + L * 2 : 1);
  }
}

/** A megálló, amelynél az ajtó nyitható, vagy −1. */
export function doorStation(sim: Simulation, w: EasyWorld): number { const stops = w.net.path(w.dir).data.stops; return stops.findIndex((s) => nearStop(sim.player.s, s)); }
