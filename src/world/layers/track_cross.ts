// Átjárók a vágányoknál: nyomcsatorna a sínek mellett, labirintkorlátok. A burkolatot az útréteg viszi át folytonosan (env/roads.ts), itt csak az
// út nélküli gyalogos átkelők kapnak saját lapot. A sorompó és a fényjelző: src/render/dyn/crossings.ts.
import type { LayerInput } from '../context.ts';
import type { V3 } from '../../core/mesh.ts';
import { clamp } from '../../core/coords.ts';
import { textSign } from '../../core/signs.ts';
import { CROSS_GAP, CROSS_REACH, G2, at3, clusterCrossings, crossHalf, type Line, type Plan } from './track_plan.ts';
import { frameAt } from './track.ts';
import { env } from './env/env.ts';
import { DECK_DROP } from './env/roadnet.ts';

/** a burkolat lapjainak felső síkja a sínkorona alatt */
const DROP = DECK_DROP;
export function buildCrossings(i: LayerInput, P: Plan): void {
  const { ox, oy, oh, km0, km1 } = i.chunk, net = i.world.track, b = i.b, mine = clusterCrossings(net.crossings).filter((c) => c.km >= km0! && c.km < km1!);
  const e = env(i.world); grooves(i, P);
  for (const c of mine) {
    const paved = c.members.some((m) => e.roads.cross.some((q) => Math.hypot(q.x - m.x, q.y - m.y) < 5));
    const hits = c.members.flatMap((m) => P.near(m.x, m.y, CROSS_REACH)).filter((h) => h.line.kind !== 'mav').sort((p, q) => p.dist - q.dist), seen = new Set<number>();
    for (const hit of hits) {
    if (seen.has(hit.line.i)) continue; seen.add(hit.line.i); const L: Line = hit.line; if (paved) { if (seen.size === 1 && c.kind === 'foot' && c.tags['crossing:chicane'] === 'yes') { const p = L.path.at(hit.s), rel = (c.roadAngle ?? p.heading + Math.PI / 2) - p.heading, sn = Math.sin(rel), th = Math.abs(sn) < 0.35 ? Math.sign(sn || 1) * 0.35 : sn, side = (sg: number) => !P.near(p.x + Math.sin(p.heading) * sg * 3.4, p.y - Math.cos(p.heading) * sg * 3.4, 2.4, L.i).length; chicane(i, L, hit.s, clamp(-Math.cos(rel) / th, -2.2, 2.2), clamp(c.roadWidth ?? 2, 1.4, 16), side(-1), side(1)); } continue; } const p0 = L.path.at(hit.s), w = clamp(c.roadWidth ?? 2, 1.4, 16), rel = (c.roadAngle ?? p0.heading + Math.PI / 2) - p0.heading, sn = Math.sin(rel), cs = Math.cos(rel), th = Math.abs(sn) < 0.35 ? Math.sign(sn || 1) * 0.35 : sn, half = crossHalf(c, p0.heading), sh = clamp(-cs / th, -2.2, 2.2);
    const others = P.near(p0.x, p0.y, 6.5, L.i).map((q) => { const e = q.line.path.at(q.s); return { lat: (e.x - p0.x) * Math.sin(p0.heading) - (e.y - p0.y) * Math.cos(p0.heading), dh: e.h - p0.h }; }).filter((q) => Math.abs(q.lat) > 1.7), lg = others.filter((q) => q.lat < 0).sort((x, y) => y.lat - x.lat)[0], rg = others.filter((q) => q.lat > 0).sort((x, y) => x.lat - y.lat)[0], road = c.kind === 'road';
    // sávok keresztben: [bal szél, jobb szél]; a sínek mellett nyomcsatorna. A külső szél a roads GAP-jén túl ér, hogy ne maradjon rés.
    const R0 = G2 - 0.036, R1 = G2 + 0.04, out = road ? CROSS_GAP + 0.55 : 2.15, bands: [number, number][] = [[lg ? lg.lat / 2 : -out, -R1], [-R0 + 0.055, R0 - 0.055], [R1, rg ? rg.lat / 2 : out]], n = road ? 8 : 5, near: [number, number] = [0, road ? 700 : 350];
    const pt = (lat: number, k: number, up: number, dh = 0): V3 => { const p = L.path.at(hit.s + lat * sh + (k / n - 0.5) * 2 * half); return at3(p, lat, up + dh, ox, oy, oh); };
    const edge = (lat: number) => (lg && lat === lg.lat / 2 ? lg.dh / 2 : rg && lat === rg.lat / 2 ? rg.dh / 2 : 0), mat = road ? 'asphalt' : 'trk_conc', tint = road ? 1 : 0.7;
    const face = (A: V3, B: V3, C: V3, D: V3, uv?: [number, number, number, number]) => { const uy = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]); if (uy >= 0) b.quad(A, B, C, D, uv); else b.quad(B, A, D, C, uv); };
    b.use(mat, near, false).color(tint); for (const [x0, x1] of bands) for (let k = 0; k < n; k++) face(pt(x0, k, -DROP, edge(x0)), pt(x1, k, -DROP, edge(x1)), pt(x1, k + 1, -DROP, edge(x1)), pt(x0, k + 1, -DROP, edge(x0)), [x0 + 50, (2 * half * k) / n, x1 + 50, (2 * half * (k + 1)) / n]);
    b.color(tint * 0.55); // végek és a nyomcsatorna oldala
    for (const [x0, x1] of bands) { b.quad(pt(x0, 0, -0.3), pt(x1, 0, -0.3), pt(x1, 0, -DROP, edge(x1)), pt(x0, 0, -DROP, edge(x0))); b.quad(pt(x1, n, -0.3), pt(x0, n, -0.3), pt(x0, n, -DROP, edge(x0)), pt(x1, n, -DROP, edge(x1))); }
    for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const g = s * (R0 - 0.055), q0 = pt(g, k, -0.09), q1 = pt(g, k + 1, -0.09), t0 = pt(g, k, -DROP), t1 = pt(g, k + 1, -DROP); if (s > 0) b.quad(q0, q1, t1, t0); else b.quad(q1, q0, t0, t1); }
    if (road) { b.use('trk_rail', [0, 60], false).color(1); for (const s of [-1, 1]) { const g = s * (R0 - 0.06); for (let k = 0; k < n; k++) b.quad(pt(g - 0.012, k, -0.008), pt(g + 0.012, k, -0.008), pt(g + 0.012, k + 1, -0.008), pt(g - 0.012, k + 1, -0.008), [0.7, 0, 0.8, 1]); } }
    // rámpa az út tengelye mentén, a burkolat külső szélétől a megmaradó útburkolatig (C: hossz fotóarány)
    b.use(mat, near, false).color(tint);
    const ang = c.roadAngle ?? p0.heading + Math.PI / 2, rdx = Math.cos(ang), rdy = Math.sin(ang);
    const leftX = -Math.sin(p0.heading), leftY = Math.cos(p0.heading), toLeft = rdx * leftX + rdy * leftY;
    const ramp = (latEdge: number, sign: number) => {
      const len = road ? 6.4 : 3.8, st = 6, nw = 5, deckH = p0.h - DROP, px = -rdy, py = rdx;
      const corner = (e: number, kk: number): V3 => {
        const along = (kk / nw - 0.5) * (w + 0.35), dist = (len * e) / st, p = L.path.at(hit.s);
        const x = p.x + Math.sin(p.heading) * latEdge + rdx * sign * dist + px * along;
        const y = p.y - Math.cos(p.heading) * latEdge + rdy * sign * dist + py * along;
        const g = i.world.ground.heightAt(x, y), t = e / st, roadH = g + (road ? 0.06 : 0.04), u = t * t * (3 - 2 * t) * 0.35 + t * 0.65, h = deckH * (1 - u) + roadH * u; // közel egyenletes lejtés, lágy végekkel
        return [x - ox, Math.max(h, g + 0.025) - oh, -(y - oy)];
      };
      for (let k = 0; k < nw; k++) for (let q = 0; q < st; q++) face(corner(q, k), corner(q + 1, k), corner(q + 1, k + 1), corner(q, k + 1), [q * 1.1, k * (w / nw), (q + 1) * 1.1, (k + 1) * (w / nw)]);
      b.color(tint * 0.55);
      for (const kk of [0, nw]) for (let q = 0; q < st; q++) { const A = corner(q, kk), B = corner(q + 1, kk), C: V3 = [B[0], B[1] - 0.75, B[2]], D: V3 = [A[0], A[1] - 0.75, A[2]]; if (kk) b.quad(D, A, B, C); else b.quad(A, D, C, B); b.quad(...(kk ? [A, D, C, B] : [D, A, B, C]) as [V3, V3, V3, V3]); } // tömör oldal a talajig
      b.color(tint);
    };
    if (!lg) ramp(-out, toLeft >= 0 ? 1 : -1);
    if (!rg) ramp(out, toLeft >= 0 ? -1 : 1);
    b.color(1);
    if (seen.size === 1 && !road && (c.tags['crossing:chicane'] === 'yes')) chicane(i, L, hit.s, sh, w, !lg, !rg);
    }
  }
}
/** Nyomcsatorna: ahol az út burkolata a vágányon van, a sínfejek belső oldalán sötét, 55 mm-es vályú fut végig. */
function grooves(i: LayerInput, P: Plan): void {
  const { ox, oy, oh, km0, km1 } = i.chunk, net = i.world.track, b = i.b, e = env(i.world), done = new Set<string>(), st = 0.25;
  for (const c of net.crossings) {
    if (c.km < km0! - 20 || c.km > km1! + 20) continue;
    for (const { line: L, s } of P.near(c.x, c.y, CROSS_REACH + 2)) {
      if (L.kind === 'mav' && L.far > 60) continue; const reach = Math.min(16, (c.roadWidth ?? 3) * 1.6 + 3);
      for (const side of [-1, 1]) for (let k = Math.ceil((s - reach) / st); k * st < s + reach; k++) {
        const key = `${L.i}|${side}|${k}`; if (done.has(key) || k * st < L.s0 || (k + 1) * st > L.s1) continue; done.add(key); const p = L.path.at(k * st), q = L.path.at((k + 1) * st), lat = side * (G2 - 0.0635), mid: [number, number] = [(p.x + q.x) / 2 + Math.sin(p.heading) * lat, (p.y + q.y) / 2 - Math.cos(p.heading) * lat];
        const km = L.key === 'out' ? k * st : (net.out.project(mid[0], mid[1], 90)?.s ?? c.km); if (km < km0! || km >= km1! || e.roads.edge(mid[0], mid[1]) > -0.02 || !e.roads.deck(mid[0], mid[1])) continue;
        b.use('trk_steel', [0, 110], false).hex(0x1b1a18); const g0 = lat - 0.0275, g1 = lat + 0.0275, up = -DROP + 0.005; b.quadUp(at3(p, g0, up, ox, oy, oh), at3(p, g1, up, ox, oy, oh), at3(q, g1, up, ox, oy, oh), at3(q, g0, up, ox, oy, oh));
      }
    }
  }
  b.color(1);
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
