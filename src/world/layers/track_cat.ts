// Felsővezeték 1100 V DC. Fotók alapján (B): zöld, két U-acélból hevederlemezekkel összefogott középoszlop, két oldalra nyúló cső-kar,
// a kar fölött szigetelőn a hosszlánc, alatta oldaltartóval a munkavezeték; az oszlopcsúcson keresztkaron tápvezetékek.
// Állomásokon rácsos keretállás. Oszlopköz: OSM, ahol van, másutt ívfüggő, legfeljebb 50 m (C).
import type { LayerInput } from '../context.ts';
import type { MeshBuilder, V3 } from '../../core/mesh.ts';
import type { Range } from '../../core/types.ts';
import { hash } from '../../core/rng.ts';
import { at3, type Attach, type Plan, type Support } from './track_plan.ts';
import { frameAt } from './track.ts';

const NEAR: Range = [0, 240], FAR: Range = [240, 1700], GREEN = 0x2f5b40, DARK = 0x33453b, SYS = 0.75;
/** az oszlopok színe szakaszonként (B, fülkevideó): a Kerepes–Mogyoród közti rozsdabarna, Mogyoród–Gödöllő sötétbarna, a többi zöld */
const mastColor = (km: number, portal: boolean, v: number): number => (portal ? (v ? GREEN : DARK) : (km > 6780 && km < 7180) || (km > 11990 && km < 16840) ? (v ? 0x67422d : 0x523829) : km > 17130 && km < 22120 ? (v > 1 ? 0x4b382d : 0x5a4030) : v === 0 ? DARK : GREEN);
const insulator = (b: MeshBuilder, x: number, y: number, z: number, h = 0.17): void => { b.hex(0x3a2a22).cyl([x, y, z], [x, y + h * 0.45, z], 0.055, 0.075, 6, false).cyl([x, y + h * 0.45, z], [x, y + h, z], 0.075, 0.03, 6); };
/** két U-szelvény hevederlemezekkel; a lemezek közti nyílások a vágány irányából látszanak */
function batten(b: MeshBuilder, x: number, y0: number, y1: number, w: number, d: number, col: number): void {
  b.hex(col); for (const s of [-1, 1]) b.box(x + s * (w / 2 - 0.03), y0, 0, 0.06, y1 - y0, d, 'tb');
  const n = Math.round((y1 - y0) / 0.62); for (let k = 0; k <= n; k++) { const y = y0 + ((y1 - y0 - 0.14) * k) / n; for (const s of [-1, 1]) b.box(x, y, s * (d / 2), w - 0.04, 0.14, 0.012, 'ew'); }
}
function foot(b: MeshBuilder, x: number, g: number, top: number, w = 0.62): void { b.use('trk_conc', [0, 600], false).color(0.85).box(x, Math.min(g - 0.3, top - 0.35), 0, w, top - Math.min(g - 0.3, top - 0.35), w, 'b'); }
/** a karok és a szigetelők egy vágányhoz; lat a vágánytengely, dh a sínkorona eltérése a kerethez képest */
function hang(b: MeshBuilder, lat: number, st: number, hc: number, dh: number, armY: number, side: number, fine: boolean): void {
  if (!fine) return; const x = lat + st, y = hc + dh, ym = y + SYS;
  insulator(b, x, armY + 0.05, 0, Math.max(0.12, ym - armY - 0.07)); b.hex(0x4c5550).box(x, ym - 0.03, 0, 0.05, 0.05, 0.14);
  // oldaltartó: a karról lelógó szigetelőtől ívelt cső a munkavezetékig
  const x0 = x + side * 1.05; b.hex(0x3a2a22).cyl([x0, armY - 0.24, 0], [x0, armY - 0.03, 0], 0.045, 0.055, 6); b.hex(0x59635d).tube([[x0, armY - 0.2, 0], [x0 - side * 0.25, armY - 0.2, 0], [x0 - side * 0.85, y + 0.13, 0], [x, y + 0.02, 0]], 0.014, 4, false);
}

