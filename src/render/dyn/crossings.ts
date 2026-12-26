// Működő útátjáró-biztosítás: Andráskereszt, fénysorompó (két felváltva villogó vörös, egy lassan villogó fehér), félsorompó.
// Állapot: sim.crossing(node) → { barrier 0..1, warning }. Egy átjáróhoz vágányonként egy OSM-csomópont tartozik, a legszigorúbb számít.
import { BufferAttribute, BufferGeometry, CircleGeometry, Group, type Material, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { MeshBuilder, type V2 } from '../../core/mesh.ts';
import { headingToRotY } from '../../core/coords.ts';
import type { CrossingData } from '../../core/types.ts';
import { getMaterial } from '../materials.ts';
import { type DynamicDef, type DynWorld, registerDynamics } from '../dynamic.ts';

type Kind = 'barrier' | 'light' | 'cross';
interface Site { nodes: CrossingData[]; kind: Kind }
/** Mit kap az átjáró. A: OSM-címke; ahol nincs, közútnál fénysorompó, földútnál csak Andráskereszt (C). */
export function crossingKind(c: CrossingData): Kind {
  const t = c.tags; if (/half|full|yes/.test(t['crossing:barrier'] ?? '')) return 'barrier'; if (t['crossing:light'] === 'yes') return 'light'; if (t['crossing:light'] === 'no') return 'cross';
  return /primary|secondary|tertiary|residential/.test(t['way:highway'] ?? '') ? 'light' : 'cross';
}
export function crossingSites(all: CrossingData[]): Site[] {
  const g = new Map<string, CrossingData[]>(); for (const c of all) { if (c.kind !== 'road' || c.roadAngle === undefined) continue; const k = `${c.way}|${Math.round(c.km / 40)}`, alt = [...g.entries()].find(([q, l]) => q.startsWith(`${c.way}|`) && Math.abs(l[0].km - c.km) < 25); const l = alt?.[1] ?? g.get(k); if (l) l.push(c); else g.set(k, [c]); }
  const order: Kind[] = ['cross', 'light', 'barrier']; return [...g.values()].map((nodes) => ({ nodes, kind: nodes.map(crossingKind).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0] }));
}

const std = (color: number, emissive = 0, k = 0): Material => new MeshStandardMaterial({ color, roughness: 0.35, emissive, emissiveIntensity: k });
let mats: Record<'redOn' | 'redOff' | 'whiteOn' | 'whiteOff', Material> | undefined; const M = () => (mats ??= { redOn: std(0xff2010, 0xff2a12, 5), redOff: std(0x3a0d0a), whiteOn: std(0xffffff, 0xfff4e0, 4), whiteOff: std(0x55564f) });
const geos = new Map<string, BufferGeometry>();
function geo(key: string, f: (b: MeshBuilder) => void): BufferGeometry { let g = geos.get(key); if (g) return g; const b = new MeshBuilder(); b.use('trk_steel'); f(b); const m = b.build().meshes[0]; g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(m.position, 3)); g.setAttribute('normal', new BufferAttribute(m.normal, 3)); g.setAttribute('uv', new BufferAttribute(m.uv, 2)); g.setAttribute('color', new BufferAttribute(m.color!, 3, true)); g.setIndex(new BufferAttribute(m.index, 1)); geos.set(key, g); return g; }
const WHITE = 0xf2f0ea, RED = 0xc01f1c, BLACK = 0x111314;
/** egy kar: fehér, piros végekkel, a ±45°-os síkban */
function arm(b: MeshBuilder, cx: number, cy: number, ang: number, r0: number, r1: number, z: number): void { const c = Math.cos(ang), s = Math.sin(ang), w = 0.065, strip = (a: number, e: number, col: number, dz: number, ww = w): void => { const P = (r: number, q: number, zz: number): [number, number, number] => [cx + c * r - s * q, cy + s * r + c * q, zz]; b.hex(col).quad(P(a, -ww, z + dz), P(e, -ww, z + dz), P(e, ww, z + dz), P(a, ww, z + dz)); b.hex(0x8b8f90).quad(P(e, -ww, z - 0.012), P(a, -ww, z - 0.012), P(a, ww, z - 0.012), P(e, ww, z - 0.012)); }; strip(r0, r1, RED, 0); strip(r0 < 0 ? r0 + 0.13 : r0, r1 - 0.13, WHITE, 0.004, w * 0.62); }
function post(kind: Kind, multi: boolean): BufferGeometry {
  return geo(`p${kind}${multi}`, (b) => {
    b.hex(kind === 'cross' ? 0x8e9698 : 0xd9dbd8).cyl([0, -1.0, 0], [0, 3.05, 0], 0.045, 0.045, 10); b.hex(0x8d8a82).box(0, -1.0, 0, 0.45, 1.05, 0.45);
    const y = 2.92; arm(b, 0, y, Math.PI / 5, -0.55, 0.55, 0.06); arm(b, 0, y, Math.PI - Math.PI / 5, -0.55, 0.55, 0.075); if (multi) { arm(b, 0, y - 0.27, -Math.PI / 5, 0, 0.55, 0.06); arm(b, 0, y - 0.27, Math.PI + Math.PI / 5, 0, 0.55, 0.06); }
    if (kind === 'cross') return;
    // lámpatábla: fekete, fehér szegéllyel, felül két vörös, alul a fehér
    const ring = (w: number, h: number, c: number): V2[] => [[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]].map(([p, q]): V2 => [p, q + 2.02]); b.hex(WHITE).sweep(ring(0.43, 0.38, 0.12), [[0, 0, 0.07], [0, 0, 0.05]]).hex(BLACK).sweep(ring(0.4, 0.35, 0.11), [[0, 0, 0.08], [0, 0, 0.055]]).box(0, 1.75, -0.08, 0.62, 0.55, 0.13);
    for (const [x, h] of [[-0.2, 2.16], [0.2, 2.16], [0, 1.83]]) b.hex(BLACK).cyl([x, h, 0.08], [x, h, 0.13], 0.125, 0.125, 16, false).sweep([[-0.13, 0], [0.13, 0], [0.13, 0.012], [-0.13, 0.012]], [[x, h + 0.125, 0.24], [x, h + 0.125, 0.08]]);
    if (kind === 'barrier') { b.hex(0xc9ccc8).box(0.0, -0.4, -0.42, 0.42, 1.5, 0.42).hex(0x55595a).cyl([0.24, 0.98, -0.42], [-0.24, 0.98, -0.42], 0.07, 0.07, 12); }
  });
}
const boom = (len: number): BufferGeometry => geo(`b${len.toFixed(1)}`, (b) => { const n = Math.round(len / 0.55); for (let k = 0; k < n; k++) b.hex(k % 2 ? RED : WHITE).box(-0.25 - (len * (k + 0.5)) / n, -0.05, 0, len / n, 0.1, 0.045); b.hex(0x3e4344).box(0.45, -0.13, 0, 0.7, 0.26, 0.14).box(0, -0.06, 0, 0.7, 0.12, 0.07); });
let disc: CircleGeometry | undefined;

