// Terepmagasság: EGYETLEN forrás minden réteg számára. A terep igazodik a pályához, nem fordítva.
//
// 1. A 25 m-es FELSZÍNmodellből talajszint-becslés: morfológiai nyitás (±50 m, a fák és házak kiesnek, a lejtő megmarad), majd simítás.
// 2. A pályához igazítás: a vonal mentén mért eltérést (felszínmodell-hiba) a vágánytól 60 m-ig teljesen, 250 m-ig fogyóan levonjuk.
//    A térképen jelölt bevágásnál a természetes terep a pálya felett, töltésnél alatta marad.
// 3. Keresztszelvény a vágányok közelében: sík alépítmény, 1:1,5 hajlású rézsű a természetes terepig; a hidak alatt a terep leereszkedik.
//    Ezt 1 m-es rácson számoljuk, 64 m-es csempékben, igény szerint (gyorsítótár). Minden szálon ugyanaz az eredmény.
import type { TrackNetwork } from '../core/track.ts';
import { clamp, smooth } from '../core/coords.ts';

export interface DemMeta { x0: number; y0: number; step: number; nx: number; ny: number }

/** alépítménykorona a sínkorona alatt (m), sík félszélesség a vágánytengelytől, rézsű (vízszintes/függőleges) */
export const FORMATION = 0.75, FORMATION_W = 3.4, SLOPE = 1.5;
const TILE = 64, REACH = 52, SEG = 8;
interface Seg { x: number; y: number; dx: number; dy: number; l2: number; /** alépítmény magassága a két végen */ f0: number; f1: number; /** híd alatti szabad mélység, 0 = nem híd */ depth: number }

/** A sínkorona és a híd alatti terep (út, patak) szintkülönbsége a híd hosszából (C: becslés; 23 m → 5,5 m, 40 m felett 6,6 m). */
export const bridgeDepth = (len: number): number => clamp(len * 0.24, 1.8, 6.6);

export class Ground {
  private nat: Float32Array; readonly meta: DemMeta; private net: TrackNetwork;
  private segs: Seg[] = []; private idx = new Map<number, number[]>(); private tiles = new Map<number, Float32Array>();
  constructor(meta: DemMeta, raw: Uint16Array, net: TrackNetwork) {
    this.meta = meta; this.net = net;
    this.nat = this.blur(this.open(Float32Array.from(raw, (q) => q / 100), 2));
    this.fit(); this.collect();
  }