function support(i: LayerInput, P: Plan, S: Support): void {
  const { ox, oy, oh } = i.chunk, net = i.world.track, L = P.lines[S.line], p = L.path.at(S.s), hc = net.contactHeight(S.km), b = i.b, side = (x: number, y: number) => i.world.ground.heightAt(x, y) - p.h, G = (lat: number) => side(p.x + Math.sin(p.heading) * lat, p.y - Math.cos(p.heading) * lat);
  if (!S.masts.length) return; const col = mastColor(S.km, S.type === 'portal', hash(S.line, Math.round(S.s)) % 5), maxH = Math.max(0, ...S.arms.map((a) => a.dh)), armY = hc + maxH + 0.36, top = armY + (S.feeders ? 1.45 : 0.35);
  b.with(frameAt({ ...p, cant: 0, grade: 0 }, 0, 0, ox, oy, oh), () => {
    for (const range of [NEAR, FAR]) {
      const fine = range === NEAR; b.use('trk_steel', range, true); const steel = () => b.use('trk_steel', range, true);
      if (S.type === 'portal') {
        const [a, z] = S.masts, y0 = hc + maxH + 0.28, y1 = y0 + 0.48;
        S.masts.forEach((m, k) => { const g = G(m), hi = k === 0 && S.feeders ? y1 + 0.95 : y1 + 0.12; steel(); if (fine) { batten(b, m, Math.max(g, -1.2), hi, 0.34, 0.24, col); foot(b, m, g, Math.max(g, -1.2) + 0.14); steel(); } else b.hex(col).box(m, g, 0, 0.26, hi - g, 0.2, 'b'); });
        b.hex(col); if (fine) { for (const y of [y0, y1]) for (const s of [-1, 1]) b.box((a + z) / 2, y, s * 0.12, z - a, 0.055, 0.04); const n = Math.max(4, Math.round((z - a) / 0.48)); for (let k = 0; k < n; k++) { const x0 = a + ((z - a) * k) / n, x1 = a + ((z - a) * (k + 1)) / n, up = k % 2 ? 1 : -1, ya = up > 0 ? y1 : y0, yb = up > 0 ? y0 : y1; for (const s of [-1, 1]) b.quad([x0, ya, s * 0.125], [x0 + 0.05, ya, s * 0.125], [x1 + 0.05, yb + 0.03, s * 0.125], [x1, yb + 0.03, s * 0.125]).quad([x0 + 0.05, ya, s * 0.125], [x0, ya, s * 0.125], [x1, yb + 0.03, s * 0.125], [x1 + 0.05, yb + 0.03, s * 0.125]); } } else b.box((a + z) / 2, y0, 0, z - a, 0.5, 0.05).box((a + z) / 2, y1 - 0.03, 0, z - a, 0.08, 0.24);
        for (const q of S.arms) { if (!fine) continue; steel(); hang(b, q.lat, q.st, hc, q.dh, y0, q.st > 0 ? -1 : 1, true); if (hc + q.dh + SYS < y1) { b.hex(col).box(q.lat + q.st, y0, 0, 0.06, 0.5, 0.06); } }
        if (S.feeders) feederArm(b, a, y1 + 0.85, fine);
        return;
      }
      const m = S.masts[0], g = G(m); steel();
      if (S.style === 'slim') { b.hex(0x4d6a55).box(m, Math.max(g, -1.6), 0, 0.2, top - Math.max(g, -1.6), 0.2, 'b'); }
      else if (fine) { batten(b, m, Math.max(g, -1.2), top, 0.3, 0.2, col); foot(b, m, g, Math.max(g, -1.2) + 0.12); steel(); } else b.hex(col).box(m, g, 0, 0.24, top - g, 0.16, 'b');
      // karok
      const l = Math.min(m, ...S.arms.map((q) => q.lat - 1.05)), r = Math.max(m, ...S.arms.map((q) => q.lat + 1.05)); b.hex(col);
      if (fine) b.cyl([l, armY, -0.13], [r, armY, -0.13], 0.045, 0.045, 8); else b.box((l + r) / 2, armY - 0.045, -0.13, r - l, 0.09, 0.09);
      if (fine) { b.hex(0x4c5550); for (const e of [l + 0.75, r - 0.75]) if (Math.abs(e - m) > 1.2) b.tube([[m, top - 0.25, -0.13], [e, armY + 0.03, -0.13]], 0.012, 4, false); for (const q of S.arms) b.at(0, 0, -0.13, () => hang(b, q.lat, q.st, hc, q.dh, armY, q.lat > m ? -1 : 1, true)); }
      if (S.feeders) feederArm(b, m, top - 0.12, fine);
    }
  });
  b.color(1);
}
const FEED = [-0.52, -0.3, 0.3, 0.52];
function feederArm(b: MeshBuilder, x: number, y: number, fine: boolean): void { b.hex(0x47534c).box(x, y, 0, 1.2, 0.06, 0.08); if (fine) for (const f of FEED) insulator(b, x + f, y + 0.06, 0, 0.15); }

