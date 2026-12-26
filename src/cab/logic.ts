// Kezelőszervek egérlogikája: kattintás, húzás, rugós visszatérés. three-tól független, a CabView és a teszt használja.
import { CONTROLS, type ControlDef, type ControlId, type Controls } from '../sim/contract.ts';

const DEF = new Map(CONTROLS.map((c) => [c.id, c]));
export const controlDef = (id: ControlId): ControlDef => DEF.get(id)!;
/** Húzás: hány képpont egy állás, és melyik irány növel. */
const DRAG: Partial<Record<ControlId, { px: number; x: number; y: number }>> = {
  knorr: { px: 22, x: 0, y: 1 }, villamosfek: { px: 26, x: 0, y: 1 }, villa: { px: 26, x: 0.4, y: -1 }, menetgomb: { px: 24, x: 0, y: 1 }, rolo: { px: 70, x: 0, y: 1 },
};
export class ControlLogic {
  private acc = new Map<ControlId, number>(); private held = new Set<ControlId>(); private c: Controls;
  constructor(c: Controls) { this.c = c; }
  /** Lenyomás. button: 0 = előre lép (rugósnál lenyomja), 2 = vissza lép. */
  click(id: ControlId, button = 0): void {
    const d = controlDef(id), v = this.c.get(id), n = d.positions.length; this.acc.set(id, 0);
    if (d.spring !== undefined) { this.c.set(id, button === 2 ? d.spring : n - 1); this.held.add(id); return; }
    if (d.kind === 'toggle' || (d.kind === 'rotary' && id !== 'villa')) this.c.set(id, (v + (button === 2 ? n - 1 : 1)) % n); // körbeforgó kapcsoló
    else this.c.set(id, v + (button === 2 ? -1 : 1));
  }
  /** Húzás képpontban (dx jobbra, dy lefelé pozitív). Igazat ad, ha az állás változott. */
  drag(id: ControlId, dx: number, dy: number): boolean {
    const d = controlDef(id); if (d.spring !== undefined) return false;
    const r = DRAG[id] ?? { px: 28, x: 1, y: -1 }; let a = (this.acc.get(id) ?? 0) + dx * r.x + dy * r.y; const p = this.c.get(id);
    while (Math.abs(a) >= r.px) { this.c.step(id, Math.sign(a)); a -= Math.sign(a) * r.px; }
    this.acc.set(id, a); return this.c.get(id) !== p;
  }
  /** Egérgomb felengedése: a rugós kezelők visszaugranak. id nélkül mindet elengedi. */
  release(id?: ControlId): void { for (const h of [...this.held]) if (!id || h === id) { this.c.set(h, controlDef(h).spring!); this.held.delete(h); } this.acc.clear(); }
}
