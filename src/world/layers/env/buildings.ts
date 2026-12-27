// Épületek: a típus, alapterület, szintszám és környék szerint hihető tömeg, homlokzat (ablaktengelyenként egy csempe) és tető.
// Magasság és homlokzat az OSM height / building:levels címkéjéből, egyébként becslés (C). Közelről a nyílások valódi mélységet kapnak.
import { ShapeUtils, Vector2 } from 'three';
import type { V3 } from '../../../core/mesh.ts';
import type { LayerInput } from '../../context.ts';
import { hash, rng } from '../../../core/rng.ts';
import { type Building, env, type Env } from './env.ts';
import { inRing, obb, type P2, ringArea, toRing } from './geo.ts';
import { landmarkDetail, LANDMARKS } from './landmarks.ts';
import { type HouseNote, HOUSES } from './houses.ts';
import { planar, tbox, tcyl, tq, tqm } from './tb.ts';
import { TEX, type TexName, uvBase } from './tex.ts';

type Pick = (bay: number, n: number, floor: number, edge: number, len: number) => TexName;
interface Style { levels: number; fh: number; roof: 'gable' | 'hip' | 'flat'; pitch: number; wall: number; roofTex: TexName; roofHex: number; bay: number; pick: Pick; chimney?: boolean; panel?: boolean }
// B: a fülkevideó házsorainak uralkodó színei (fehér, krém, törtfehér; barnásvörös, barna, szürke tetők)
const PLASTER = [0xefe7d4, 0xe6d6b0, 0xf1eee6, 0xeceae2, 0xe6d2b8, 0xd8d4cb, 0xe8dcb2, 0xd9b795, 0xf3ebdc, 0xdfd6c4], TILE = [0x7e4536, 0x733d2f, 0x64382d, 0x5b443a, 0x514d4a, 0x745548, 0x864f3b], PANEL = [0xe9e4d8, 0xe6d6b4, 0xdfe0dc, 0xe8c9a0, 0xd9e0d4], CLAD = [0xd8dadb, 0xb9c2c8, 0xe6e4dd, 0x9fb0bd, 0xc9cfc4];
const num = (v?: string): number => { const q = parseFloat(v ?? ''); return q > 0 ? q : 0; };

