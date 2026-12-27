// Családi házak telke: utcafronti kerítés kapuval és kiskapuval, oldalkerítés a szomszéd felé. A telekhatár az OSM-ben nincs meg, ezért becslés (C):
// a front az úttal párhuzamos, a határ a két szomszédos ház között felezve. Típusok a fülkevideó alapján: falazott lábazat oszlopokkal, deszka, drótháló, tömör fal.
import type { V3 } from '../../../core/mesh.ts';
import type { LayerInput } from '../../context.ts';
import { hash } from '../../../core/rng.ts';
import type { Building, Env } from './env.ts';
import { LANDMARKS } from './landmarks.ts';
import { HOUSES } from './houses.ts';
import { tbox } from './tb.ts';

const DWELLING = new Set(['yes', 'house', 'residential', 'detached', 'semidetached_house', 'bungalow']);
const POST: number[] = [0xd9cdb4, 0xc9b79a, 0xb5694c, 0xe4e0d6, 0xa8937a], WOOD: V3[] = [[0.62, 0.42, 0.27], [0.42, 0.28, 0.2], [0.75, 0.62, 0.45], [0.36, 0.2, 0.16]];
export const isDwelling = (B: Building): boolean => DWELLING.has(B.t.building) && B.area > 55 && B.area < 330 && !B.t.shop && !B.t.amenity && !LANDMARKS[B.id] && !HOUSES[B.id]?.gf;

