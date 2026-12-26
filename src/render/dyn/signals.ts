// Élő fények a fényjelzőkön: lencse és fényudvar, éjjel-nappal látható. Állapot: sim/signals.ts.
import { AdditiveBlending, CircleGeometry, Color, Group, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { headingToRotY } from '../../core/coords.ts';
import { type Aspect, aspectOf, type SignalSpot } from '../../sim/signals.ts';
import { type DynamicDef, type DynWorld, registerDynamics } from '../dynamic.ts';

export const signalSpots: SignalSpot[] = [];
const COL: Record<Aspect, number> = { green: 0x35ff86, red: 0xff2a18, yellow: 0xffb020 }, Y: Record<Aspect, number> = { green: 3.86, red: 3.55, yellow: 3.24 };
let lens: CircleGeometry | undefined, halo: CircleGeometry | undefined;
const mat = new Map<Aspect, [MeshBasicMaterial, MeshBasicMaterial]>();
const mats = (a: Aspect): [MeshBasicMaterial, MeshBasicMaterial] => { let m = mat.get(a); if (!m) mat.set(a, (m = [new MeshBasicMaterial({ color: new Color(COL[a]).multiplyScalar(2.2), fog: false }), new MeshBasicMaterial({ color: COL[a], transparent: true, opacity: 0.2, blending: AdditiveBlending, depthWrite: false, fog: false })])); return m; };
void (typeof document === 'undefined' ? Promise.resolve() : fetch(new URL('data/signals.json', document.baseURI)).then((r) => r.json()).then((l: SignalSpot[]) => { signalSpots.push(...l); }).catch((e) => console.error('jelzők:', e)));

/** A jelzők a betöltés után, egyetlen kezelő elemből jönnek létre. */
registerDynamics((_w: DynWorld): DynamicDef[] => [{
  id: 'fenyjelzok', x: 0, y: 0, h: 0, radius: 1e9,
  build: () => { const g = new Group(); g.userData = { t: 0, items: [] as { o: Group; q: SignalSpot; a: Aspect | null }[] }; return g; },
  update: (o: Object3D, { sim, time }) => {
    const r = o.parent!, ox = -r.position.x, oh = -r.position.y, oz = -r.position.z, U = o.userData as { t: number; items: { o: Group; q: SignalSpot; a: Aspect | null }[] }; o.position.set(ox, oh, oz);
    if (!U.items.length && signalSpots.length) { lens ??= new CircleGeometry(0.1, 16); halo ??= new CircleGeometry(0.34, 20); for (const q of signalSpots) { const g = new Group(), a = new Mesh(lens, mats('red')[0]), h = new Mesh(halo, mats('red')[1]); a.position.z = 0.1; h.position.z = 0.14; g.rotation.y = headingToRotY(q.heading); g.add(a, h); o.add(g); U.items.push({ o: g, q, a: null }); } }
    const due = time - U.t > 0.4 || time < U.t; if (due) U.t = time; const trains = due ? [sim.player, ...sim.traffic] : [];
    for (const i of U.items) { const y = i.a ? Y[i.a] : 3.55; i.o.position.set(i.q.x - ox, i.q.h + y - oh, -i.q.y - oz); if (!due) continue; const a = aspectOf(i.q, signalSpots, trains); if (a !== i.a) { i.a = a; (i.o.children[0] as Mesh).material = mats(a)[0]; (i.o.children[1] as Mesh).material = mats(a)[1]; } }
  },
}]);
