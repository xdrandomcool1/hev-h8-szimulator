// Utcai berendezés példányosítva: lámpa, villanyoszlop, távvezeték-oszlop, személyautó, kisbusz. Az env textúratömböt használja. Gazdája a terep-munkás.
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshBuilder, type V3 } from '../../core/mesh.ts';
import { getMaterial } from '../materials.ts';
import type { ModelLod } from '../models.ts';
import { carGeometry } from './cars.ts';
import '../mat/life.ts';
import { tbox, tcyl, tq } from '../../world/layers/env/tb.ts';

const geo = (f: (b: MeshBuilder) => void): BufferGeometry => { const b = new MeshBuilder(); b.use('env'); f(b); const m = b.build().meshes[0], g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(m.position, 3)); g.setAttribute('normal', new BufferAttribute(m.normal, 3)); g.setAttribute('uv', new BufferAttribute(m.uv, 2)); g.setAttribute('color', new BufferAttribute(m.color!, 3, true)); g.setIndex(new BufferAttribute(m.index, 1)); g.computeBoundingSphere(); return g; };
const part = (f: (b: MeshBuilder) => void, cast = true) => ({ geometry: geo(f), material: getMaterial('env'), cast });
/** karosszéria: oldalprofil (z előre negatív, y) kihúzva a szélességre; az utastér üvege sötét */
function car(van: boolean): (b: MeshBuilder) => void {
  return (b) => {
    const L = van ? 2.6 : 2.1, W = van ? 0.95 : 0.88, B: [number, number][] = van ? [[-L, 0.3], [L, 0.3], [L, 1.05], [-L + 0.75, 1.08], [-L, 0.85]] : [[-L, 0.28], [L, 0.28], [L, 0.88], [-L + 0.95, 0.93], [-L, 0.72]], C: [number, number][] = van ? [[-L + 0.75, 1.08], [L, 1.05], [L - 0.08, 2.0], [-L + 1.5, 2.0]] : [[-L + 0.95, 0.93], [L - 0.12, 0.88], [L - 0.75, 1.44], [-L + 1.75, 1.46]];
    const hull = (P: [number, number][], w0: number, w1: number, side: 'car' | 'glass', top: boolean) => { const n = P.length, yb = Math.min(...P.map((p) => p[1])), yt = Math.max(...P.map((p) => p[1])), w = (y: number) => w0 + ((w1 - w0) * (y - yb)) / (yt - yb), q = (p: [number, number], s: number): V3 => [s * w(p[1]), p[1], p[0]]; for (const s of [-1, 1]) for (let i = 1; i < n - 1; i++) { const a = q(P[0], s), c = q(P[i], s), d = q(P[i + 1], s); if (s < 0) tq(b, side, a, c, d, d); else tq(b, side, a, d, c, c); } for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n], up = top && Math.abs(a[1] - c[1]) < 0.06 && a[1] > yb + 0.2; if (!top && a[1] < yb + 0.1 && c[1] < yb + 0.1) continue; b.color(up || side === 'car' ? 1 : 0.5); tq(b, up ? 'car' : side, q(a, 1), q(c, 1), q(c, -1), q(a, -1)); } b.color(1); };
    hull(B, W, W, 'car', false); b.color(0.4); hull(C, W - 0.04, W - 0.2, 'glass', true); b.color(1);
    for (const z of [-L + 0.8, L - 0.75]) for (const s of [-1, 1]) tcyl(b, 'dark', [s * (W - 0.2), 0.31, z], [s * (W + 0.01), 0.31, z], 0.31, 0.31, 9, true);
    for (const s of [-1, 1]) { tbox(b, 'paint', s * (W - 0.24), 0.62, -L - 0.005, 0.34, 0.13, 0.03); b.color(0.5, 0.02, 0.02); tbox(b, 'car', s * (W - 0.16), 0.66, L + 0.005, 0.22, 0.16, 0.03); b.color(1); }
  };
}
export const propModels: Record<string, () => ModelLod[]> = {
  env_lamp: () => [{ to: 1e9, parts: [part((b) => { b.color(0.62, 0.65, 0.64); tcyl(b, 'metal', [0, -0.2, 0], [0, 9, 0], 0.085, 0.05, 6); tcyl(b, 'metal', [0, 9, 0], [0, 9.35, -1.5], 0.035, 0.03, 4); tbox(b, 'metal', 0, 9.3, -1.75, 0.24, 0.1, 0.62, ''); b.color(1); tbox(b, 'paint', 0, 9.27, -1.75, 0.18, 0.03, 0.42, 't'); })] }],
  env_pole: () => [{ to: 1e9, parts: [part((b) => { b.color(0.85); tcyl(b, 'woodPole', [0, -0.3, 0], [0, 8.6, 0], 0.13, 0.09, 6, true); tbox(b, 'metal', 0, 8.05, 0, 1.3, 0.08, 0.08, ''); for (const x of [-0.5, 0, 0.5]) tcyl(b, 'paint', [x, 8.1, 0], [x, 8.26, 0], 0.035, 0.03, 5, true); })] }],
  env_tower: () => [{ to: 1e9, parts: [part((b) => { b.color(0.55, 0.58, 0.57); const c = (y: number, w: number): V3[] => [[-w, y, -w], [w, y, -w], [w, y, w], [-w, y, w]], Y: [number, number][] = [[-0.3, 2], [7, 1.35], [14, 0.8], [21, 0.55], [30, 0.3]]; for (let i = 0; i < Y.length - 1; i++) { const p = c(...Y[i]), q = c(...Y[i + 1]); for (let k = 0; k < 4; k++) { tcyl(b, 'metal', p[k], q[k], 0.07, 0.06, 3); tcyl(b, 'metal', p[k], q[(k + 1) % 4], 0.035, 0.035, 3); tcyl(b, 'metal', p[(k + 1) % 4], q[k], 0.035, 0.035, 3); } } for (const [y, w] of [[21.5, 4.2], [25.5, 3.2]]) for (const s of [-1, 1]) { tcyl(b, 'metal', [0, y, 0], [s * w, y, 0], 0.07, 0.04, 4); tcyl(b, 'metal', [0, y + 1.3, 0], [s * w, y, 0], 0.04, 0.03, 3); } })] }],
  ...Object.fromEntries((['hatch', 'sedan', 'wagon', 'suv', 'van'] as const).map((k) => [`env_car_${k}`, () => [{ to: 34, parts: [{ geometry: carGeometry(k, 0), material: getMaterial('life_car'), cast: true }] }, { to: 170, parts: [{ geometry: carGeometry(k, 1), material: getMaterial('life_car'), cast: true }] }, { to: 1e9, parts: [part(car(k === 'van'))] }]])),
  // buszmegálló, váró, reklám: méret C (nincs OSM-méret)
  env_bus: () => [{ to: 1e9, parts: [part((b) => { b.color(0.55, 0.57, 0.56); tcyl(b, 'metal', [0, -0.15, 0], [0, 2.55, 0], 0.035, 0.03, 6); b.color(0.12, 0.28, 0.62); tbox(b, 'paint', 0, 2.18, -0.02, 0.42, 0.42, 0.04, ''); b.color(0.92, 0.93, 0.9); tbox(b, 'paint', 0, 2.28, -0.045, 0.28, 0.08, 0.02, ''); b.color(1); })] }],
  env_shelter: () => [{ to: 1e9, parts: [part((b) => {
    b.color(0.42, 0.44, 0.45); for (const x of [-1.85, 1.85]) for (const z of [-0.62, 0.62]) tcyl(b, 'metal', [x, 0, z], [x, 2.38, z], 0.04, 0.035, 5);
    b.color(0.5, 0.52, 0.53); tbox(b, 'metal', 0, 2.38, 0, 4.05, 0.08, 1.55, '');
    b.color(0.28, 0.34, 0.38); tq(b, 'glass', [-1.9, 0.12, 0.64], [1.9, 0.12, 0.64], [1.9, 2.32, 0.64], [-1.9, 2.32, 0.64]); tq(b, 'glass', [-1.88, 0.12, -0.62], [-1.88, 0.12, 0.62], [-1.88, 2.32, 0.62], [-1.88, 2.32, -0.62]); tq(b, 'glass', [1.88, 0.12, 0.62], [1.88, 0.12, -0.62], [1.88, 2.32, -0.62], [1.88, 2.32, 0.62]);
    b.color(0.38, 0.28, 0.18); tbox(b, 'wood', 0, 0.42, 0.28, 1.7, 0.06, 0.38, ''); tbox(b, 'wood', 0, 0.18, 0.28, 1.7, 0.24, 0.08, 't'); b.color(1);
  })] }],
  env_billboard: () => [{ to: 1e9, parts: [part((b) => { b.color(0.38, 0.39, 0.4); tcyl(b, 'metal', [-1.35, -0.1, 0], [-1.35, 2.35, 0], 0.06, 0.05, 5); tcyl(b, 'metal', [1.35, -0.1, 0], [1.35, 2.35, 0], 0.06, 0.05, 5); b.color(0.78, 0.22, 0.18); tbox(b, 'paint', 0, 2.15, 0, 3.6, 2.35, 0.1, ''); b.color(0.9, 0.88, 0.82); tbox(b, 'paint', 0, 2.35, -0.06, 3.2, 1.95, 0.02, ''); b.color(1); })] }],
  env_adcol: () => [{ to: 1e9, parts: [part((b) => { b.color(0.35, 0.36, 0.37); tcyl(b, 'metal', [0, -0.08, 0], [0, 3.35, 0], 0.62, 0.62, 10, true); b.color(0.82, 0.28, 0.2); tcyl(b, 'paint', [0, 0.35, 0], [0, 3.05, 0], 0.64, 0.64, 10); b.color(0.55); tbox(b, 'metal', 0, 3.35, 0, 1.38, 0.1, 1.38, ''); b.color(1); })] }],
};
