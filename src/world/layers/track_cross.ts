// Útátjárók és gyalogos átkelők burkolata a vágányoknál, labirintkorlátok, figyelmeztető táblák. A sorompó és a fényjelző: src/render/dyn/crossings.ts.
import type { LayerInput } from '../context.ts';
import type { V3 } from '../../core/mesh.ts';
import type { CrossingData } from '../../core/types.ts';
import { clamp } from '../../core/coords.ts';
import { textSign } from '../../core/signs.ts';
import { G2, at3, type Line, type Plan } from './track_plan.ts';
import { frameAt } from './track.ts';

/** a burkolat lapjainak felső síkja a sínkorona alatt */
const DROP = 0.012;
export function buildCrossings(i: LayerInput, P: Plan): void {
  const { ox, oy, oh, km0, km1 } = i.chunk, net = i.world.track, b = i.b, mine = net.crossings.filter((c) => c.km >= km0! && c.km < km1!), lineAt = (c: CrossingData) => P.near(c.x, c.y, 1.6).sort((p, q) => p.dist - q.dist);
  for (const c of mine) {
    const hit = lineAt(c)[0]; if (!hit || hit.line.kind === 'mav') continue; const L: Line = hit.line, p0 = L.path.at(hit.s), w = clamp(c.roadWidth ?? 2, 1.4, 11), rel = (c.roadAngle ?? p0.heading + Math.PI / 2) - p0.heading, sn = Math.sin(rel), cs = Math.cos(rel), th = Math.abs(sn) < 0.35 ? Math.sign(sn || 1) * 0.35 : sn, half = w / 2 / Math.abs(th), sh = clamp(-cs / th, -2.2, 2.2);
    const others = P.near(p0.x, p0.y, 6.5, L.i).map((q) => { const e = q.line.path.at(q.s); return { lat: (e.x - p0.x) * Math.sin(p0.heading) - (e.y - p0.y) * Math.cos(p0.heading), dh: e.h - p0.h }; }).filter((q) => Math.abs(q.lat) > 1.7), lg = others.filter((q) => q.lat < 0).sort((x, y) => y.lat - x.lat)[0], rg = others.filter((q) => q.lat > 0).sort((x, y) => x.lat - y.lat)[0], road = c.kind === 'road';
    // sávok keresztben: [bal szél, jobb szél]; a sínek mellett nyomcsatorna
    const R0 = G2 - 0.036, R1 = G2 + 0.04, out = road ? 2.7 : 2.0, bands: [number, number][] = [[lg ? lg.lat / 2 : -out, -R1], [-R0 + 0.055, R0 - 0.055], [R1, rg ? rg.lat / 2 : out]], n = 5, near: [number, number] = [0, road ? 700 : 350];
    const pt = (lat: number, k: number, up: number, dh = 0): V3 => { const p = L.path.at(hit.s + lat * sh + (k / n - 0.5) * 2 * half); return at3(p, lat, up + dh, ox, oy, oh); };
    const edge = (lat: number) => (lg && lat === lg.lat / 2 ? lg.dh / 2 : rg && lat === rg.lat / 2 ? rg.dh / 2 : 0), mat = road ? 'asphalt' : 'trk_conc', tint = road ? 0.95 : 0.7;
    b.use(mat, near, false).color(tint); for (const [x0, x1] of bands) for (let k = 0; k < n; k++) b.quad(pt(x0, k, -DROP, edge(x0)), pt(x1, k, -DROP, edge(x1)), pt(x1, k + 1, -DROP, edge(x1)), pt(x0, k + 1, -DROP, edge(x0)), [x0 + 50, (2 * half * k) / n, x1 + 50, (2 * half * (k + 1)) / n]);
    b.color(tint * 0.55); // végek és a nyomcsatorna oldala
    for (const [x0, x1] of bands) { b.quad(pt(x0, 0, -0.3), pt(x1, 0, -0.3), pt(x1, 0, -DROP, edge(x1)), pt(x0, 0, -DROP, edge(x0))); b.quad(pt(x1, n, -0.3), pt(x0, n, -0.3), pt(x0, n, -DROP, edge(x0)), pt(x1, n, -DROP, edge(x1))); }
    for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const g = s * (R0 - 0.055), q0 = pt(g, k, -0.09), q1 = pt(g, k + 1, -0.09), t0 = pt(g, k, -DROP), t1 = pt(g, k + 1, -DROP); if (s > 0) b.quad(q0, q1, t1, t0); else b.quad(q1, q0, t0, t1); }
    if (road) { b.use('trk_rail', [0, 60], false).color(1); for (const s of [-1, 1]) { const g = s * (R0 - 0.06); for (let k = 0; k < n; k++) b.quad(pt(g - 0.012, k, -0.008), pt(g + 0.012, k, -0.008), pt(g + 0.012, k + 1, -0.008), pt(g - 0.012, k + 1, -0.008), [0.7, 0, 0.8, 1]); } }
    // rámpa kifelé, amíg a terep el nem éri a szintet
    b.use(mat, near, false).color(tint); const gr = (v: V3) => i.world.ground.heightAt(v[0] + ox, oy - v[2]) - oh;
    for (const [s, o] of [[-1, lg], [1, rg]] as const) if (!o) { const len = road ? 7 : 2.6, st = 4; for (let k = 0; k < n; k++) for (let q = 0; q < st; q++) { const f = (e: number, kk: number): V3 => { const l = s * (out + (len * e) / st), v = pt(l, kk, -DROP), g = gr(v) + (road ? 0.09 : 0.05), t = e / st, m = v[1] * (1 - t) + g * t; return [v[0], Math.max(m, g), v[2]]; }, A = f(q, k), B = f(q + 1, k), C = f(q + 1, k + 1), D = f(q, k + 1), uv: [number, number, number, number] = [50 + q * 1.7, k, 50 + (q + 1) * 1.7, k + 1]; if (s > 0) b.quad(A, B, C, D, uv); else b.quad(B, A, D, C, uv); } }
    b.color(1);
    if (!road && (c.tags['crossing:chicane'] === 'yes')) chicane(i, L, hit.s, sh, w, !lg, !rg);
  }
}
/** Labirintkorlát zöld acélcsőből (B: a megállók zöld csőkorlátai), mindkét külső oldalon két egymást átfedő korláttal, felirattal. */
function chicane(i: LayerInput, L: Line, s: number, sh: number, w: number, left: boolean, right: boolean): void {
  const { ox, oy, oh } = i.chunk, b = i.b, g = 0x2f6b46;
  for (const sd of [-1, 1]) {
    if (sd < 0 ? !left : !right) continue;
    for (const [lat, off] of [[2.75, -0.35], [3.95, 0.35]]) {
      const c = s + sd * lat * sh, p = L.path.at(c), gy = Math.max(i.world.ground.heightAt(p.x + Math.sin(p.heading) * sd * lat, p.y - Math.cos(p.heading) * sd * lat) - p.h, -0.8), len = w * 0.85;
      b.with(frameAt({ ...p, cant: 0 }, sd * lat, 0, ox, oy, oh), () => { b.use('trk_steel', [0, 220], true).hex(g); const z0 = -off * w - len / 2, z1 = -off * w + len / 2, y = -DROP + 1.05; b.tube([[0, gy, z0], [0, y - 0.08, z0], [0, y, z0 + 0.08], [0, y, z1 - 0.08], [0, y - 0.08, z1], [0, gy, z1]], 0.028, 6); b.tube([[0, y - 0.5, z0], [0, y - 0.5, z1]], 0.022, 5, false);
        if (lat < 3) b.at(sd * 0.03, 0, (z0 + z1) / 2, () => i.signs.panel(b, 'vigyazz', 0, y - 0.24, 0, 0.75, 0.4, textSign('VIGYÁZZ,\nHA JÖN A VONAT!', { bg: '#f1efe6', fg: '#b3161b', border: '#b3161b', scale: 0.7 }), { ppm: 220, double: true, range: [0, 90] }), sd > 0 ? Math.PI / 2 : -Math.PI / 2); });
    }
  }
  b.color(1);
}
