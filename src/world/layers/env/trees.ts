// Növényzet: OSM-fák és fasorok, erdő- és bozótfoltok, kertek, vasút menti bokor és gaz.
import { Matrix4 } from 'three';
import type { V3 } from '../../../core/mesh.ts';
import type { LayerInput } from '../../context.ts';
import type { Tags } from '../../../core/types.ts';
import { smooth } from '../../../core/coords.ts';
import { hash, rng } from '../../../core/rng.ts';
import { env, type Env } from './env.ts';
import { inRing } from './geo.ts';
import { areaTex } from './roads.ts';
import { DENSITY, outer, type Side, vergeAt, wallAt } from './corridor.ts';

type R = () => number;
/** modell → természetes magasság és koronaszélesség, a távoli gomoly árnyalata */
const SP: Record<string, { h: number; w: number; tint: V3 }> = {
  env_acacia: { h: 13, w: 9, tint: [1, 1, 0.92] }, env_oak: { h: 14, w: 11.5, tint: [0.78, 0.85, 0.72] }, env_poplar: { h: 21, w: 9.5, tint: [1, 1, 0.95] }, env_maple: { h: 10.5, w: 8.5, tint: [0.95, 1, 0.8] }, env_chestnut: { h: 12, w: 9.5, tint: [1.25, 0.95, 0.6] }, env_spruce: { h: 12, w: 5, tint: [0.5, 0.66, 0.55] }, env_shrub: { h: 6.5, w: 5.6, tint: [0.85, 0.95, 0.75] }, env_vine: { h: 6.5, w: 5.4, tint: [0.92, 0.98, 0.85] }, env_bush: { h: 2.4, w: 3.6, tint: [0.8, 0.9, 0.7] }, env_thicket: { h: 2, w: 4, tint: [0.72, 0.85, 0.66] },
};
const M = new Matrix4();
/** a tő legkisebb távolsága a vágánytengelytől a magasság szerint: a korona se lógjon az űrszelvénybe */
export const clearance = (h: number): number => (h < 2.2 ? 4.4 : h < 3.3 ? 5 : h < 7 ? 6.2 : 7.4);

