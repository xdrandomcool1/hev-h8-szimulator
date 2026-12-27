// Mozgó vagy élő világelemek (sorompó, kijelző, óra, jelző) a fő szálon. A terület gazdája a saját fájljából regisztrál.
import type { Group, InstancedMesh, Object3D, Vector3 } from 'three';
import type { TrackNetwork } from '../core/track.ts';
import type { StationData } from '../core/types.ts';
import type { Ground } from '../world/ground.ts';
import type { Simulation } from '../sim/contract.ts';

export interface DynWorld { net: TrackNetwork; stations: StationData[]; ground: Ground; /** a kamera helye, three világkoordináta; a DynamicSet frissíti */ eye?: Vector3 }
export interface DynamicDef {
  id: string; /** világkoordináta; az objektum origója ide kerül */ x: number; y: number; h: number; /** three Y-forgatás */ rotY?: number;
  /** ekkora kameratávolságon belül létezik */ radius: number;
  build(w: DynWorld): Object3D; update?(o: Object3D, c: { dt: number; time: number; sim: Simulation; dist: number }): void; dispose?(o: Object3D): void;
}
/** Példányosított tárgy csak a megadott árnyékfokozatokba kerül (1 közeli … 3 távoli): a többi menetben nulla példánnyal fut, így nem kerül rajzolási hívásba. */
export function shadowIn(q: InstancedMesh, from: number, to: number): void { let n = 0; q.onBeforeShadow = (_r, _o, _c, sc) => { n = q.count; const p = (sc.userData.pass as number | undefined) ?? 1; if (p < from || p > to) q.count = 0; }; q.onAfterShadow = () => { q.count = n; }; }
const sources: ((w: DynWorld) => DynamicDef[])[] = [];
export function registerDynamics(f: (w: DynWorld) => DynamicDef[]): void { sources.push(f); }

export class DynamicSet {
  private defs: DynamicDef[] = []; private live = new Map<string, Object3D>(); private root: Group; private w: DynWorld; private t = 0;
  constructor(root: Group, w: DynWorld) { this.root = root; this.w = w; for (const f of sources) try { this.defs.push(...f(w)); } catch (e) { console.error('dinamikus elemek:', e); } }
  update(eye: Vector3, dt: number, sim: Simulation): void {
    this.t += dt; this.w.eye = eye; let built = 0;
    for (const d of this.defs) {
      const dist = Math.hypot(d.x - eye.x, d.h - eye.y, -d.y - eye.z); let o = this.live.get(d.id);
      if (dist > d.radius * 1.15) { if (o) { o.removeFromParent(); d.dispose?.(o); this.live.delete(d.id); } continue; }
      if (!o) { if (dist > d.radius || built++ > 0) continue; o = d.build(this.w); o.position.set(d.x, d.h, -d.y); o.rotation.y = d.rotY ?? 0; this.root.add(o); this.live.set(d.id, o); }
      d.update?.(o, { dt, time: this.t, sim, dist });
    }
  }
}
