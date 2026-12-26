// Közös rajzoló a környezet textúráihoz: ismételhető zaj, réteg (szín + magasság + érdesség), normáltérkép.
import { rng } from '../../src/core/rng.ts';
export type RGB = [number, number, number];
export const hex = (h: number): RGB => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const cl = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const ss = (a: number, b: number, v: number) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** ismételhető értékzaj, u,v 0..1, f cella */
export function noise(seed: number): (u: number, v: number, f: number) => number {
  const r = rng(seed), T = new Float32Array(65536); for (let i = 0; i < T.length; i++) T[i] = r();
  const at = (i: number, j: number, f: number) => T[((((i % f) + f) % f) * 157 + (((j % f) + f) % f) * 311 + f * 7919) & 65535];
  return (u, v, f) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b); return (at(i, j, f) * (1 - s) + at(i + 1, j, f) * s) * (1 - t) + (at(i, j + 1, f) * (1 - s) + at(i + 1, j + 1, f) * s) * t; };
}
export const fbm = (n: ReturnType<typeof noise>, u: number, v: number, f: number, o = 4) => { let a = 0, w = 0, g = 1; for (let i = 0; i < o; i++) { a += n(u, v, f) * g; w += g; g *= 0.5; f *= 2; } return a / w; };

export class Layer {
  readonly n: number; c: Float32Array; h: Float32Array; r: Float32Array;
  constructor(n: number) { this.n = n; this.c = new Float32Array(n * n * 3); this.h = new Float32Array(n * n); this.r = new Float32Array(n * n).fill(0.9); }
  /** képpontonként; u jobbra, v FELFELÉ, 0..1 */
  px(f: (u: number, v: number, o: { c: RGB; h: number; r: number }) => void): this {
    const n = this.n, o = { c: [0, 0, 0] as RGB, h: 0, r: 0 };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = y * n + x; o.c[0] = this.c[k * 3]; o.c[1] = this.c[k * 3 + 1]; o.c[2] = this.c[k * 3 + 2]; o.h = this.h[k]; o.r = this.r[k]; f((x + 0.5) / n, 1 - (y + 0.5) / n, o); this.c[k * 3] = o.c[0]; this.c[k * 3 + 1] = o.c[1]; this.c[k * 3 + 2] = o.c[2]; this.h[k] = o.h; this.r[k] = o.r; }
    return this;
  }
  /** téglalap v felfelé, 0..1; h: abszolút magasság, r: érdesség */
  rect(x0: number, y0: number, x1: number, y1: number, c: RGB | ((u: number, v: number) => RGB) | null, h?: number, r?: number): this {
    const n = this.n, a = Math.max(0, Math.round(x0 * n)), b = Math.min(n, Math.round(x1 * n)), t = Math.max(0, Math.round((1 - y1) * n)), e = Math.min(n, Math.round((1 - y0) * n));
    for (let y = t; y < e; y++) for (let x = a; x < b; x++) { const k = y * n + x; if (c) { const q = typeof c === 'function' ? c((x + 0.5 - a) / (b - a), 1 - (y + 0.5 - t) / (e - t)) : c; this.c[k * 3] = q[0]; this.c[k * 3 + 1] = q[1]; this.c[k * 3 + 2] = q[2]; } if (h !== undefined) this.h[k] = h; if (r !== undefined) this.r[k] = r; }
    return this;
  }
  /** lágy sötétítés egy téglalap alatt/körül (árnyék, kosz) */
  shade(x0: number, y0: number, x1: number, y1: number, k: number, soft = 0.03): this { return this.px((u, v, o) => { const d = Math.max(x0 - u, u - x1, y0 - v, v - y1), m = 1 - k * (1 - ss(0, soft, d)); o.c[0] *= m; o.c[1] *= m; o.c[2] *= m; }); }
  down(): Layer { const m = this.n / 2, o = new Layer(m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const k = y * m + x; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = (y * 2 + j) * this.n + x * 2 + i; for (let e = 0; e < 3; e++) o.c[k * 3 + e] += this.c[q * 3 + e] / 4; o.h[k] += this.h[q] / 4; if (!i && !j) o.r[k] = 0; o.r[k] += this.r[q] / 4; } } return o; }
}
/** rétegek rácsba: albedó RGB és normál (RG) + érdesség (B). str: a magasság egysége képpontban */
export function sheet(ls: Layer[], cols: number, rows: number, str = 1): { a: Buffer; n: Buffer; w: number; h: number } {
  const s = ls[0].n, w = cols * s, h = rows * s, a = Buffer.alloc(w * h * 3, 128), nb = Buffer.alloc(w * h * 3, 128);
  ls.forEach((l, i) => {
    const ox = (i % cols) * s, oy = Math.floor(i / cols) * s;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const k = y * s + x, q = ((oy + y) * w + ox + x) * 3; for (let e = 0; e < 3; e++) a[q + e] = cl(Math.round(l.c[k * 3 + e]), 0, 255);
      const H = (i: number, j: number) => l.h[((j + s) % s) * s + ((i + s) % s)], dx = (H(x + 1, y) - H(x - 1, y)) * str, dy = (H(x, y - 1) - H(x, y + 1)) * str, g = 1 / Math.hypot(dx, dy, 1);
      nb[q] = Math.round((0.5 - dx * g * 0.5) * 255); nb[q + 1] = Math.round((0.5 - dy * g * 0.5) * 255); nb[q + 2] = Math.round(cl(l.r[k]) * 255);
    }
  });
  return { a, n: nb, w, h };
}