registerDynamics((w: DynWorld) => {
  const defs: DynamicDef[] = [];
  for (const { nodes, kind } of crossingSites(w.net.crossings)) {
    // azonos irányba fordított út; az OSM-út iránya adja az egyirányúság értelmét
    const a0 = nodes[0].roadAngle!, dx = Math.cos(a0), dy = Math.sin(a0), wd = Math.max(...nodes.map((c) => c.roadWidth ?? 5)), pos = nodes.map((c) => c.x * dx + c.y * dy), oneway = nodes.some((c) => c.tags['way:oneway'] === 'yes') && !nodes.some((c) => /double/.test(c.tags['crossing:barrier'] ?? ''));
    for (const side of [-1, 1] as const) { // -1: az út eleje felől érkező
      if (oneway && side > 0) continue; const e = nodes[pos.indexOf(side < 0 ? Math.min(...pos) : Math.max(...pos))], tr = w.net.out.project(e.x, e.y, 60), th = tr ? Math.abs(Math.sin(a0 - w.net.out.at(tr.s).heading)) : 1, back = Math.min(11, 3.3 / Math.max(0.3, th)) + (th < 0.95 ? wd * 0.5 * Math.sqrt(1 - th * th) / Math.max(0.3, th) : 0), tx = -side * dx, ty = -side * dy, rx = ty, ry = -tx, off = wd / 2 + 0.75;
      const x = e.x - tx * back + rx * off, y = e.y - ty * back + ry * off, gh = w.ground.heightAt(x, y), len = Math.min(6, oneway ? wd * 0.95 : wd / 2 + 0.55);
      defs.push({
        id: `sorompo${e.node}|${side}`, x, y, h: Math.max(gh, e.h - 0.75), rotY: headingToRotY(Math.atan2(ty, tx)), radius: 420,
        build: () => {
          const g = new Group(), p = new Mesh(post(kind, nodes.length > 1), getMaterial('trk_steel')); p.castShadow = true; g.add(p); const st = g.userData as { arm?: Object3D; red?: Mesh[]; white?: Mesh };
          if (kind !== 'cross') { disc ??= new CircleGeometry(0.115, 18); const L = (px: number, py: number, m: Material) => { const o = new Mesh(disc!, m); o.position.set(px, py, 0.115); g.add(o); return o; }; st.red = [L(-0.2, 2.16, M().redOff), L(0.2, 2.16, M().redOff)]; st.white = L(0, 1.83, M().whiteOff); }
          if (kind === 'barrier') { const a = new Mesh(boom(len), getMaterial('trk_steel')); a.castShadow = true; a.position.set(0, 0.98, -0.72); a.rotation.z = -1.48; g.add(a); st.arm = a; }
          return g;
        },
        update: (o, { time, sim }) => {
          let bar = 0, warn = false; for (const c of nodes) { const s = sim.crossing(c.node); bar = Math.max(bar, s.barrier); warn ||= s.warning; }
          const st = o.userData as { arm?: Object3D; red?: Mesh[]; white?: Mesh }, act = warn || bar > 0.001;
          if (st.arm) st.arm.rotation.z = -1.48 * (1 - bar * bar * (3 - 2 * bar));
          if (st.red) { const ph = Math.floor(time * 2) % 2; st.red.forEach((m, k) => (m.material = act && k === ph ? M().redOn : M().redOff)); st.white!.material = !act && time % 1.5 < 0.75 ? M().whiteOn : M().whiteOff; }
        },
      });
    }
  }
  return defs;
});
