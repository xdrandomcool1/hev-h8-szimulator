// SZERZŐDÉS a vezetőfülke (cab), a szimuláció (sim), a jármű (vehicle) és a felület (app) között.
// A fülke a kezelőszervek állását írja (Controls.set), a szimuláció olvassa, és az Indicators értékeit írja; a fülke azokat mutatja.
import type { TrackId, TrainPose } from '../core/types.ts';

export type ControlKind = 'lever' | 'toggle' | 'button' | 'rotary' | 'knob';
export interface ControlDef {
  id: ControlId; kind: ControlKind; label: string;
  /** állások sorrendben; a Controls értéke az index */
  positions: string[]; initial: number;
  /** elengedésre visszaugrik ide */
  spring?: number;
}
export type ControlId =
  | 'menetgomb' | 'villa' | 'villamosfek' | 'knorr' | 'rogzitofek'
  | 'kurt' | 'csengo' | 'ajto_bal' | 'ajto_jobb' | 'ajto_zar'
  | 'fenyszoro' | 'zarofeny' | 'utasterfeny' | 'fulkefeny' | 'muszerfeny'
  | 'aramszedo' | 'foaramkor' | 'kompresszor' | 'futes' | 'szellozo' | 'ablaktorlo' | 'homokolo' | 'hangos' | 'eberseg' | 'rolo';

/** A kezelőszervek teljes listája. A fülkemodell csomópontneve: ctl_<id>. */
export const CONTROLS: ControlDef[] = [
  { id: 'menetgomb', kind: 'knob', label: 'Menetgomb', positions: ['Elengedve', 'Középen (tart)', 'Lenyomva (felléptet)'], initial: 0 },
  { id: 'villa', kind: 'rotary', label: 'Villa (menetfokozat-kiválasztó)', positions: ['Hátra soros', 'Hátra tolató', 'Hátra X', '0', 'X', 'Tolató', 'Soros', 'Párhuzamos', 'Sönt'], initial: 3 },
  { id: 'villamosfek', kind: 'lever', label: 'Villamos fékkar', positions: ['0', 'LE', '1', '2', '3', '4'], initial: 0 },
  { id: 'knorr', kind: 'lever', label: 'Knorr D2 fékezőszelep', positions: ['Gyorstöltő', 'Menet', 'Közép', 'Üzemi 1', 'Üzemi 2', 'Üzemi 3', 'Üzemi 4', 'Üzemi 5', 'Üzemi 6', 'Üzemi 7', 'Üzemi 8', 'Üzemi 9', 'Gyorsfék'], initial: 1 },
  { id: 'rogzitofek', kind: 'toggle', label: 'Rögzítőfék', positions: ['Oldva', 'Behúzva'], initial: 1 },
  { id: 'kurt', kind: 'button', label: 'Kürt', positions: ['Ki', 'Be'], initial: 0, spring: 0 },
  { id: 'csengo', kind: 'button', label: 'Indulásjelző', positions: ['Ki', 'Be'], initial: 0, spring: 0 },
  { id: 'ajto_bal', kind: 'button', label: 'Bal ajtók nyitása', positions: ['Ki', 'Be'], initial: 0, spring: 0 },
  { id: 'ajto_jobb', kind: 'button', label: 'Jobb ajtók nyitása', positions: ['Ki', 'Be'], initial: 0, spring: 0 },
  { id: 'ajto_zar', kind: 'button', label: 'Ajtózárás', positions: ['Ki', 'Be'], initial: 0, spring: 0 },
  { id: 'fenyszoro', kind: 'rotary', label: 'Fényszóró', positions: ['Ki', 'Tompított', 'Távolsági'], initial: 1 },
  { id: 'zarofeny', kind: 'toggle', label: 'Zárófény', positions: ['Ki', 'Be'], initial: 1 },
  { id: 'utasterfeny', kind: 'toggle', label: 'Utastér-világítás', positions: ['Ki', 'Be'], initial: 1 },
  { id: 'fulkefeny', kind: 'toggle', label: 'Fülkevilágítás', positions: ['Ki', 'Be'], initial: 0 },
  { id: 'muszerfeny', kind: 'toggle', label: 'Műszervilágítás', positions: ['Ki', 'Be'], initial: 1 },
  { id: 'aramszedo', kind: 'toggle', label: 'Áramszedő', positions: ['Le', 'Fel'], initial: 1 },
  { id: 'foaramkor', kind: 'toggle', label: 'Főáramkör', positions: ['Ki', 'Be'], initial: 1 },
  { id: 'kompresszor', kind: 'rotary', label: 'Légsűrítő', positions: ['0', '1 (automata)', '2 (kézi)'], initial: 1 },
  { id: 'futes', kind: 'rotary', label: 'Fűtés', positions: ['0', '1', '2', '3'], initial: 0 },
  { id: 'szellozo', kind: 'toggle', label: 'Szellőző', positions: ['Ki', 'Be'], initial: 0 },
  { id: 'ablaktorlo', kind: 'rotary', label: 'Ablaktörlő', positions: ['Ki', 'Be'], initial: 0 },
  { id: 'homokolo', kind: 'button', label: 'Homokoló', positions: ['Ki', 'Be'], initial: 0, spring: 0 },
  { id: 'hangos', kind: 'button', label: 'Utastájékoztató', positions: ['Ki', 'Be'], initial: 0, spring: 0 },
  { id: 'eberseg', kind: 'button', label: 'Nyugtázás', positions: ['Ki', 'Be'], initial: 0, spring: 0 },
  { id: 'rolo', kind: 'lever', label: 'Napellenző roló', positions: ['Fel', 'Félig', 'Le'], initial: 1 },
];