function style(B: Building, e: Env, r: () => number): Style {
  const t = B.t, k = t.building, A = B.area, one = <T,>(l: T[]): T => l[Math.floor(r() * l.length)], lv = num(t['building:levels']), H = num(t.height), dense = e.density(B.cx, B.cy) > 14, km = e.world.track.out.project(B.cx, B.cy, 700)?.s ?? 5000;
  const fin = (s: Style): Style => { if (H) { s.levels = Math.max(1, Math.round(H / s.fh)); s.fh = H / s.levels; } else if (lv) s.levels = Math.round(lv); return s; };
  if (k === 'apartments' || k === 'dormitory' || (k === 'residential' && A > 330) || (lv >= 4 && (k === 'yes' || k === 'residential'))) {
    const tall = lv || (km < 1600 || km > 23500 ? (A > 260 ? 10 : 4) : 4), p = one([0, 1, 2]), w = one(PANEL);
    if (tall < 4) return fin({ levels: 3, fh: 2.9, roof: 'gable', pitch: 0.6, wall: one(PLASTER), roofTex: 'tile', roofHex: one(TILE), bay: 3, pick: (i, _n, f) => (f === 0 && i % 5 === 2 ? 'door' : i % 3 === 1 ? 'balcony' : 'win2') });
    // Palotakert OSM-alaprajzán a tagolt falak sok 2–4 m-es szakaszból állnak; a fotókon ezeken is van ablak. Vak csak az 1,85 m alatti kiugró.
    return fin({ levels: tall, fh: 2.8, roof: 'flat', pitch: 0, wall: w, roofTex: 'flatRoof', roofHex: 0xffffff, bay: 3, panel: true, pick: (i, n, f, _e, L) => (L < 1.85 ? 'panelBlank' : L < 13 ? (f === 0 ? (i % 4 === 2 ? 'door' : 'panelSmall') : i % 2 ? 'panelWin' : 'panelSmall') : f === 0 ? (i % 6 === 3 ? 'door' : 'panelSmall') : p === 0 ? (i % 3 === 1 ? 'panelLog' : 'panelWin') : p === 1 ? (i % 4 < 2 ? 'panelWin' : 'panelLog') : i % 5 === 2 ? 'panelSmall' : 'panelWin') });
  }
  if (k === 'industrial' || k === 'warehouse' || k === 'retail' || k === 'supermarket' || k === 'commercial' || k === 'service' || (k === 'yes' && A > 900)) {
    const shop = (k === 'retail' || k === 'commercial' || !!t.shop) && !['garden_centre', 'doityourself', 'trade', 'agrarian', 'car', 'car_repair'].includes(t.shop ?? ''), br = !shop && t.shop !== 'garden_centre' && r() < 0.2, old = br ? 'brickWin' : 'hiWin';
    return fin({ levels: A > 2500 ? 2 : 1, fh: shop ? 4.2 : 5 + r() * 1.5, roof: 'flat', pitch: 0, wall: br ? 0xffffff : one(CLAD), roofTex: 'flatRoof', roofHex: 0xffffff, bay: shop ? 4 : 5, pick: (i, _n, f, ed) => (shop ? (f === 0 && ed % 2 === 0 ? 'shop' : 'clad') : f === 0 && i % 6 === 2 ? 'gate' : br ? old : i % 2 ? old : 'clad') });
  }
  if (['school', 'kindergarten', 'hospital', 'university', 'public', 'office', 'civic', 'fire_station', 'transportation', 'government'].includes(k) || (k === 'yes' && (t.amenity === 'school' || t.amenity === 'clinic'))) { const o = k === 'office' || r() < 0.3, f0 = r() < 0.6; return fin({ levels: k === 'kindergarten' ? 1 : A > 700 ? 3 : 2, fh: 3.3, roof: f0 ? 'flat' : 'hip', pitch: 0.5, wall: one(PLASTER), roofTex: f0 ? 'flatRoof' : 'tile', roofHex: f0 ? 0xffffff : one(TILE), bay: 3, pick: (i, _n, f, ed) => (f === 0 && ed === 0 && i === 2 ? 'door' : o ? 'ribbon' : 'win3') }); }
  if (A < 48 || ['garage', 'garages', 'shed', 'carport', 'container', 'kiosk', 'farm_auxiliary', 'transformer_tower'].includes(k)) { const g = k === 'garage' || k === 'garages' || r() < 0.4, f0 = r() < 0.5; return fin({ levels: 1, fh: 2.5, roof: f0 ? 'flat' : 'gable', pitch: 0.45, wall: r() < 0.25 ? 0xb59a78 : one(PLASTER), roofTex: f0 ? 'flatRoof' : r() < 0.4 ? 'corr' : 'tile', roofHex: f0 ? 0xffffff : one(TILE), bay: g ? 3 : 2.6, pick: (i, _n, _f, ed) => (g && (k === 'garages' ? ed === 0 : ed === 0 && i === 0) ? 'garage' : ed === 1 && i === 0 ? 'door' : ed === 2 && i === 0 ? 'winS' : 'plaster') }); }
  if (A > 270) { const shop = dense && r() < 0.35; return fin({ levels: shop ? 1 : r() < 0.6 ? 2 : 3, fh: shop ? 3.6 : 3, roof: shop ? 'flat' : r() < 0.6 ? 'gable' : 'hip', pitch: 0.7, wall: one(PLASTER), roofTex: shop ? 'flatRoof' : 'tile', roofHex: shop ? 0xffffff : one(TILE), bay: 3.1, pick: (i, _n, f, ed) => (f === 0 && ed === 0 ? (shop ? 'shop' : i === 1 ? 'door' : 'win2') : shop ? 'plaster' : i % 3 === 1 ? 'balcony' : 'win2'), chimney: !shop }); }
  // családi ház
  const old = r() < 0.4, w: TexName[] = old ? ['winOld', 'winShut', 'win2'] : ['win2', 'win3', 'winShut'], main = one(w), gar = !old && r() < 0.3, two = r() < 0.38, q = r(), roofTex: TexName = q < 0.72 ? 'tile' : q < 0.86 ? 'slate' : 'shingle', seed = Math.floor(r() * 997);
  return fin({ levels: two ? 2 : 1, fh: two ? 2.8 : 3.1, roof: r() < 0.56 ? 'gable' : 'hip', pitch: 0.7 + r() * 0.3, wall: one(PLASTER), roofTex, roofHex: roofTex === 'slate' ? 0x9b9a94 : one(TILE), bay: 3.2, chimney: true, pick: (i, n, f, ed) => { const z = hash(seed, i, f, ed) % 100; if (f === 0 && ed === 0 && i === n >> 1) return 'door'; if (gar && f === 0 && ed === 1 && i === 0) return 'garage'; return z < 46 ? main : z < 54 ? 'winS' : z < 62 && f > 0 ? 'balcony' : 'plaster'; } });
}

