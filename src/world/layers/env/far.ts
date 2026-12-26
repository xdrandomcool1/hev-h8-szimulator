// Távoli táj a 330 m-es folyosón túl: erdősávok és települések jelzése. Nincs rá adat, ezért becslés (C): az erdő a felszínmodell
// talaj feletti többletéből és a lejtőkből, a települések a folyosó szélén mért beépítettségből következnek.
import type { LayerInput } from '../../context.ts';
import { CORRIDOR } from '../../context.ts';
import { smooth } from '../../../core/coords.ts';
import { hash, rng } from '../../../core/rng.ts';
import { env } from './env.ts';
import { farForest } from './ground.ts';
import type { V3 } from '../../../core/mesh.ts';
import { tqm } from './tb.ts';

export function farTrees({ chunk, world, b }: LayerInput): void {
  const e = env(world), g = world.ground, { ox, oy, oh } = chunk, { x0, y0, step, nx, ny } = g.meta, L = world.track.out.length, samp: number[] = []; for (let s = 0; s <= L; s += 150) { const p = world.track.out.at(s); samp.push(p.x, p.y, e.density(p.x + Math.sin(p.heading) * 230, p.y - Math.cos(p.heading) * 230), e.density(p.x - Math.sin(p.heading) * 230, p.y + Math.cos(p.heading) * 230), Math.sin(p.heading), -Math.cos(p.heading)); }
  /** távolság a vonaltól és a legközelebbi folyosószél beépítettsége */
  const near = (x: number, y: number): [number, number] => { let m = 1e12, k = 0; for (let i = 0; i < samp.length; i += 6) { const d = (samp[i] - x) ** 2 + (samp[i + 1] - y) ** 2; if (d < m) { m = d; k = i; } } const right = (x - samp[k]) * samp[k + 4] + (y - samp[k + 1]) * samp[k + 5] > 0; return [Math.sqrt(m), samp[k + (right ? 2 : 3)]]; };
  const cell = 10, u0 = ((cell % 4) + 0.01) / 4, u1 = ((cell % 4) + 0.99) / 4, v0 = 1 - (Math.floor(cell / 4) + 0.99) / 4, v1 = 1 - (Math.floor(cell / 4) + 0.02) / 4, G = 110;
  for (let gx = Math.ceil((x0 + 200) / G); gx * G < x0 + (nx - 1) * step - 200; gx++) for (let gy = Math.ceil((y0 + 200) / G); gy * G < y0 + (ny - 1) * step - 200; gy++) {
    const r = rng(hash(gx, gy, 77)), x = (gx + r()) * G, y = (gy + r()) * G, [d, dens] = near(x, y); if (d < CORRIDOR + 60) continue; const far = d > 2600, z = far && ((gx + gy) & 1); if (z || (d > 5200 && (gx + gy * 3) % 4)) continue;
    const f = farForest(world, x, y), town = smooth(1500, 500, d) * smooth(6, 22, dens) * smooth(0.75, 0.3, f);
    if (town > 0.12) { // házcsoport: egyszerű nyeregtetős testek
      const n = d < 900 ? 4 : 2; for (let k = 0; k < n; k++) { if (r() > town * 1.2) continue; const X = x + (r() - 0.5) * G, Y = y + (r() - 0.5) * G, H = g.raw(X, Y); b.use('env', [0, 1e9], false); b.at(X - ox, H - oh, -(Y - oy), () => { const w = 5 + r() * 2, l = 5.5 + r() * 3, t = 3 + r() * 2.6, q = t + w * 0.8, c = 0.62 + r() * 0.3; b.color(c, c * 0.95, c * 0.84); for (const s of [-1, 1]) { const a: V3 = [s * w, -1, s * l], e2: V3 = [s * w, -1, -s * l]; tqm(b, 'win2', a, e2, [e2[0], t, e2[2]], [a[0], t, a[2]]); const p: V3 = [-s * w, -1, s * l], o: V3 = [s * w, -1, s * l]; tqm(b, 'plaster', p, o, [o[0], t, o[2]], [p[0], t, p[2]]); b.color(0.2 + r() * 0.08, 0.07, 0.045); tqm(b, 'tile', [s * (w + 0.4), t - 0.3, s * (l + 0.4)], [s * (w + 0.4), t - 0.3, -s * (l + 0.4)], [0, q, -s * (l + 0.4)], [0, q, s * (l + 0.4)]); b.color(c, c * 0.95, c * 0.84); } }, r() * 3.14); }
    }
    if (r() > f * 1.05 + (town > 0.12 ? 0.55 : 0.05)) continue;
    // erdőfal vagy facsoport: két keresztező, lombmintás lap, csipkés felső éllel
    const W = (f > 0.4 ? 46 : 16) * (far ? 1.7 : 1) * (0.8 + r() * 0.5), T = (f > 0.4 ? 13 : 8) * (0.8 + r() * 0.5), a0 = r() * 3.14, k = 0.55 + r() * 0.3; b.use('env_leaf_static', [0, 1e9], false).color(k, k * 0.98, k * 0.85);
    for (const a of far ? [a0] : [a0, a0 + 1.5]) { const cx = Math.cos(a) * W, cz = Math.sin(a) * W, P = (s: number, t: number): number => b.vert([x - ox + (cx * s) / 2, g.raw(x + (cx * s) / 2, y - (cz * s) / 2) - 1.2 + T * t - oh, -(y - oy) + (cz * s) / 2], [0, 1, 0], s < 0 ? u0 : u1, t ? v1 : v0), i = P(-1, 0), j = P(1, 0), m = P(1, 1), n = P(-1, 1); b.idx(i, j, m); b.idx(i, m, n); }
  }
  b.color(1);
}