export class Controls {
  private v = new Map<ControlId, number>(); private subs = new Set<(id: ControlId, v: number, prev: number) => void>();
  constructor() { for (const c of CONTROLS) this.v.set(c.id, c.initial); }
  get(id: ControlId): number { return this.v.get(id) ?? 0; }
  set(id: ControlId, value: number): void {
    const d = CONTROLS.find((c) => c.id === id)!, n = Math.max(0, Math.min(d.positions.length - 1, Math.round(value))), p = this.get(id);
    if (n === p) return; this.v.set(id, n); for (const f of this.subs) f(id, n, p);
  }
  step(id: ControlId, delta: number): void { this.set(id, this.get(id) + delta); }
  onChange(f: (id: ControlId, v: number, prev: number) => void): () => void { this.subs.add(f); return () => this.subs.delete(f); }
}

/** A fülke műszereinek és visszajelzőinek élő értékei. */
export interface Indicators {
  speedKmh: number; speedLimitKmh: number;
  /** motoráram, A (+ hajtás, − villamos fék), csoportonként */
  motorCurrent: number; brakeCurrent: number; lineVoltage: number;
  /** légnyomások, bar */
  mainReservoir: number; brakePipe: number; brakeCylinder: number;
  /** kontaktorfokozat 0–23 és állapota */
  notch: number; mode: '0' | 'tolató' | 'soros' | 'párhuzamos' | 'sönt' | 'villamosfék';
  odometerM: number; clock: string;
  lamps: Record<LampId, boolean>;
  /** utastájékoztató kijelző */
  display: string; nextStop: string;
}
export type LampId = 'ajto_nyitva_bal' | 'ajto_nyitva_jobb' | 'ajto_zarva' | 'legfek' | 'rogzitofek' | 'villamosfek' | 'tulaaram' | 'nincs_feszultseg' | 'kompresszor' | 'perdules' | 'fordulatszam' | 'fenyszoro';

/** Esemény a hangoknak és a felületnek. */
export type SimEvent = { type: 'contactor'; notch: number } | { type: 'door'; side: 'L' | 'R'; open: boolean } | { type: 'arrive' | 'depart'; station: number } | { type: 'horn' | 'bell'; on: boolean } | { type: 'message'; text: string; level: 'info' | 'warn' | 'error' } | { type: 'emergency' } | { type: 'finish' };

export interface StartOptions { dir: TrackId; station: number; units: 1 | 2; livery: 'dark' | 'turquoise'; /** nap kezdetétől másodperc */ timeOfDay: number; day: 'weekday' | 'saturday' | 'sunday'; auto: boolean; /** nedves sín: kisebb tapadás */ wet?: boolean }

/** A szimuláció, ahogy a többiek látják. Fix lépésközű, three-tól független; Node-ban is fut. */
export interface Simulation {
  readonly controls: Controls; readonly indicators: Indicators;
  /** saját vonat */
  readonly player: TrainPose;
  /** az összes többi látható szerelvény */
  readonly traffic: TrainPose[];
  /** nap kezdetétől másodperc */
  time: number;
  /** a következő megálló indexe, és a megállópontig hátralévő út (m) */
  readonly nextStation: number; readonly distanceToStop: number;
  auto: boolean;
  step(dt: number): void;
  /** a legutóbbi lekérdezés óta keletkezett események */
  drainEvents(): SimEvent[];
  /** útátjáró állapota (OSM-csomópont szerint): 0 = nyitva, 1 = teljesen zárva; fény villog, ha > 0 vagy közeledik */
  crossing(node: number): { barrier: number; warning: boolean };
}