/** az egyenként azonosított ház (houses.ts) megfigyelt adatai felülírják a becsült stílust */
function noted(s: Style, h?: HouseNote): Style {
  if (!h) return s; const p = s.pick, flat = h.roof === 'flat', o: Style = { ...s, levels: h.lv ?? s.levels, fh: h.fh ?? (s.fh > 3.6 ? 3 : s.fh), roof: h.roof ?? s.roof, pitch: flat ? 0 : h.pitch ?? (s.pitch || 0.75), wall: h.wall ?? s.wall, roofTex: flat ? 'flatRoof' : h.tex ?? (s.roofTex === 'flatRoof' ? 'tile' : h.rh === undefined ? s.roofTex : 'tile'), roofHex: flat ? 0xffffff : h.rh ?? s.roofHex, chimney: flat || h.gf === 'curtain' ? false : s.chimney ?? true, panel: false, bay: Math.min(s.bay, 3.4) };
  o.pick = (i, n, f, ed, L) => { if (f === 0 && h.gf && ed < 3) return i % 4 === 3 && n > 3 ? 'door' : h.gf; const t = p(i, n, f, ed, L); if (h.win) return t === 'door' || t === 'garage' ? t : i % 3 === 2 && h.win !== 'curtain' && h.win !== 'ribbon' ? 'plaster' : h.win; return t === 'clad' || t === 'gate' || t === 'hiWin' || t === 'shop' ? (i % 3 === 1 ? 'plaster' : 'win2') : t; }; return o;
}

