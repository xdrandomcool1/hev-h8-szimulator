// Utcai és kerti berendezés: kerítés, fal, sövény, lámpaoszlop, villanyoszlop és vezeték, parkoló autó, buszmegálló, víz.
import { Matrix4 } from 'three';
import type { V3 } from '../../../core/mesh.ts';
import type { LayerInput } from '../../context.ts';
import { hash, rng } from '../../../core/rng.ts';
import { env } from './env.ts';
import { obb, toRing } from './geo.ts';
import { tqm, tcyl } from './tb.ts';

const M = new Matrix4(), PAINT: V3[] = [[0.75, 0.75, 0.76], [0.06, 0.06, 0.07], [0.42, 0.44, 0.46], [0.28, 0.03, 0.03], [0.04, 0.09, 0.24], [0.16, 0.17, 0.18], [0.55, 0.55, 0.52], [0.05, 0.12, 0.1]];
/** levélatlasz-cella (4×4) UV-tartománya: u0, v0, u1, v1 */
const cell = (i: number): [number, number, number, number] => [((i % 4) + 0.006) / 4, 1 - (Math.floor(i / 4) + 0.994) / 4, ((i % 4) + 0.994) / 4, 1 - (Math.floor(i / 4) + 0.006) / 4];

export function props(inp: LayerInput): void {
  const { chunk, world, b } = inp, e = env(world), { ox, oy, oh } = chunk, x0 = chunk.x0!, y0 = chunk.y0!, x1 = x0 + chunk.size!, y1 = y0 + chunk.size!, own = (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1, P = (x: number, y: number, h: number): V3 => [x - ox, h - oh, -(y - oy)], F = world.osm.file;
  const place = (k: string, x: number, y: number, h: number, a: number, range: [number, number], tint?: V3): void => { M.makeRotationY(a); M.setPosition(x - ox, h - oh, -(y - oy)); b.inst(k, M, range, tint); };
  /** bejárás egyenletes lépésekben; f(x, y, x2, y2) a darabhoz tartozó szakaszokra */
  const walk = (p: number[], step: number, f: (x: number, y: number, X: number, Y: number) => void): void => { for (let i = 0; i < p.length - 2; i += 2) { const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], n = Math.max(1, Math.round(Math.hypot(dx, dy) / step)); for (let k = 0; k < n; k++) { const x = p[i] + (dx * k) / n, y = p[i + 1] + (dy * k) / n, X = p[i] + (dx * (k + 1)) / n, Y = p[i + 1] + (dy * (k + 1)) / n; if (own((x + X) / 2, (y + Y) / 2)) f(x, y, X, Y); } } };
  for (const w of world.osm.in(F.ways, x0, y0, x1, y1, 'touch')) {
    const t = w.t, B = t.barrier, H = parseFloat(t.height ?? '') || 0;
    if (B === 'fence' || B === 'hedge' || B === 'guard_rail') {
      const kind = B === 'hedge' ? 10 : t.fence_type === 'railing' || t.fence_type === 'metal' ? 12 : t.fence_type === 'wood' ? 13 : t.fence_type ? 11 : e.density((w.p[0] + w.p[2]) / 2, (w.p[1] + w.p[3]) / 2) > 10 ? [11, 12, 13, 10][hash(w.i) % 4] : 11, h = H || (kind === 10 ? 1.6 : kind === 12 ? 1.25 : 1.6), [a, c, d, f] = cell(kind);
      b.use('env_leaf_static', [0, 260], kind === 10).color(0.9); walk(w.p, 2.5, (x, y, X, Y) => { if (e.roads.edge((x + X) / 2, (y + Y) / 2, 4) < 0 || e.dTrack((x + X) / 2, (y + Y) / 2, 10, true) < 1.9) return; const g = e.surf(x, y) - 0.06, G = e.surf(X, Y) - 0.06; b.quad(P(x, y, g), P(X, Y, G), P(X, Y, G + h), P(x, y, g + h), [a, c, d, f]); });
    } else if (B === 'wall' || B === 'retaining_wall') { b.use('env', [0, 700], true).color(0.85); const h = H || 1.8; walk(w.p, 4, (x, y, X, Y) => { if (e.roads.edge((x + X) / 2, (y + Y) / 2, 4) < 0 || e.dTrack((x + X) / 2, (y + Y) / 2, 10, true) < 2.6) return; const g = e.surf(x, y) - 0.4, G = e.surf(X, Y) - 0.4, L = Math.hypot(X - x, Y - y), nx = ((Y - y) / L) * 0.12, ny = (-(X - x) / L) * 0.12, z = h + 0.4; tqm(b, 'concrete', P(x + nx, y + ny, g), P(X + nx, Y + ny, G), P(X + nx, Y + ny, G + z), P(x + nx, y + ny, g + z)); tqm(b, 'concrete', P(X - nx, Y - ny, G), P(x - nx, y - ny, g), P(x - nx, y - ny, g + z), P(X - nx, Y - ny, G + z)); tqm(b, 'concrete', P(x + nx, y + ny, g + z), P(X + nx, Y + ny, G + z), P(X - nx, Y - ny, G + z), P(x - nx, y - ny, g + z)); }); }
    else if (t.waterway === 'stream' || t.waterway === 'drain' || t.waterway === 'ditch') { if (t.tunnel && t.tunnel !== 'no') continue; const W = t.waterway === 'stream' ? 1.3 : 0.5; b.use('env_water', [0, 900], false).color(1); walk(w.p, 6, (x, y, X, Y) => { const L = Math.hypot(X - x, Y - y), nx = ((Y - y) / L) * W, ny = (-(X - x) / L) * W, g = e.surf(x, y) + 0.04, G = e.surf(X, Y) + 0.04; b.quad(P(x + nx, y + ny, g), P(X + nx, Y + ny, G), P(X - nx, Y - ny, G), P(x - nx, y - ny, g)); }); }
    else if (t.power === 'minor_line' || t.power === 'line') { const big = t.power === 'line', h = big ? 21 : 8.2, V = t.power === 'line' ? [[-4, 0], [4, 0], [-3, 4], [3, 4], [0, 8]] : [[-0.5, 0], [0, 0.15], [0.5, 0]]; b.use('env', [0, big ? 2500 : 450], false).color(0.25);
      for (let i = 0; i < w.p.length - 2; i += 2) { const [x, y, X, Y] = [w.p[i], w.p[i + 1], w.p[i + 2], w.p[i + 3]], L = Math.hypot(X - x, Y - y); if (L < 1 || !own((x + X) / 2, (y + Y) / 2)) continue; const nx = (Y - y) / L, ny = -(X - x) / L, g = world.ground.raw(x, y) + h, G = world.ground.raw(X, Y) + h, n = Math.max(2, Math.min(12, Math.round(L / 12))), sag = Math.min(6, L * L * 0.00022); for (const [d, u] of V) { let q: V3 | null = null; for (let k = 0; k <= n; k++) { const s = k / n, c = P(x + (X - x) * s + nx * d, y + (Y - y) * s + ny * d, g + (G - g) * s + u - 4 * sag * s * (1 - s)); if (q) tcyl(b, 'dark', q, c, big ? 0.03 : 0.014, undefined, 3); q = c; } } } }
    else if (t.amenity === 'parking' && w.p.length > 8 && (t.parking ?? 'surface') !== 'underground' && t.parking !== 'multi-storey') {
      // parkoló autók a befoglaló téglalap soraiban
      const R = toRing(w.p); if (R.length < 3) continue; const o = obb(R), r = rng(hash(w.i)), par = o.b < 1.9, rows = par ? [0] : o.b < 4 ? [0] : o.b < 8 ? [-o.b + 2.6, o.b - 2.6] : Array.from({ length: Math.floor((2 * o.b) / 8) }, (_, k) => -o.b + 2.6 + k * 8 * (1 + 0 * k)), gap = par ? 5.8 : 2.6;
      for (const v of rows) for (let u = -o.a + gap / 2; u < o.a - 1; u += gap) { const z = r(), c = r(), x = o.cx + o.ux * u - o.uy * v, y = o.cy + o.uy * u + o.ux * v; if (z > 0.62 || !own(x, y) || !inside(x, y, w.p) || e.dBuilding(x, y) < 2.4 || e.dTrack(x, y) < 4.5) continue; car(x, y, Math.atan2(o.uy, o.ux) + (par ? 0 : Math.PI / 2) + (r() < 0.5 ? Math.PI : 0), c); }
    }
  }
  function car(x: number, y: number, a: number, c: number): void { place(c < 0.72 ? 'env_car' : 'env_van', x, y, Math.max(e.surf(x, y), e.roads.base(x, y) - 0.1) + 0.07, a - Math.PI / 2, [0, 420], PAINT[Math.floor(c * 997) % PAINT.length]); }
  for (const n of world.osm.in(F.nodes, x0, y0, x1, y1)) {
    const t = n.t, g = e.surf(n.x, n.y); if (e.dTrack(n.x, n.y, 10, true) < 2.6) continue; const face = (hash(n.i) % 628) / 100;
    if (t.highway === 'street_lamp') place('env_lamp', n.x, n.y, g, face, [0, 800]); else if (t.power === 'pole' || t.man_made === 'utility_pole') place('env_pole', n.x, n.y, g, face, [0, 600]); else if (t.power === 'tower') place('env_tower', n.x, n.y, g, face, [0, 1e9]);
  }
  // közvilágítás a főutak mentén (a helye becslés)
  for (const r of e.roads.roads) { if (r.c.rank < 8 || r.c.rank > 10 || r.bridge || r.tunnel) continue; for (let s = 16; s < r.s[r.s.length - 1] - 4; s += 34) { let k = 0; while (k < r.s.length - 2 && r.s[k + 1] < s) k++; const L = r.s[k + 1] - r.s[k] || 1, t = (s - r.s[k]) / L, dx = (r.x[k + 1] - r.x[k]) / L, dy = (r.y[k + 1] - r.y[k]) / L, d = r.hw + 0.9, x = r.x[k] + dx * L * t + dy * d, y = r.y[k] + dy * L * t - dx * d; if (!own(x, y) || e.dTrack(x, y) < 3.4 || e.roads.edge(x, y, 4) < 0.4 || e.dBuilding(x, y) < 0.8 || e.dPlatform(x, y) < 0.3) continue; place('env_lamp', x, y, e.surf(x, y), Math.atan2(dy, dx) + Math.PI / 2, [0, 800]); } }
  b.color(1);
}
const inside = (x: number, y: number, p: number[]): boolean => { let c = false; for (let a = 0, n = p.length, q = n - 2; a < n; q = a, a += 2) if (p[a + 1] > y !== p[q + 1] > y && x < ((p[q] - p[a]) * (y - p[a + 1])) / (p[q + 1] - p[a + 1]) + p[a]) c = !c; return c; };
