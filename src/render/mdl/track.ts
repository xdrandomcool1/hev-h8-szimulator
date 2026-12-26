// A pálya példányosított modelljei. Origó: a vágánytengely a sínkorona szintjén; X jobbra, Y fel, -Z előre.
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshBuilder } from '../../core/mesh.ts';
import { getMaterial } from '../materials.ts';
import { type ModelLod, registerModels } from '../models.ts';

function geo(f: (b: MeshBuilder) => void): BufferGeometry {
  const b = new MeshBuilder(); b.use('default'); f(b); const m = b.build().meshes[0], g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.position, 3)); g.setAttribute('normal', new BufferAttribute(m.normal, 3)); g.setAttribute('uv', new BufferAttribute(m.uv, 2)); g.setAttribute('color', new BufferAttribute(m.color!, 3, true)); g.setIndex(new BufferAttribute(m.index, 1)); return g;
}
/** Vasbeton alj (B, Palotakert, Sashalom és Gödöllő végállomás fotói): 2,42 m, a sín alatt vastagabb, középen vékonyabb, íves végű. */
function concrete(b: MeshBuilder, fine: boolean): void {
  // félhossz: [x, tető magassága, félszélesség fent, félszélesség lent]
  const half: [number, number, number, number][] = fine ? [[0.0, -0.212, 0.075, 0.115], [0.42, -0.207, 0.08, 0.12], [0.56, -0.17, 0.095, 0.135], [0.94, -0.17, 0.095, 0.135], [1.1, -0.186, 0.092, 0.135], [1.18, -0.212, 0.08, 0.13], [1.21, -0.26, 0.06, 0.12]] : [[0, -0.21, 0.077, 0.12], [0.5, -0.19, 0.09, 0.13], [1.05, -0.178, 0.093, 0.135], [1.21, -0.26, 0.06, 0.12]];
  const st = [...half.slice(1).map(([x, ...r]): [number, number, number, number] => [-x, ...r]).reverse(), ...half], bot = -0.31;
  for (let i = 0; i + 1 < st.length; i++) {
    const [x0, h0, t0, l0] = st[i], [x1, h1, t1, l1] = st[i + 1]; b.color(1);
    b.quad([x0, h0, t0], [x1, h1, t1], [x1, h1, -t1], [x0, h0, -t0], [x0, 0, x1, 0.2]); b.color(0.8);
    b.quad([x0, bot, l0], [x1, bot, l1], [x1, h1, t1], [x0, h0, t0], [x0, 0.3, x1, 0.45]); b.quad([x1, bot, -l1], [x0, bot, -l0], [x0, h0, -t0], [x1, h1, -t1], [x1, 0.5, x0, 0.65]);
  }
  for (const s of [-1, 1]) { const [, h, t, l] = st[0], x = 1.21; b.color(0.85); if (s > 0) b.quad([x, bot, l], [x, bot, -l], [x, h, -t], [x, h, t]); else b.quad([-x, bot, -l], [-x, bot, l], [-x, h, t], [-x, h, -t]); }
}
function wood(b: MeshBuilder, L: number): void { b.color(1); const w = 0.25, h = 0.15, y = -0.17 - h, z = w / 2, x = L / 2;
  b.quad([-x, y + h, z], [x, y + h, z], [x, y + h, -z], [-x, y + h, -z], [0, 0, L, w]); b.color(0.75); b.quad([-x, y, z], [x, y, z], [x, y + h, z], [-x, y + h, z], [0, 0.3, L, 0.45]); b.quad([x, y, -z], [-x, y, -z], [-x, y + h, -z], [x, y + h, -z], [0, 0.5, L, 0.65]); b.quad([x, y, z], [x, y, -z], [x, y + h, -z], [x, y + h, z], [0, 0.1, 0.05, 0.35]); b.quad([-x, y, -z], [-x, y, z], [-x, y + h, z], [-x, y + h, -z], [0, 0.6, 0.05, 0.85]); }
/** Bordás alátétlemez, szorítólemezek, csavarok („GEO” leerősítés) mindkét sín alatt. */
function fasteners(b: MeshBuilder): void {
  for (const s of [-1, 1]) { const c = s * 0.7525;
    b.hex(0x5a4032).box(c, -0.17, 0, 0.345, 0.018, 0.16, 'b');
    for (const k of [-1, 1]) { b.hex(0x4b382d).box(c + k * 0.082, -0.152, 0, 0.018, 0.03, 0.15, 'b'); b.hex(0x553c2e).box(c + k * 0.07, -0.128, 0, 0.06, 0.014, 0.07, 'b'); b.hex(0x3d3029).cyl([c + k * 0.08, -0.12, 0], [c + k * 0.08, -0.078, 0], 0.017, 0.015, 6); b.hex(0x3d3029).box(c + k * 0.142, -0.152, 0.042, 0.03, 0.022, 0.03, 'b').box(c + k * 0.142, -0.152, -0.042, 0.03, 0.022, 0.03, 'b'); }
  }
}
const one = (to: number, mat: string, f: (b: MeshBuilder) => void): ModelLod => ({ to, parts: [{ geometry: geo(f), material: getMaterial(mat), cast: false }] });
registerModels({
  trk_slc: () => [one(60, 'trk_conc', (b) => concrete(b, true)), one(1e9, 'trk_conc', (b) => concrete(b, false))],
  trk_slw: () => [one(1e9, 'trk_wood', (b) => wood(b, 2.5))],
  /** kitérőalj: 2,5 m-es egység, X irányban nyújtva */
  trk_timber: () => [one(1e9, 'trk_wood', (b) => wood(b, 2.5))],
  trk_fast: () => [one(1e9, 'trk_steel', fasteners)],
});