export function buildCatenary(i: LayerInput, P: Plan): void {
  const { ox, oy, oh, km0, km1 } = i.chunk, net = i.world.track, b = i.b, end = net.out.length, own = (km: number) => { const k = Math.min(end - 1, Math.max(0, km)); return k >= km0! && k < km1!; };
  for (const S of P.supports) if (own(S.km)) support(i, P, S);
  const W: Range = [0, 420], F: Range = [420, 1500], tube = (pts: V3[], r: Range, seg = 3) => b.use('trk_wire', r, false).color(1).tube(pts, 0.0065, seg, false);
  const wires = (line: number, A: Attach, B: Attach | null, tail = 0) => {
    const L = P.lines[line], pa = L.path.at(A.s), pb = B ? L.path.at(B.s) : L.path.at(A.s + tail), kmB = B ? B.km : (L.key === 'out' ? A.s + tail : L.key === 'in' ? net.toKm('in', A.s + tail) : A.km), ha = net.contactHeight(A.km), hb = net.contactHeight(kmB), len = Math.hypot(pb.x - pa.x, pb.y - pa.y); if (len < 1 || len > 90) return;
    const u = at3({ ...pa, cant: 0 }, A.lat, ha, ox, oy, oh), v = at3({ ...pb, cant: 0 }, B ? B.lat : 0, hb, ox, oy, oh), sag = Math.min(SYS - 0.2, 0.52 * (len / 50) ** 2), P3 = (t: number, up: number): V3 => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t + up, u[2] + (v[2] - u[2]) * t], M = (t: number) => SYS - 4 * sag * t * (1 - t), n = Math.max(4, Math.round(len / 5));
    if (!B) {
      // horgony: a munkavezeték contactHeight-en a végponti oszlopig fut, onnan a tartóra köt
      const mast = P.supports.find((q) => q.line === line && Math.abs(q.s - (A.s + tail)) < 8 && q.masts.length);
      const hookP = mast ? L.path.at(mast.s) : pb, hook = mast ? at3({ ...hookP, cant: 0 }, mast.masts[0], net.contactHeight(mast.km) + 0.12, ox, oy, oh) : v;
      tube([u, v], [0, 600]); tube([P3(0, SYS), P3(1, SYS * 0.4)], [0, 600]);
      if (mast) { tube([v, hook], [0, 600]); tube([P3(1, SYS * 0.4), hook], [0, 600]); }
      return;
    }
    tube([u, v], [0, 1500]); tube(Array.from({ length: n + 1 }, (_, k) => P3(k / n, M(k / n))), W); tube(Array.from({ length: 4 }, (_, k) => P3(k / 3, M(k / 3))), F);
    // függesztők: V alakú pár (fotó: Sashalom, Cinkota)
    const nd = Math.max(2, Math.round(len / 6.5)); for (let k = 0; k < nd; k++) { const t = (k + 0.5) / nd, dt = 0.32 / len; for (const s of [-1, 1]) tube([P3(t, 0), P3(t + s * dt, M(t + s * dt))], [0, 110]); }
  };
  for (const [line, l] of P.attach) {
    const L = P.lines[line], shed = L.data?.shed ?? [], inShed = (s: number) => shed.some(([a, z]) => s > a && s < z);
    for (let k = 0; k < l.length; k++) {
      if (!own(l[k].km)) continue;
      if (k + 1 < l.length) { const m = (l[k].s + l[k + 1].s) / 2; if (l[k + 1].s - l[k].s < 80 && !shed.some(([a, z]) => m > a && m < z)) wires(line, l[k], l[k + 1]); }
      else if (L.s1 - l[k].s > 0.9 && !inShed((l[k].s + L.s1) / 2)) wires(line, l[k], null, Math.min(18, L.s1 - l[k].s - 0.4));
      if (k === 0 && l[k].s - L.s0 > 0.9 && !inShed((L.s0 + l[k].s) / 2)) wires(line, l[k], null, -Math.min(18, l[k].s - L.s0 - 0.4));
    }
  }
  // tápvezetékek az oszlopcsúcsokon
  const T = P.supports.filter((q) => q.feeders && q.masts.length && q.line === 0).sort((a, z) => a.km - z.km), topOf = (S: Support) => { const hc = net.contactHeight(S.km), mx = Math.max(0, ...S.arms.map((a) => a.dh)); return S.type === 'portal' ? hc + mx + 1.76 : hc + mx + 1.9; };
  T.forEach((S, k) => { const E = T[k + 1]; if (!E || !own(S.km) || E.km - S.km > 80 || E.km - S.km < 4) return; const a = net.out.at(S.s), z = net.out.at(E.s), len = E.km - S.km, sag = 0.75 * (len / 50) ** 2; for (const f of FEED) { const u = at3({ ...a, cant: 0 }, S.masts[0] + f, topOf(S), ox, oy, oh), v = at3({ ...z, cant: 0 }, E.masts[0] + f, topOf(E), ox, oy, oh), mk = (n: number) => Array.from({ length: n + 1 }, (_, q): V3 => { const t = q / n; return [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t - 4 * sag * t * (1 - t), u[2] + (v[2] - u[2]) * t]; }); tube(mk(8), W); tube(mk(4), F); } });
  b.color(1);
}
