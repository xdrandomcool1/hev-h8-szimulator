// Síkgeometriai segédek a környezeti rétegekhez (világkoordináta: x kelet, y észak).
export type P2 = [number, number];
export const inRing = (x: number, y: number, p: ArrayLike<number>): boolean => { let c = false; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) { const yi = p[i + 1], yj = p[j + 1]; if (yi > y !== yj > y && x < ((p[j] - p[i]) * (y - yi)) / (yj - yi) + p[i]) c = !c; } return c; };
export const ringArea = (p: ArrayLike<number>): number => { let a = 0; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return a / 2; };
/** távolság egy töröttvonaltól */
export const lineDist = (x: number, y: number, p: ArrayLike<number>): number => { let m = Infinity; for (let i = 0; i < p.length - 2; i += 2) { const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (y - p[i + 1]) * dy) / (dx * dx + dy * dy || 1))), d = (x - p[i] - dx * t) ** 2 + (y - p[i + 1] - dy * t) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
/** egyszerű egyenletes rács bármilyen elemhez */
export class Grid<T> {
  private m = new Map<number, T[]>(); readonly s: number;
  constructor(size: number) { this.s = size; }
  private k(i: number, j: number): number { return (i + 4096) * 16384 + j + 4096; }
  add(o: T, x0: number, y0: number, x1: number, y1: number): void { const s = this.s; for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++) for (let j = Math.floor(y0 / s); j <= Math.floor(y1 / s); j++) { const k = this.k(i, j), l = this.m.get(k); if (l) l.push(o); else this.m.set(k, [o]); } }
  at(x: number, y: number): T[] { return this.m.get(this.k(Math.floor(x / this.s), Math.floor(y / this.s))) ?? NONE as T[]; }
  /** ismétlés nélkül egy téglalapban */
  in(x0: number, y0: number, x1: number, y1: number): T[] { const o = new Set<T>(), s = this.s; for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++) for (let j = Math.floor(y0 / s); j <= Math.floor(y1 / s); j++) for (const q of this.m.get(this.k(i, j)) ?? []) o.add(q); return [...o]; }
}
const NONE: unknown[] = [];
/** Sokszög vágása tengelypárhuzamos téglalapra (Sutherland–Hodgman) */
export function clipRect(r: P2[], x0: number, y0: number, x1: number, y1: number): P2[] {
  for (const [ax, v, s] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]] as [0 | 1, number, number][]) {
    if (!r.length) return r; const o: P2[] = [];
    for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], da = (a[ax] - v) * s, db = (b[ax] - v) * s; if (da >= 0) o.push(a); if (da >= 0 !== db >= 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
    r = o;
  }
  return r;
}
export const toRing = (p: number[]): P2[] => { const o: P2[] = []; for (let i = 0; i < p.length; i += 2) { const l = o[o.length - 1]; if (!l || Math.hypot(l[0] - p[i], l[1] - p[i + 1]) > 0.05) o.push([p[i], p[i + 1]]); } if (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 0.05) o.pop(); return o; };
/** legkisebb területű befoglaló téglalap: közép, hosszú tengely egységvektora, félhossz, félszélesség */
export function obb(r: P2[]): { cx: number; cy: number; ux: number; uy: number; a: number; b: number } {
  let best = Infinity, res = { cx: 0, cy: 0, ux: 1, uy: 0, a: 0, b: 0 };
  for (let i = 0; i < r.length; i++) {
    const q = r[(i + 1) % r.length], L = Math.hypot(q[0] - r[i][0], q[1] - r[i][1]); if (L < 0.3) continue; const ux = (q[0] - r[i][0]) / L, uy = (q[1] - r[i][1]) / L;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const [x, y] of r) { const a = x * ux + y * uy, b = -x * uy + y * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const S = (a1 - a0) * (b1 - b0); if (S < best - 1e-3) { best = S; const a = (a0 + a1) / 2, b = (b0 + b1) / 2, cx = a * ux - b * uy, cy = a * uy + b * ux, A = (a1 - a0) / 2, B = (b1 - b0) / 2; res = A >= B ? { cx, cy, ux, uy, a: A, b: B } : { cx, cy, ux: -uy, uy: ux, a: B, b: A }; }
  }
  return res;
}