  // --- 1. talajszint ---
  private open(v: Float32Array, r: number): Float32Array {
    const { nx, ny } = this.meta, pass = (a: Float32Array, horiz: boolean, min: boolean): Float32Array => {
      const o = new Float32Array(a.length), st = horiz ? 1 : nx, n = horiz ? nx : ny;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i, c = horiz ? i : j, lo = Math.max(-r, -c), hi = Math.min(r, n - 1 - c); let m = a[k];
        for (let q = lo; q <= hi; q++) { const w = a[k + q * st]; if (min ? w < m : w > m) m = w; }
        o[k] = m;
      }
      return o;
    };
    return pass(pass(pass(pass(v, true, true), false, true), true, false), false, false);
  }
  private blur(v: Float32Array): Float32Array {
    const { nx, ny } = this.meta;
    for (const horiz of [true, false]) {
      const o = new Float32Array(v.length), st = horiz ? 1 : nx, n = horiz ? nx : ny;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i, c = horiz ? i : j; let a = 0, w = 0;
        for (let q = -2; q <= 2; q++) { if (c + q < 0 || c + q >= n) continue; const g = 3 - Math.abs(q); a += v[k + q * st] * g; w += g; }
        o[k] = a / w;
      }
      v = o;
    }
    return v;
  }
  // --- 2. igazítás a pályához ---
  private fit(): void {
    const t = this.net.out, n = Math.ceil(t.length / 10) + 1, d = new Float64Array(n), ok = new Uint8Array(n).fill(1);
    for (let i = 0; i < n; i++) { const p = t.at(Math.min(t.length, i * 10)); d[i] = p.h - 0.3 - this.raw(p.x, p.y); }
    for (const s of t.data.structures) for (let i = Math.max(0, Math.floor((s.s0 - 20) / 10)); i <= Math.min(n - 1, Math.ceil((s.s1 + 20) / 10)); i++) {
      if (s.kind === 'bridge') { if (s.s1 - s.s0 > 12) ok[i] = 0; } else if (i * 10 > s.s0 && i * 10 < s.s1) { ok[i] = 2; d[i] += s.kind === 'cutting' ? 2 : -2; }
    }
    for (let i = 0; i < n; i++) if (!ok[i]) { let a = i, b = i; while (a > 0 && !ok[a]) a--; while (b < n - 1 && !ok[b]) b++; const u = b > a ? (i - a) / (b - a) : 0; d[i] = (ok[a] ? d[a] : d[b]) * (1 - u) + (ok[b] ? d[b] : d[a]) * u; }
    const sm = new Float64Array(n); for (let i = 0; i < n; i++) { let a = 0, w = 0; for (let q = -3; q <= 3; q++) { const k = i + q; if (k < 0 || k >= n) continue; const g = 4 - Math.abs(q); a += d[k] * g; w += g; } sm[i] = a / w; }
    // a rácspontok a vonal 250 m-es sávjában
    const { x0, y0, step, nx, ny } = this.meta, done = new Uint8Array(nx * ny), R = 11;
    for (let s = 0; s <= t.length; s += 100) {
      const p = t.at(s), ci = Math.round((p.x - x0) / step), cj = Math.round((p.y - y0) / step);
      for (let j = Math.max(0, cj - R - 1); j <= Math.min(ny - 1, cj + R + 1); j++) for (let i = Math.max(0, ci - R - 1); i <= Math.min(nx - 1, ci + R + 1); i++) {
        const k = j * nx + i; if (done[k]) continue; done[k] = 1;
        const q = t.project(x0 + i * step, y0 + j * step, 250); if (!q) continue;
        const f = q.s / 10, a = Math.min(n - 2, Math.floor(f)); this.nat[k] += (sm[a] + (sm[a + 1] - sm[a]) * (f - a)) * smooth(250, 60, q.dist);
      }
    }
  }
  /** természetes terep a pályatest keresztszelvénye nélkül (kvadratikus B-spline, törésmentes) */
  raw(x: number, y: number): number {
    const { x0, y0, step, nx, ny } = this.meta, d = this.nat;
    const fx = clamp((x - x0) / step, 1, nx - 2.001), fy = clamp((y - y0) / step, 1, ny - 2.001), i = Math.round(fx), j = Math.round(fy), u = fx - i, v = fy - j;
    const a0 = 0.5 * (0.5 - u) * (0.5 - u), a1 = 0.75 - u * u, a2 = 0.5 * (0.5 + u) * (0.5 + u), k = j * nx + i, r = (q: number) => a0 * d[q - 1] + a1 * d[q] + a2 * d[q + 1];
    return 0.5 * (0.5 - v) * (0.5 - v) * r(k - nx) + (0.75 - v * v) * r(k) + 0.5 * (0.5 + v) * (0.5 + v) * r(k + nx);
  }

  // --- 3. pályatest ---
  private collect(): void {
    const add = (x0: number, y0: number, x1: number, y1: number, h0: number, h1: number, depth: number) => {
      const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy; if (l2 < 1e-4) return;
      const n = this.segs.push({ x: x0, y: y0, dx, dy, l2, f0: h0 - FORMATION, f1: h1 - FORMATION, depth }) - 1;
      for (let i = Math.floor((Math.min(x0, x1) - REACH) / TILE); i <= Math.floor((Math.max(x0, x1) + REACH) / TILE); i++) for (let j = Math.floor((Math.min(y0, y1) - REACH) / TILE); j <= Math.floor((Math.max(y0, y1) + REACH) / TILE); j++) { const k = this.key(i, j), l = this.idx.get(k); if (l) l.push(n); else this.idx.set(k, [n]); }
    };
    for (const t of [this.net.out, this.net.in]) {
      const cut = new Set<number>([0, t.length]); for (let s = SEG; s < t.length; s += SEG) cut.add(s);
      const br = t.data.structures.filter((q) => q.kind === 'bridge'); for (const b of br) { cut.add(b.s0); cut.add(b.s1); }
      const S = [...cut].sort((a, b) => a - b); let p = t.at(-30); let q = t.at(0); add(p.x, p.y, q.x, q.y, q.h, q.h, 0); p = q;
      for (let i = 1; i < S.length; i++) { q = t.at(S[i]); const m = (S[i] + S[i - 1]) / 2, b = br.find((w) => m > w.s0 && m < w.s1); add(p.x, p.y, q.x, q.y, p.h, q.h, b ? bridgeDepth(b.s1 - b.s0) : 0); p = q; }
      q = t.at(t.length + 30); add(p.x, p.y, q.x, q.y, p.h, p.h, 0);
    }
    for (const a of this.net.aux) for (let i = 0, k = 0; i < a.x.length - 1; i = k) { k = i + 1; let l = Math.hypot(a.x[k] - a.x[i], a.y[k] - a.y[i]); while (k < a.x.length - 1 && l < SEG) { l += Math.hypot(a.x[k + 1] - a.x[k], a.y[k + 1] - a.y[k]); k++; } add(a.x[i], a.y[i], a.x[k], a.y[k], a.h[i], a.h[k], 0); }
  }
  private key(i: number, j: number): number { return (i + 4096) * 16384 + j + 4096; }
  private tile(k: number, ti: number, tj: number, list: number[]): Float32Array {
    const N = TILE + 1, o = new Float32Array(N * N), S = list.map((i) => this.segs[i]);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ti * TILE + i, y = tj * TILE + j; let L = -1e9, U = 1e9, V = 1e9, a = 0, w = 0;
      for (const s of S) {
        const px = x - s.x, py = y - s.y, tr = (px * s.dx + py * s.dy) / s.l2, t = tr < 0 ? 0 : tr > 1 ? 1 : tr, ex = px - s.dx * t, ey = py - s.dy * t, d2 = ex * ex + ey * ey;
        if (d2 > REACH * REACH) continue;
        const d = Math.sqrt(d2), f = s.f0 + (s.f1 - s.f0) * t;
        if (s.depth) { if (tr > 0 && tr < 1) V = Math.min(V, f + FORMATION - s.depth + Math.max(0, d - 7) * 0.12); continue; }
        if (d < FORMATION_W) { const g = 1 / (0.05 + d2); a += f * g; w += g; continue; }
        const e = (d - FORMATION_W) / SLOPE + Math.max(0, d - 30); if (f - e > L) L = f - e; if (f + e < U) U = f + e;
      }
      let h: number; if (w) h = a / w; else { h = this.raw(x, y); h = L > U ? (L + U) / 2 : h < L ? L : h > U ? U : h; }
      o[j * N + i] = h > V ? V : h;
    }
    this.tiles.set(k, o); return o;
  }
  /** a kész terepfelszín magassága (m Bf.) */
  heightAt(x: number, y: number): number {
    const ti = Math.floor(x / TILE), tj = Math.floor(y / TILE), k = this.key(ti, tj); let t = this.tiles.get(k);
    if (!t) { const l = this.idx.get(k); if (!l) return this.raw(x, y); t = this.tile(k, ti, tj, l); }
    const fx = x - ti * TILE, fy = y - tj * TILE, i = Math.min(TILE - 1, Math.floor(fx)), j = Math.min(TILE - 1, Math.floor(fy)), u = fx - i, v = fy - j, q = j * (TILE + 1) + i;
    return (t[q] * (1 - u) + t[q + 1] * u) * (1 - v) + (t[q + TILE + 1] * (1 - u) + t[q + TILE + 2] * u) * v;
  }
  normalAt(x: number, y: number, e = 1): [number, number, number] {
    const dx = this.heightAt(x + e, y) - this.heightAt(x - e, y), dy = this.heightAt(x, y + e) - this.heightAt(x, y - e);
    const l = Math.hypot(dx, dy, 2 * e);
    return [-dx / l, (2 * e) / l, dy / l];
  }
}