export function trees(i: LayerInput): void {
  const { chunk, world, b } = i, e = env(world), { ox, oy, oh } = chunk, x0 = chunk.x0!, y0 = chunk.y0!, x1 = x0 + chunk.size!, y1 = y0 + chunk.size!, own = (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1, paved = pavedIn(i);
  const put = (k: string, x: number, y: number, h: number, r: R, dt = e.dTrack(x, y)): void => {
    const s = SP[k], q = h / s.h, w = q * (0.88 + r() * 0.24), a = r() * 6.283, c = Math.cos(a), d = Math.sin(a), j = 0.86 + r() * 0.26, t: V3 = [j * (0.96 + r() * 0.1), j, j * (0.9 + r() * 0.16)], X = x - ox, Y = e.surf(x, y) - 0.05 - oh, Z = -(y - oy);
    M.set(w * c, 0, w * d, X, 0, q, 0, Y, -w * d, 0, w * c, Z, 0, 0, 0, 1); b.inst(k, M, [0, 170], t);
    if (h < 3 && dt > 60) return; const cw = w * s.w * 1.12, ch = h * 1.02;
    M.set(cw * c, 0, cw * d, X, 0, ch, 0, Y, -cw * d, 0, cw * c, Z, 0, 0, 0, 1); b.inst('env_canopy', M, [170, h < 3 ? 420 : h < 8 ? 1400 : 1e9], [t[0] * s.tint[0], t[1] * s.tint[1], t[2] * s.tint[2]]);
  };
  /** szabad-e a hely; r: a törzs/lomb körüli igény */
  const pads: [number, number][] = [];
  for (const n of world.osm.in(world.osm.file.nodes, x0 - 10, y0 - 10, x1 + 10, y1 + 10)) if (n.t.highway === 'bus_stop' || (n.t.public_transport === 'platform' && n.t.bus === 'yes')) {
    let md = 42, px = n.x, py = n.y, hw = 3, rdx = 1, rdy = 0, walkL = 0, walkR = 0, hit = false;
    for (const q of e.roads.seg.at(n.x, n.y)) { if (!q.road.c.car) continue; const t = Math.max(0, Math.min(1, ((n.x - q.x) * q.dx + (n.y - q.y) * q.dy) / q.l2)), X = q.x + q.dx * t, Y = q.y + q.dy * t, d = Math.hypot(n.x - X, n.y - Y); if (d < md) { md = d; px = X; py = Y; hw = q.hw; rdx = q.dx; rdy = q.dy; walkL = q.road.walkL; walkR = q.road.walkR; hit = true; } }
    if (!hit) { pads.push([n.x, n.y]); continue; }
    const rl = Math.hypot(rdx, rdy) || 1, lx = -rdy / rl, ly = rdx / rl, left = (n.x - px) * lx + (n.y - py) * ly >= 0, walkOf = (L: boolean) => (L ? walkL : walkR);
    let useLeft = left; if (walkOf(left) === 0 && walkOf(!left) > 0) useLeft = !left;
    else if (e.roads.edge(n.x, n.y) < 0.35) { const ax = px + lx * (hw + 0.82), ay = py + ly * (hw + 0.82), bx = px - lx * (hw + 0.82), by = py - ly * (hw + 0.82); useLeft = e.dTrack(ax, ay, 12, true) >= e.dTrack(bx, by, 12, true); }
    const s = hw + (walkOf(useLeft) > 0 ? 0.82 : 1.05), sg = useLeft ? 1 : -1; pads.push(md < hw + 0.85 || md > hw + 2.2 ? [px + lx * s * sg, py + ly * s * sg] : [n.x, n.y]);
  }
  const free = (x: number, y: number, h: number, r: number, dt = e.dTrack(x, y)): boolean => own(x, y) && dt > clearance(h) && e.roads.edge(x, y) > Math.min(r, 1.2) && e.dBuilding(x, y) > r && e.dPlatform(x, y) > 4 && !paved(x, y) && !pads.some(([px, py]) => Math.hypot(x - px, y - py) < 3.6);

  // egyedi fák és fasorok a térképről
  for (const n of world.osm.in(world.osm.file.nodes, x0, y0, x1, y1)) if (n.t.natural === 'tree') { const r = rng(hash(n.i)), k = species(n.t, r), h = +(n.t.height ?? 0) || SP[k].h * (0.62 + r() * 0.4); if (e.dTrack(n.x, n.y) > 3.6 && e.dBuilding(n.x, n.y) > 0.4 && e.roads.edge(n.x, n.y) > 0.15 && !pads.some(([px, py]) => Math.hypot(n.x - px, n.y - py) < 3.6)) put(k, n.x, n.y, h, r); }
  for (const w of world.osm.in(world.osm.file.ways, x0, y0, x1, y1, 'touch')) if (w.t.natural === 'tree_row') {
    const r = rng(hash(w.i)), k = species(w.t, r), gap = 6.5 + r() * 2.5, H = SP[k].h * (0.7 + r() * 0.25); let s = gap / 2, acc = 0;
    for (let j = 0; j < w.p.length - 2; j += 2) { const dx = w.p[j + 2] - w.p[j], dy = w.p[j + 3] - w.p[j + 1], L = Math.hypot(dx, dy); while (s < acc + L) { const t = (s - acc) / L, x = w.p[j] + dx * t + (r() - 0.5), y = w.p[j + 1] + dy * t + (r() - 0.5), h = H * (0.8 + r() * 0.35); if (own(x, y) && e.dTrack(x, y) > 4.2 && e.dBuilding(x, y) > 1 && e.roads.edge(x, y) > 0.3 && !pads.some(([px, py]) => Math.hypot(x - px, y - py) < 3.6)) put(k, x, y, h, r); s += gap * (0.85 + r() * 0.3); } acc += L; }
  }
  // erdő, bozót, gyümölcsös és a pálya menti gazdátlan sáv: egységes, zajjal ritkított rács
  const G = 5, cr = e.roads.cross.filter((c) => c.road.c.car && c.x > x0 - 30 && c.x < x1 + 30 && c.y > y0 - 30 && c.y < y1 + 30);
  for (let gx = Math.floor(x0 / G); gx * G < x1; gx++) for (let gy = Math.floor(y0 / G); gy * G < y1; gy++) {
    const r = rng(hash(gx, gy, 7)), x = (gx + 0.15 + r() * 0.7) * G, y = (gy + 0.15 + r() * 0.7) * G, u = r(); if (!own(x, y)) continue; const dt = e.dTrack(x, y); if (dt < 4.4) continue; const p = e.poly(x, y), k = p?.kind;
    if (k === 'forest') {
      if (u > (dt < 45 ? 0.74 : dt < 120 ? 0.36 : 0.2)) { if (dt < 55 && r() < 0.35 && free(x, y, 3.2, 1, dt)) put(r() < 0.6 ? 'env_bush' : 'env_thicket', x, y, 1.4 + r() * 1.8, r, dt); continue; }
      const m = rng(hash(p!.id))(), q = r(), sp = p!.t.leaf_type === 'needleleaved' ? (q < 0.8 ? 'env_spruce' : 'env_acacia') : m < 0.55 ? (q < 0.7 ? 'env_acacia' : q < 0.88 ? 'env_maple' : 'env_poplar') : q < 0.55 ? 'env_oak' : q < 0.8 ? 'env_maple' : 'env_acacia', h = SP[sp].h * (0.7 + r() * 0.42) * (dt < 12 ? 0.6 : 1); if (free(x, y, h, 2.2, dt)) put(sp, x, y, h, r, dt); continue;
    }
    if (k === 'scrub') { if (u < 0.42 && free(x, y, 3.3, 1, dt)) put(u < 0.2 ? 'env_bush' : 'env_thicket', x, y, 1.3 + r() * 1.9, r, dt); else if (u > 0.93 && free(x, y, 10, 2, dt)) put('env_acacia', x, y, 5 + r() * 5, r, dt); continue; }
    if (k === 'orchard') { if (u < 0.3 && free(x, y, 5, 2, dt)) put('env_maple', x, y, 3.5 + r() * 1.5, r, dt); continue; }
    if (k === 'farm' || k === 'water' || k === 'paved') continue;
    if (dt < 34) {
      const s = world.track.out.project(x, y, 60); if (!s || cr.some((c) => Math.hypot(c.x - x, c.y - y) < 26)) continue; const sd = s.d < 0 ? 'L' : 'R', back = wallAt(sd, s.s); if (back && dt < back + 1.4) continue; const ls = DENSITY[vergeAt(sd, s.s)], wall = ls > 1; if (u > Math.min(0.92, ls * smooth(34, 22, dt) * smooth(0.35 - 0.5 * Math.max(0, ls - 0.9), 0.75 - 0.35 * Math.max(0, ls - 0.9), wave(s.s, s.d < 0 ? 1 : 2)) * (k === 'grass' || k === 'yard' ? 0.5 : 1))) continue;
      const big = dt > (wall ? 7.4 : 9) && r() < (wall ? 0.5 : 0.24) + 0.3 * smooth(12, 20, dt), h = big ? 6 + r() * 8 : dt < 5.2 ? 1 + r() * 1.1 : 1.2 + r() * 2, sp = big ? (r() < 0.62 ? 'env_acacia' : r() < 0.6 ? 'env_maple' : 'env_poplar') : r() < 0.55 ? 'env_bush' : 'env_thicket'; if (free(x, y, h, big ? 2.6 : 1.2, dt)) put(sp, x, y, h, r, dt); continue;
    }
    if (!k && u < 0.02 + 0.03 * wave(x * 0.7 + y, 3) && free(x, y, 13, 3, dt)) put(r() < 0.4 ? 'env_acacia' : r() < 0.5 ? 'env_maple' : 'env_poplar', x, y, 6 + r() * 7, r, dt); else if (k === 'grass' && u < 0.05 && free(x, y, 12, 3, dt)) put(r() < 0.5 ? 'env_maple' : r() < 0.5 ? 'env_oak' : 'env_chestnut', x, y, 7 + r() * 5, r, dt);
  }
  // a vágány menti első sorok a videó szerinti szakaszok alapján (corridor.ts)
  const inX = (x: number, y: number) => cr.some((c) => Math.hypot(c.x - x, c.y - y) < 13), okRow = (x: number, y: number, dt: number, need: number) => own(x, y) && dt > need && e.roads.edge(x, y) > 0.9 && e.dBuilding(x, y) > 1.6 && e.dPlatform(x, y) > 2.3 && !paved(x, y) && !inX(x, y);
  for (const side of ['L', 'R'] as Side[]) {
    const row = (step: number, seed: number, f: (km: number, r: R, at: (d: number) => [number, number, number], v: ReturnType<typeof vergeAt>) => void) => { const N = Math.floor(world.track.out.length / step); for (let k = 0; k < N; k++) { const r = rng(hash(side === 'L' ? 1 : 2, seed, k)), km = (k + 0.2 + r() * 0.6) * step, { path, s } = outer(world, side, km); if (s < 0 || s > path.length) continue; const m = Math.min(path.data.x.length - 1, Math.round(s / path.data.step)); if (path.data.x[m] < x0 - 30 || path.data.x[m] > x1 + 30 || path.data.y[m] < y0 - 30 || path.data.y[m] > y1 + 30) continue; const p = path.at(s), S = Math.sin(p.heading), C = Math.cos(p.heading); const back = wallAt(side, km), min = back ? back + 1.5 : 0; f(km, r, (d0) => { const d = Math.max(d0, min + (d0 - 4.6) * 0.6), x = p.x - S * d, y = p.y + C * d; return [x, y, e.dTrack(x, y)]; }, vergeAt(side, km)); } };
    row(2.7, 11, (_km, r, at, v) => { const dense = v === 'wall' || v === 'tall' ? 0.93 : v === 'hedge' ? 0.34 : 0; if (r() > dense) return; const [x, y, dt] = at(5.7 + r() * 1.5), h = v === 'hedge' ? 2.6 + r() * 1.8 : 4 + r() * 3.6; if (okRow(x, y, dt, 5.2)) put(r() < 0.55 ? 'env_shrub' : 'env_vine', x, y, h, r, dt); });
    row(2.1, 13, (_km, r, at, v) => { const p = v === 'wall' || v === 'tall' ? 0.62 : v === 'hedge' ? 0.85 : v === 'shrub' ? 0.2 : v === 'trees' ? 0.1 : 0.02; if (r() > p) return; const [x, y, dt] = at((v === 'hedge' ? 5 : 4.6) + r() * (v === 'shrub' || v === 'trees' ? 4 : 0.9)), h = (v === 'hedge' ? 1.6 : 1) + r() * 1.4; if (okRow(x, y, dt, 4.4)) put(r() < 0.6 ? 'env_bush' : 'env_thicket', x, y, h, r, dt); });
    row(4.6, 17, (_km, r, at, v) => { const p = v === 'tall' ? 0.9 : v === 'wall' ? 0.45 : v === 'trees' ? 0.62 : v === 'shrub' ? 0.08 : 0; if (r() > p) return; const [x, y, dt] = at((v === 'trees' ? 9 : 8.4) + r() * 4), q = r(), k = q < 0.42 ? 'env_acacia' : q < 0.68 ? 'env_maple' : q < 0.86 ? 'env_oak' : 'env_poplar'; if (okRow(x, y, dt, 7.6)) put(k, x, y, SP[k].h * (0.72 + r() * 0.4), r, dt); });
    row(5.2, 19, (_km, r, at, v) => { const p = v === 'tall' ? 0.85 : v === 'trees' ? 0.5 : v === 'wall' ? 0.3 : 0; if (r() > p) return; const [x, y, dt] = at(14 + r() * 5), q = r(), k = q < 0.4 ? 'env_acacia' : q < 0.7 ? 'env_oak' : 'env_maple'; if (okRow(x, y, dt, 10)) put(k, x, y, SP[k].h * (0.8 + r() * 0.4), r, dt); });
  }
  // kertek a házak körül
  for (const B of e.buildingsIn(x0 - 20, y0 - 20, x1 + 20, y1 + 20)) {
    if (B.area < 45 || B.area > 420) continue; const r = rng(hash(B.id, 3)), n = 4 + Math.floor(r() * 6);
    for (let j = 0; j < n; j++) { const a = r() * 6.283, d = Math.sqrt(B.area) * 0.6 + 2.5 + r() * 14, x = B.cx + Math.cos(a) * d, y = B.cy + Math.sin(a) * d, q = r(), sp = q < 0.34 ? 'env_maple' : q < 0.5 ? 'env_spruce' : q < 0.58 ? 'env_chestnut' : q < 0.66 ? 'env_acacia' : 'env_bush', h = sp === 'env_bush' ? 1 + r() * 1.6 : sp === 'env_spruce' ? 4 + r() * 9 : 3.5 + r() * 5; if (free(x, y, h, sp === 'env_bush' ? 0.9 : 2)) put(sp, x, y, h, r); }
  }
  tufts(i, e, paved);
}
/** fű és gaz a két vágány külső oldalán, csak közelre */
function tufts({ chunk, world, b }: LayerInput, e: Env, paved: (x: number, y: number) => boolean): void {
  const { ox, oy, oh } = chunk, x0 = chunk.x0!, y0 = chunk.y0!, x1 = x0 + chunk.size!, y1 = y0 + chunk.size!, GR = 0.95;
  for (const t of [world.track.out, world.track.in]) for (let s = 0; s < t.length; s += GR) {
    const m = Math.min(t.data.x.length - 1, Math.round(s / t.data.step)), px = t.data.x[m], py = t.data.y[m]; if (px < x0 - 12 || px > x1 + 12 || py < y0 - 12 || py > y1 + 12) continue; const p = t.at(s), r = rng(hash(t.id, Math.round(s * 100))), sx = Math.sin(p.heading), cx = -Math.cos(p.heading); // jobbra mutató vektor; a külső oldal mindkét vágánynál a bal
    for (let q = 0; q < 5; q++) {
      const D = -(3.1 + q * 1.25 + r() * 1.1), al = (r() - 0.5) * GR, x = p.x + sx * D - cx * al, y = p.y + cx * D + sx * al, u = r(), lush = wave(s, 8) * 0.6 + r() * 0.5, a = r() * 3.14, w = 0.8 + r() * 0.7, j = 0.8 + r() * 0.3, z = r();
      if (u > 0.9 || x < x0 || x >= x1 || y < y0 || y >= y1 || e.dTrack(x, y) < 2.9 || e.roads.edge(x, y) < 0.3 || e.dPlatform(x, y) < 0.6 || e.dBuilding(x, y) < 0.4 || paved(x, y)) continue;
      const k = lush > 0.86 && q > 1 ? 'env_weeds' : lush > 0.3 ? 'env_grass' : 'env_dry', h = (k === 'env_weeds' ? 0.7 : 0.55) + z * 0.6 - (q ? 0 : 0.25), C = Math.cos(a) * w, S = Math.sin(a) * w; M.set(C, 0, S, x - ox, 0, h, 0, e.surf(x, y) - 0.03 - oh, -S, 0, C, -(y - oy), 0, 0, 0, 1); b.inst(k, M, [0, 75], [j * 0.9, j * 0.85, j * 0.78]);
    }
  }
}
const species = (t: Tags, r: R): string => { const s = `${t.genus ?? ''} ${t.species ?? ''} ${t['species:hu'] ?? ''}`.toLowerCase(); if (t.leaf_type === 'needleleaved' || /pic|pin|abies|thuja|fenyő/.test(s)) return 'env_spruce'; if (/popul|nyár/.test(s)) return 'env_poplar'; if (/querc|tilia|tölgy|hárs/.test(s)) return 'env_oak'; if (/robin|sophor|gledit|akác/.test(s)) return 'env_acacia'; if (/aescul|gesztenye/.test(s)) return 'env_chestnut'; const q = r(); return q < 0.36 ? 'env_maple' : q < 0.58 ? 'env_oak' : q < 0.76 ? 'env_acacia' : q < 0.9 ? 'env_poplar' : 'env_chestnut'; };
const wave = (s: number, side: number): number => 0.5 + 0.28 * Math.sin(s * 0.031 + side * 2.1) + 0.17 * Math.sin(s * 0.083 + side * 5.3) + 0.12 * Math.sin(s * 0.19 + side);
/** burkolt felületek (parkoló, sportpálya, tér) a darabban: ide nem kerül növény */
function pavedIn({ chunk, world }: LayerInput): (x: number, y: number) => boolean {
  const L = world.osm.in(world.osm.file.ways, chunk.x0!, chunk.y0!, chunk.x0! + chunk.size!, chunk.y0! + chunk.size!, 'touch').filter((w) => w.p.length > 8 && !w.t.building && areaTex(w.t)).map((w) => ({ p: w.p, b: world.osm.bbox(w) }));
  return (x, y) => L.some(({ p, b }) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && inRing(x, y, p));
}