export function yards(inp: LayerInput, e: Env, own: (x: number, y: number) => boolean, cell: (i: number) => [number, number, number, number]): void {
  const { chunk: { ox, oy, oh, x0, y0, size }, b } = inp, P = (x: number, y: number, h: number): V3 => [x - ox, h - oh, -(y - oy)];
  for (const B of e.buildingsIn(x0!, y0!, x0! + size!, y0! + size!)) {
    if (!isDwelling(B) || e.density(B.cx, B.cy) < 5) continue;
    // a legközelebbi közút
    let bd = 1e9, tx = 1, ty = 0, px = 0, py = 0, hw = 2.6; for (const q of e.roads.seg.in(B.cx - 26, B.cy - 26, B.cx + 26, B.cy + 26)) { if (!q.road.c.car || q.road.c.rank < 5 || q.road.c.rank > 10) continue; const t = Math.max(0, Math.min(1, ((B.cx - q.x) * q.dx + (B.cy - q.y) * q.dy) / q.l2)), x = q.x + q.dx * t, y = q.y + q.dy * t, d = Math.hypot(B.cx - x, B.cy - y); if (d < bd) { const l = Math.sqrt(q.l2); bd = d; tx = q.dx / l; ty = q.dy / l; px = x; py = y; hw = q.hw; } }
    if (bd > 34) continue; let nx = -ty, ny = tx; if ((B.cx - px) * nx + (B.cy - py) * ny < 0) { nx = -nx; ny = -ny; }
    const ext = (r: ArrayLike<number>): [number, number, number, number] => { let a = 1e9, c = -1e9, n = 1e9, f = -1e9; for (let i = 0; i < r.length; i += 2) { const dx = r[i] - px, dy = r[i + 1] - py, u = dx * tx + dy * ty, v = dx * nx + dy * ny; a = Math.min(a, u); c = Math.max(c, u); n = Math.min(n, v); f = Math.max(f, v); } return [a, c, n, f]; };
    const [a0, a1, n0, n1] = ext(B.ring), D = n0 - hw; if (D < 0.6 || D > 17) continue; const off = hw + Math.min(D, 2.7), H = hash(B.id, 'telek') >>> 0; let L = a0 - 8, R = a1 + 8, nl = false, nr = false;
    for (const C of e.buildingsIn(B.cx - 42, B.cy - 42, B.cx + 42, B.cy + 42)) { if (C.id === B.id || C.area < 45) continue; const [c0, c1, m0, m1] = ext(C.ring); if (m0 > n1 || m1 < off) continue; if (c1 <= a0 + 0.5 && (c1 + a0) / 2 > L) { L = (c1 + a0) / 2; nl = true; } if (c0 >= a1 - 0.5 && (c0 + a1) / 2 < R) { R = (c0 + a1) / 2; nr = true; } }
    if (R - L < 5) continue; const at = (u: number, v: number): [number, number] => [px + tx * u + nx * v, py + ty * u + ny * v], ok = (x: number, y: number) => e.roads.edge(x, y) > 0.35 && e.dTrack(x, y, 12) > 5 && e.dBuilding(x, y) > 0.3 && e.dPlatform(x, y) > 1.2;
    const kind = H % 7, post = POST[(H >>> 4) % POST.length], wood = WOOD[(H >>> 7) % WOOD.length], ang = Math.atan2(ty, tx), gate = (a0 - L > R - a1 ? L + 0.7 : R - 3.9), wicket = gate > (L + R) / 2 ? gate - 1.5 : gate + 3.7, top = kind === 3 ? 1.75 : kind === 4 ? 1.4 : 1.5;
    /** egy tábla: u..U az út mentén (front) vagy v..V befelé (oldal) */
    const panel = (x: number, y: number, X: number, Y: number, h0: number, h1: number, c: number, tint: V3, range: [number, number]) => { const g = e.surf(x, y), G = e.surf(X, Y), [p, q, r, s] = cell(c); b.use('env_leaf_static', range, true).color(...tint); b.quad(P(x, y, g + h0), P(X, Y, G + h0), P(X, Y, G + h1), P(x, y, g + h1), [p, q, r, s]); };
    const pillar = (u: number, h: number, w = 0.36) => { const [x, y] = at(u, off); if (!ok(x, y)) return; const g = e.surf(x, y), p = P(x, y, g); b.use('env', [0, 170], true); b.at(p[0], p[1], p[2], () => { b.hex(post); tbox(b, 'plaster', 0, -0.3, 0, w, h + 0.3, w); b.color(0.62); tbox(b, 'concrete', 0, h, 0, w + 0.1, 0.07, w + 0.1); }, ang); };
    const n = Math.max(2, Math.round((R - L) / 2.5));
    for (let k = 0; k < n; k++) {
      const u = L + ((R - L) * k) / n, U = L + ((R - L) * (k + 1)) / n, m = (u + U) / 2, [x, y] = at(u, off), [X, Y] = at(U, off), mx = (x + X) / 2, my = (y + Y) / 2; if (!own(B.cx, B.cy) || !ok(mx, my) || !ok(x, y) || !ok(X, Y)) continue; if ((m > gate - 0.2 && m < gate + 3.4) || Math.abs(m - wicket - 0.5) < 0.6) continue;
      if (kind === 3) { const p = P(mx, my, (e.surf(x, y) + e.surf(X, Y)) / 2); b.use('env', [0, 260], true); b.at(p[0], p[1], p[2], () => { b.hex(post); tbox(b, 'plaster', 0, -0.4, 0, U - u + 0.02, top + 0.4, 0.2); b.color(0.6); tbox(b, 'tile', 0, top, 0, U - u + 0.04, 0.08, 0.34); }, ang); continue; }
      if (kind === 4) { panel(x, y, X, Y, -0.05, 1.45, 11, [0.8, 0.85, 0.8], [0, 160]); const [ix, iy] = at(u, off + 0.45), [jx, jy] = at(U, off + 0.45); if (ok(ix, iy) && ok(jx, jy)) panel(ix, iy, jx, jy, -0.05, 1.6, 10, [0.85, 0.95, 0.8], [0, 300]); continue; }
      if (kind === 5) { panel(x, y, X, Y, -0.05, 1.5, 13, wood, [0, 260]); continue; }
      const p = P(mx, my, (e.surf(x, y) + e.surf(X, Y)) / 2); b.use('env', [0, 200], true); b.at(p[0], p[1], p[2], () => { b.hex(post); tbox(b, 'plaster', 0, -0.35, 0, U - u, 0.8, 0.2); }, ang); panel(x, y, X, Y, 0.45, 1.35, kind % 2 ? 13 : 12, kind % 2 ? wood : [0.5, 0.5, 0.5], [0, 260]); pillar(u, 1.45, 0.32);
    }
    // kapu, kiskapu, oszlopok
    { const c = kind % 2 || kind === 5 ? 13 : 12, tint: V3 = c === 13 ? wood : [0.42, 0.44, 0.45]; for (const [u, U] of [[gate, gate + 1.6], [gate + 1.6, gate + 3.2], [wicket, wicket + 1]]) { const [x, y] = at(u, off), [X, Y] = at(U, off); if (ok(x, y) && ok(X, Y)) panel(x, y, X, Y, 0.06, top, c, tint, [0, 260]); } for (const u of [gate - 0.2, gate + 3.4, wicket - 0.18, wicket + 1.18]) pillar(u, top + 0.15); }
    // oldalkerítés: a jobb oldali határt mindenki maga húzza, a balt csak ha nincs szomszéd
    const deep = Math.min(n1 + 7, off + 34), sc = H % 3 === 0 ? 10 : 11; for (const [u, draw] of [[R, true], [L, !nl]] as const) { if (!draw) continue; const m = Math.max(1, Math.round((deep - off) / 3)); for (let k = 0; k < m; k++) { const [x, y] = at(u, off + ((deep - off) * k) / m), [X, Y] = at(u, off + ((deep - off) * (k + 1)) / m); if (ok(x, y) && ok(X, Y) && ok((x + X) / 2, (y + Y) / 2)) panel(x, y, X, Y, -0.05, sc === 10 ? 1.7 : 1.45, sc, sc === 10 ? [0.85, 0.95, 0.8] : [0.75, 0.8, 0.75], [0, sc === 10 ? 260 : 130]); } } void nr;
  }
  b.color(1);
}