export function buildings(inp: LayerInput, skip: (b: Building) => boolean): void {
  const { chunk, world, b } = inp, e = env(world), x0 = chunk.x0!, y0 = chunk.y0!; for (const B of e.buildingsIn(x0, y0, x0 + chunk.size!, y0 + chunk.size!)) if (!skip(B) && B.t.location !== 'underground') one(inp, e, B); b.color(1);
}
function one(inp: LayerInput, e: Env, B: Building): void {
  const { chunk: { ox, oy, oh }, b } = inp, lm = LANDMARKS[B.id];
  let ring = toRing(B.ring); if (ring.length < 3 || B.area < 4) return; if (ringArea(ring.flat()) < 0) ring = ring.reverse(); const r = rng(hash(B.id)), o = obb(ring), fill = B.area / (4 * o.a * o.b || 1);
  const G = ring.map((p) => e.surf(p[0], p[1])), lo = Math.min(...G), base = Math.max(G.reduce((a, v) => a + v, 0) / G.length, Math.max(...G) - 1) + 0.12, P = (x: number, y: number, h: number): V3 => [x - ox, h - oh, -(y - oy)], dt = e.dTrack(B.cx, B.cy) - Math.sqrt(B.area) * 0.7;
  if (B.t.building === 'roof' || B.t.building === 'carport') { b.use('env', [0, 1500], true).color(0.75, 0.78, 0.78); const h = base + (num(B.t.height) || 4.6); slab(ring, B.holes, h - 0.35, h, P, b); for (const s of [-1, 1]) for (const t of [-1, 1]) { const x = o.cx + o.ux * s * (o.a - 0.6) - o.uy * t * (o.b - 0.6), y = o.cy + o.uy * s * (o.a - 0.6) + o.ux * t * (o.b - 0.6); if (inRing(x, y, B.ring)) tcyl(b, 'metal', P(x, y, lo - 0.3), P(x, y, h - 0.3), 0.12, 0.12, 6); } return; }
  const note = HOUSES[B.id], S: Style = lm ? { ...lm.s } : noted(style(B, e, r), note), church = B.t.building === 'church' || (B.t.amenity === 'place_of_worship' && B.area > 90);
  // 4 szint fölött és OSM roof:shape=flat esetén lapos tető (az 1,7 km-es 10 szintes iroda eddig nyereg/konty tetőt kapott)
  if (!church && !note?.roof && (S.levels > 4 || B.t['roof:shape'] === 'flat')) { S.roof = 'flat'; S.pitch = 0; S.roofTex = 'flatRoof'; S.roofHex = 0xffffff; S.chimney = false; }
  const top = base + S.levels * S.fh * (church ? 1.9 : 1), flat = S.roof === 'flat' && !church;
  // falak: az 1. él a leghosszabb
  let k0 = 0, best = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; k0 = i; } });
  const near = dt < 95, draw = (detail: boolean): void => {
    b.use('env', near ? (detail ? [0, 72] : [72, 1e9]) : [0, 1e9], true);
    for (const [R, hole] of [[ring, false], ...B.holes.map((h) => [ringArea(h) > 0 ? toRing(h).reverse() : toRing(h), true])] as [P2[], boolean][]) for (let i = 0; i < R.length; i++) {
      const j = hole ? i : (i + k0) % R.length, p = R[j], q = R[(j + 1) % R.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.12) continue; const n = Math.max(1, Math.round(L / S.bay)), X = (t: number, h: number): V3 => P(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, h);
      b.hex(S.wall); const nx = (q[1] - p[1]) / L, nz = (q[0] - p[0]) / L; // kifelé mutató normális három tengelyben: (nx, 0, nz)
      if (base > lo - 0.3) { b.color(0.72); tqm(b, 'plinth', X(0, lo - 0.5), X(1, lo - 0.5), X(1, base), X(0, base)); b.hex(S.wall); }
      if (L < (S.panel ? 1.15 : 1.7)) { tqm(b, 'plaster', X(0, base), X(1, base), X(1, top), X(0, top)); if (flat) tqm(b, 'plaster', X(0, top), X(1, top), X(1, top + 0.45), X(0, top + 0.45)); continue; }
      const name = (c: number, f: number): TexName => (church ? 'church' : S.pick(c, n, f, i, L)), F = church ? 1 : S.levels, fh = (top - base) / F;
      if (detail) { for (let f = 0; f < F; f++) for (let c = 0; c < n; c++) bay(b, name(c, f), (t, h, d) => { const v = X((c + t) / n, base + (f + h) * fh); return [v[0] - nx * d, v[1], v[2] - nz * d]; }); }
      else for (const [f0, f1] of F > 1 ? [[0, 1], [1, F]] : [[0, 1]]) for (let c = 0; c < n; ) { const t = name(c, f0); let m = c + 1; while (m < n && name(m, f0) === t) m++; tq(b, t, X(c / n, base + f0 * fh), X(m / n, base + f0 * fh), X(m / n, base + f1 * fh), X(c / n, base + f1 * fh), 0, 0, m - c, f1 - f0); c = m; }
      if (flat) { b.color(0.7); tqm(b, 'metal', X(0, top + 0.4), X(1, top + 0.4), X(1, top + 0.5), X(0, top + 0.5)); b.hex(S.wall); tqm(b, S.pick === undefined ? 'plaster' : 'plaster', X(0, top), X(1, top), X(1, top + 0.4), X(0, top + 0.4)); }
    }
  };
  draw(false); if (near) draw(true); if (lm) { landmarkDetail(inp, lm, ring, base, top, P, (x, y) => e.dTrack(x, y)); b.use('env', [0, 1e9], true); }
  b.use('env', [0, 1e9], true);
  if (flat) { b.hex(S.roofHex); cap(ring, B.holes, top + 0.12, S.roofTex, P, b); if (B.area > 160 && S.levels > 3) { b.color(0.8); b.at(o.cx - ox, 0, -(o.cy - oy), () => tbox(b, 'plaster', 0, top - oh, 0, Math.min(6, o.a), 2.8, Math.min(4, o.b)), Math.atan2(o.uy, o.ux)); } return; }
  // nagy vagy belső udvaros tömb: a szárnyak fölött körbefutó tető, nem egyetlen óriási sátor
  if (!church && (B.holes.length || Math.min(o.a, o.b) > 9.5) && ringRoof(b, ring, B.holes, S, top, P)) return;
  const rects = fill > 0.87 || B.holes.length ? [{ u0: -o.a, u1: o.a, v0: -o.b, v1: o.b }] : split(ring, o), W = (u: number, v: number, h: number): V3 => P(o.cx + o.ux * u - o.uy * v, o.cy + o.uy * u + o.ux * v, h), pitch = church ? 1.1 : S.pitch;
  // ha a téglalapok nem fedik az alaprajzot, lapos zárólap is kell, hogy ne legyen lyuk
  if (fill < 0.94) { b.hex(S.roofHex); cap(ring, B.holes, top, 'shingle', P, b); }
  /** széles tömeg fölött laposabb tető: a gerinc legfeljebb 4,6 m magas */
  const slope = (q: Rect) => (church ? pitch : Math.min(pitch, 4.6 / Math.max(1, Math.min(q.u1 - q.u0, q.v1 - q.v0) / 2)));
  const gutter = near && !church && ring.every((p) => e.dTrack(p[0], p[1], 10) > 4.2); // a vágány űrszelvényéhez közeli ház csatornája nem lóghat be
  rects.forEach((q, i) => roof(b, q, S, W, top, i ? rects[0] : null, slope(q), i ? 'gable' : church ? 'gable' : S.roof, gutter ? base : null));
  if (church) { const s = Math.min(3.2, o.b * 0.75), u = -o.a + s, h = top + o.b * pitch + 5; b.hex(S.wall); b.at(W(u, 0, 0)[0], 0, W(u, 0, 0)[2], () => { tbox(b, 'plaster', 0, lo - 0.5 - oh, 0, 2 * s, h - lo + 0.5, 2 * s); b.hex(0x5f7d6c); const y = h - oh, H = 8, c: V3 = [0, y + H, 0], z = s + 0.25; for (const [p, v] of [[[-z, y, z], [z, y, z]], [[z, y, z], [z, y, -z]], [[z, y, -z], [-z, y, -z]], [[-z, y, -z], [-z, y, z]]] as V3[][]) tq(b, 'seam', p, v, c, c, 0, 0, 1, 3); }, Math.atan2(o.uy, o.ux)); }
  else if (S.chimney && dt < 260) { const q = rects[0], long = q.u1 - q.u0 >= q.v1 - q.v0, c = W((q.u0 + q.u1) / 2 + (long ? (r() - 0.5) * (q.u1 - q.u0) * 0.5 : 0.7), (q.v0 + q.v1) / 2 + (long ? 0.7 : (r() - 0.5) * (q.v1 - q.v0) * 0.5), 0), hw = Math.min(q.u1 - q.u0, q.v1 - q.v0) / 2; b.color(0.85).at(c[0], 0, c[2], () => tbox(b, 'brick', 0, top + (hw - 1) * slope(q) - 0.5 - oh, 0, 0.55, 1.9, 0.55), Math.atan2(o.uy, o.ux)); }
}
/** egy homlokzati mező mélyített nyílással; at(t, h, d): 0..1 vízszintes, 0..1 függőleges, d: befelé m */
function bay(b: LayerInput['b'], t: TexName, at: (t: number, h: number, d: number) => V3): void {
  const H = TEX[t].hole; if (!H) { tq(b, t, at(0, 0, 0), at(1, 0, 0), at(1, 1, 0), at(0, 1, 0)); return; } const [x0, y0, x1, y1] = H, d = t === 'panelLog' ? 0.5 : t === 'gate' || t === 'garage' || t === 'door' ? 0.12 : 0.15, [U, V] = uvBase(t), f = (a: number, c: number, e: number, g: number, z: number): void => { if (e - a < 1e-3 || g - c < 1e-3) return; b.quad(at(a, c, z), at(e, c, z), at(e, g, z), at(a, g, z), [U + 1 + a, V + 1 + c, U + 1 + e, V + 1 + g]); };
  f(0, 0, 1, y0, 0); f(0, y1, 1, 1, 0); f(0, y0, x0, y1, 0); f(x1, y0, 1, y1, 0); f(x0, y0, x1, y1, d);
  if (x0 > 0) { tq(b, 'plaster', at(x0, y0, 0), at(x0, y0, d), at(x0, y1, d), at(x0, y1, 0), 0, 0, 0.1, 0.4); tq(b, 'plaster', at(x1, y0, d), at(x1, y0, 0), at(x1, y1, 0), at(x1, y1, d), 0, 0, 0.1, 0.4); } tq(b, 'plaster', at(x0, y1, d), at(x1, y1, d), at(x1, y1, 0), at(x0, y1, 0), 0, 0, 0.6, 0.1); if (y0 > 0) tq(b, 'concrete', at(x0, y0, 0), at(x1, y0, 0), at(x1, y0, d), at(x0, y0, d), 0, 0, 0.4, 0.05);
}
/** A gyűrű befelé (az épület tömege felé) eltolva d-vel; a külső gyűrű óramutatóval ellentétes, az udvaré azzal egyező. */
function inset(R: P2[], d: number): P2[] {
  const n = R.length, N = R.map((p, i) => { const q = R[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
  return R.map((p, i) => { const a = N[(i + n - 1) % n], c = N[i], k = Math.max(0.42, 1 + a[0] * c[0] + a[1] * c[1]); return [p[0] + ((a[0] + c[0]) / k) * d, p[1] + ((a[1] + c[1]) / k) * d] as P2; });
}
function ringRoof(b: LayerInput['b'], ring: P2[], holes: number[][], S: Style, y: number, P: (x: number, y: number, h: number) => V3): boolean {
  const all = [ring, ...holes.map((h) => { const r = toRing(h); return ringArea(h) > 0 ? r.reverse() : r; }).filter((r) => r.length > 2)], A = Math.abs(ringArea(ring.flat())); let d = 6.5, ins: P2[][] = [];
  for (; d > 1.4; d *= 0.72) { ins = all.map((r) => inset(r, d)); const o = ringArea(ins[0].flat()); if (o > 0 && o < A && ins.slice(1).every((r, k) => Math.abs(ringArea(r.flat())) > Math.abs(ringArea(all[k + 1].flat()))) && o - ins.slice(1).reduce((s, r) => s + Math.abs(ringArea(r.flat())), 0) > A * 0.04) break; }
  if (d <= 1.4) return false; const T: TexName = S.roofTex === 'flatRoof' ? 'tile' : S.roofTex, H = d * S.pitch, ov = 0.4; b.hex(S.roofHex);
  all.forEach((r, k) => { const out = inset(r, -ov), n = r.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (Math.hypot(r[j][0] - r[i][0], r[j][1] - r[i][1]) < 0.05) continue; tqm(b, T, P(out[i][0], out[i][1], y - ov * S.pitch), P(out[j][0], out[j][1], y - ov * S.pitch), P(ins[k][j][0], ins[k][j][1], y + H), P(ins[k][i][0], ins[k][i][1], y + H)); } });
  cap(ins[0], ins.slice(1).map((r) => r.flat()), y + H, S.roofTex === 'flatRoof' ? 'flatRoof' : 'seam', P, b); return true;
}
interface Rect { u0: number; u1: number; v0: number; v1: number }
/** derékszögű alaprajz felbontása legfeljebb 4 téglalapra (mohó: mindig a legnagyobb) */
function split(ring: P2[], o: ReturnType<typeof obb>): Rect[] {
  const L = ring.map(([x, y]) => [(x - o.cx) * o.ux + (y - o.cy) * o.uy, -(x - o.cx) * o.uy + (y - o.cy) * o.ux]), uq = (k: number) => L.map((p) => p[k]).sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.6), us = uq(0), vs = uq(1); if (us.length > 11 || vs.length > 11 || us.length < 2 || vs.length < 2) return [{ u0: -o.a, u1: o.a, v0: -o.b, v1: o.b }];
  const f = L.flat(), on = us.slice(1).map((u, i) => vs.slice(1).map((v, j) => inRing((u + us[i]) / 2, (v + vs[j]) / 2, f))), out: Rect[] = [];
  for (let t = 0; t < 4; t++) { let best = 6, r: number[] | null = null; for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) { let mj = vs.length - 1; for (let a = i; a < us.length - 1 && on[a][j]; a++) { let q = j; while (q < mj && on[a][q]) q++; mj = q; const S = (us[a + 1] - us[i]) * (vs[mj] - vs[j]); if (S > best && vs[mj] - vs[j] > 1.6 && us[a + 1] - us[i] > 1.6) { best = S; r = [i, a + 1, j, mj]; } } } if (!r) break; for (let a = r[0]; a < r[1]; a++) for (let c = r[2]; c < r[3]; c++) on[a][c] = false; out.push({ u0: us[r[0]], u1: us[r[1]], v0: vs[r[2]], v1: vs[r[3]] }); }
  return out.length ? out : [{ u0: -o.a, u1: o.a, v0: -o.b, v1: o.b }];
}
/** nyereg- vagy sátortető egy téglalap fölé; main: a főtömeg, amelybe a szárny gerince belefut */
function roof(b: LayerInput['b'], q: Rect, S: Style, W: (u: number, v: number, h: number) => V3, y: number, main: Rect | null, pitch: number, kind: string, /** közeli ház: ereszcsatorna, lefolyó, gerinccserép; az érték a fal alja */ foot: number | null = null): void {
  let { u0, u1, v0, v1 } = q, long = u1 - u0 >= v1 - v0; const ov = 0.4;
  if (main) { const du = u0 >= main.u1 - 0.7 || u1 <= main.u0 + 0.7; long = du; if (du) { if (u0 >= main.u1 - 0.7) u0 -= (v1 - v0) / 2; else u1 += (v1 - v0) / 2; } else if (v0 >= main.v1 - 0.7) v0 -= (u1 - u0) / 2; else v1 += (u1 - u0) / 2; }
  // a: gerincirány, c: arra merőleges; pt(a, c, h)
  const a0 = long ? u0 : v0, a1 = long ? u1 : v1, c0 = long ? v0 : u0, c1 = long ? v1 : u1, m = (c0 + c1) / 2, hw = (c1 - c0) / 2, H = hw * pitch, pt = (a: number, c: number, h: number): V3 => (long ? W(a, c, y + h) : W(c, a, y + h)), e = ov * pitch, T: TexName = S.roofTex === 'flatRoof' ? 'tile' : S.roofTex, sl = Math.hypot(hw + ov, H + e) / TEX[T].h, len = (a1 - a0 + 2 * ov) / TEX[T].w, hip = kind === 'hip' ? Math.min(hw, (a1 - a0) / 2) : 0;
  // körüljárás: felülről nézve óramutatóval ellentétes legyen mindkét tengelyállásnál
  const quad = (A: V3, C: V3, D: V3, E: V3, n: number) => (long ? tq(b, T, A, C, D, E, 0, 0, n, sl) : tq(b, T, C, A, E, D, 0, 0, n, sl));
  b.hex(S.roofHex); const E0 = a0 - ov, E1 = a1 + ov, r0 = a0 + (hip ? hip : -ov), r1 = a1 - (hip ? hip : -ov);
  quad(pt(E0, c0 - ov, -e), pt(E1, c0 - ov, -e), pt(r1, m, H), pt(r0, m, H), len); quad(pt(E1, c1 + ov, -e), pt(E0, c1 + ov, -e), pt(r0, m, H), pt(r1, m, H), len);
  if (hip) { const n = (2 * hw + 2 * ov) / TEX[T].w; quad(pt(E1, c0 - ov, -e), pt(E1, c1 + ov, -e), pt(r1, m, H), pt(r1, m, H), n); quad(pt(E0, c1 + ov, -e), pt(E0, c0 - ov, -e), pt(r0, m, H), pt(r0, m, H), n); }
  else { b.hex(S.wall); for (const [a, s] of [[a0, 1], [a1, -1]] as const) { const A = pt(a, s > 0 ? c1 : c0, 0), C = pt(a, s > 0 ? c0 : c1, 0), D = pt(a, m, H), w = (2 * hw) / 3; if (long) tq(b, 'plaster', A, C, D, D, 0, 0, w, H / 2.9); else tq(b, 'plaster', C, A, D, D, 0, 0, w, H / 2.9); } }
  // ereszalj: a túlnyúlás alsó lapja
  b.color(0.62); const under = (A: V3, C: V3, D: V3, E: V3) => (long ? tqm(b, 'wood', A, C, D, E) : tqm(b, 'wood', C, A, E, D)); under(pt(E1, c0 - ov, -e), pt(E0, c0 - ov, -e), pt(E0, c0, 0), pt(E1, c0, 0)); under(pt(E0, c1 + ov, -e), pt(E1, c1 + ov, -e), pt(E1, c1, 0), pt(E0, c1, 0));
  if (foot !== null) {
    b.use('env', [0, 80], false); const g = 0.05, low = -e - 0.015; b.color(0.5, 0.47, 0.44);
    for (const c of [c0 - ov - g, c1 + ov + g]) { tcyl(b, 'metal', pt(E0, c, low), pt(E1, c, low), 0.062, 0.062, 6); const w = c < m ? c0 - 0.06 : c1 + 0.06, a = a1 - 0.12; tcyl(b, 'metal', pt(a, c, low - 0.03), pt(a, w, low - 0.42), 0.042, 0.042, 5); tcyl(b, 'metal', pt(a, w, low - 0.42), pt(a, w, foot - y + 0.1), 0.042, 0.042, 5); }
    if (hip) for (const a of [E0 - g, E1 + g]) tcyl(b, 'metal', pt(a, c0 - ov, low), pt(a, c1 + ov, low), 0.062, 0.062, 6);
    if (T === 'tile' || T === 'slate' || T === 'shingle') { b.hex(S.roofHex); if (r1 - r0 > 0.3) tcyl(b, T, pt(r0, m, H - 0.02), pt(r1, m, H - 0.02), 0.11, 0.11, 6); if (hip) for (const [a, r] of [[E0, r0], [E1, r1]] as const) for (const c of [c0 - ov, c1 + ov]) tcyl(b, T, pt(a, c, -e), pt(r, m, H - 0.02), 0.09, 0.09, 5); }
    b.use('env', [0, 1e9], true);
  }
}
function cap(ring: P2[], holes: number[][], h: number, t: TexName, P: (x: number, y: number, h: number) => V3, b: LayerInput['b'], down = false): void {
  const hs = holes.map(toRing).filter((q) => q.length > 2), all = [ring, ...hs].flat(), tr = ShapeUtils.triangulateShape(ring.map((p) => new Vector2(p[0], p[1])), hs.map((q) => q.map((p) => new Vector2(p[0], p[1]))));
  for (const T of tr) { const q = T.map((i) => all[i]), v = q.map((p) => P(p[0], p[1], h)), uv = planar(t, v.map((p) => p[0]), v.map((p) => p[2])), a = v.map((p, i) => b.vert(p, [0, down ? -1 : 1, 0], uv[i][0], uv[i][1])); if (ringArea(q.flat()) > 0 !== down) b.idx(a[0], a[1], a[2]); else b.idx(a[0], a[2], a[1]); }
}
function slab(ring: P2[], holes: number[][], h0: number, h1: number, P: (x: number, y: number, h: number) => V3, b: LayerInput['b']): void { cap(ring, holes, h1, 'seam', P, b); cap(ring, holes, h0, 'metal', P, b, true); ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.05) tqm(b, 'metal', P(p[0], p[1], h0), P(q[0], q[1], h0), P(q[0], q[1], h1), P(p[0], p[1], h1)); }); }
