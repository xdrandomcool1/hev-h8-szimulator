// A környezet textúratömbje (utak, homlokzatok, tetők, berendezés). Futtatás: node tools/tex/env_array.ts
// Kimenet: public/tex/buildings/env_a.webp (szín), env_n.webp (normál RG + érdesség B); 8×8 csempe, egyenként 256 px. Minden kódból rajzolt, fotó nincs benne.
import sharp from 'sharp';
import { hash, rng } from '../../src/core/rng.ts';
import { TEX, TEX_COLS, TEX_NAMES, TEX_ROWS, type TexName } from '../../src/world/layers/env/tex.ts';
import { cl, fbm, hex, Layer, mix, noise, type RGB, sheet, ss } from './env_lib.ts';

const N = 512;
type D = (l: Layer, n: ReturnType<typeof noise>, r: () => number) => void;
const plaster = (l: Layer, n: ReturnType<typeof noise>, base = 226, h = 2) => l.px((u, v, o) => { const a = fbm(n, u, v, 4, 5), g = n(u, v, 128), q = base + (a - 0.5) * 16 + (g - 0.5) * 9; o.c = [q, q * 0.995, q * 0.98]; o.h = h + g * 0.35; o.r = 0.93; });
/** ablak: x,y,w,h 0..1; keret, osztás, üveg függönnyel és tükröződéssel */
function win(l: Layer, r: () => number, x0: number, y0: number, x1: number, y1: number, o: { cols?: number; frame?: RGB; f?: number; curtain?: number; mull?: number; transom?: number; shut?: number; sill?: boolean; depth?: number } = {}): void {
  const { cols = 2, frame = hex(0xe9e8e2), f = 0.018, curtain = 0.6, transom = 0, shut = 0, sill = true, depth = -3 } = o;
  const glass = (u: number, v: number): RGB => { const sky = mix(hex(0x2b333b), hex(0x7f93a3), ss(0.25, 1.05, v * 0.8 + u * 0.25)); return sky; };
  l.rect(x0 - f * 0.4, y0 - f * 0.4, x1 + f * 0.4, y1 + f * 0.4, mix(frame, [90, 90, 88], 0.55), depth + 1, 0.6);
  l.rect(x0, y0, x1, y1, frame, depth + 1.6, 0.45);
  const w = (x1 - x0) / cols;
  for (let i = 0; i < cols; i++) {
    const a = x0 + i * w + f, b = x0 + (i + 1) * w - f, cur = r() < curtain ? r() : -1, cc = r() < 0.7 ? hex(0xcfcabd) : hex(0xb9a58a), ph = r() * 9;
    const pane = (ya: number, yb: number) => l.rect(a, ya, b, yb, (u, v) => { let c = glass(u, v); const vy = (ya + v * (yb - ya) - y0) / (y1 - y0); if (cur >= 0) { const open = cur * 0.5, side = i === 0 ? u : i === cols - 1 ? 1 - u : 0.5 - Math.abs(u - 0.5); if (side < 0.85 - open) c = mix(c, mix(cc, [70, 70, 72], 0.35 + 0.25 * Math.sin(u * 34 + ph) * 0.6), 0.55); } if (vy > 0.94) c = mix(c, [10, 12, 14], 0.5); return c; }, depth, 0.07);
    if (transom) { const m = y0 + (y1 - y0) * transom; pane(y0 + f, m - f * 0.7); pane(m + f * 0.7, y1 - f); } else pane(y0 + f, y1 - f);
  }
  if (shut > 0) { const yb = y1 - (y1 - y0) * shut; l.rect(x0 + f * 0.5, yb, x1 - f * 0.5, y1, (_u, v) => { const s = (v * (y1 - yb) * 60) % 1; const q = 200 - 38 * ss(0.7, 1, s); return [q, q * 0.98, q * 0.93]; }, depth + 0.8, 0.6); }
  l.shade(x0, y1 - 0.012, x1, y1, 0.45, 0.03); l.shade(x0, y0, x0 + 0.004, y1, 0.3, 0.02);
  if (sill) { l.rect(x0 - 0.025, y0 - 0.026, x1 + 0.025, y0 - 0.004, hex(0xcac7bf), 4, 0.5); l.shade(x0 - 0.02, y0 - 0.05, x1 + 0.02, y0 - 0.028, 0.28, 0.015); }
}
const brick = (l: Layer, n: ReturnType<typeof noise>, r: () => number, bw: number, bh: number, pal: RGB[], mortar: RGB) => { const col: RGB[] = Array.from({ length: 997 }, () => mix(pal[Math.floor(r() * pal.length)], [90, 60, 50], r() * 0.35)); l.px((u, v, o) => { const j = Math.floor(v / bh), x = u / bw + (j % 2) * 0.5, i = Math.floor(x), fx = x - i, fy = v / bh - j, m = Math.min(fx * bw, (1 - fx) * bw, fy * bh, (1 - fy) * bh) * N, k = ss(1.2, 2.6, m), W = Math.round(1 / bw); o.c = mix(mortar, col[((((i % W) + W) % W) * 31 + j * 57) % 997], k); const g = 0.85 + n(u, v, 64) * 0.3; o.c = [o.c[0] * g, o.c[1] * g, o.c[2] * g]; o.h = k * 2; o.r = 0.92; }); };
const cobble = (l: Layer, n: ReturnType<typeof noise>, seed: number, f: number, pal: RGB[], gap: RGB, round = 3): void => { const r = rng(seed), P = Array.from({ length: f * f }, () => [0.5 + (r() - 0.5) * 0.35, 0.5 + (r() - 0.5) * 0.35, r(), r()]); l.px((u, v, o) => { let a = 9, b = 9, id = 0; const X = u * f, Y = v * f; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = Math.floor(X) + i, cy = Math.floor(Y) + j, k = ((cy % f) + f) % f * f + ((cx % f) + f) % f, d = Math.hypot(cx + P[k][0] - X, cy + P[k][1] - Y); if (d < a) { b = a; a = d; id = k; } else if (d < b) b = d; } const e = ss(0.02, 0.16, b - a), g = 0.8 + n(u, v, 128) * 0.35 + P[id][3] * 0.2 - 0.1; const c = mix(gap, pal[Math.floor(P[id][2] * pal.length)], e); o.c = [c[0] * g, c[1] * g, c[2] * g]; o.h = e * round; o.r = 0.95; }); };
const asphalt = (l: Layer, n: ReturnType<typeof noise>, base: number, worn: number, r: () => number) => {
  l.px((u, v, o) => { const g = n(u, v, 256), g2 = n(v, u, 170), a = fbm(n, u, v, 3, 4), q = base + (g - 0.5) * 34 + (g2 > 0.86 ? 26 : 0) + (a - 0.5) * 16; o.c = [q, q * 0.995, q * 0.985]; o.h = g * 1.1; o.r = 0.9 - (a - 0.5) * 0.1; });
  // bitumenes repedésjavítás
  for (let k = 0; k < worn; k++) { let x = r(), y = r(), d = r() * 6.28; const len = 40 + r() * 160; for (let i = 0; i < len; i++) { d += (r() - 0.5) * 0.7; x += (Math.cos(d) * 2) / N; y += (Math.sin(d) * 2) / N; const X = ((x % 1) + 1) % 1, Y = ((y % 1) + 1) % 1; l.rect(X, Y, X + 2.4 / N, Y + 2.4 / N, [base * 0.55, base * 0.55, base * 0.56], 0, 0.7); } }
};
const DRAW: Record<TexName, D> = {
  plaster: (l, n) => { plaster(l, n); },
  win2: (l, n, r) => { plaster(l, n); win(l, r, 0.27, 0.32, 0.73, 0.8); },
  win3: (l, n, r) => { plaster(l, n); win(l, r, 0.16, 0.32, 0.84, 0.8, { cols: 3 }); },
  winS: (l, n, r) => { plaster(l, n); win(l, r, 0.39, 0.52, 0.61, 0.8, { cols: 1, curtain: 0.2 }); },
  winShut: (l, n, r) => { plaster(l, n); win(l, r, 0.27, 0.32, 0.73, 0.8, { shut: 0.62, frame: hex(0x7a5a41) }); },
  winOld: (l, n, r) => { plaster(l, n); l.rect(0.26, 0.22, 0.74, 0.9, [238, 236, 230], 5); l.rect(0.24, 0.9, 0.76, 0.94, [242, 240, 234], 7); l.shade(0.24, 0.885, 0.76, 0.9, 0.25, 0.012); win(l, r, 0.31, 0.26, 0.69, 0.84, { transom: 0.7, frame: hex(0x6d4c33) }); },
  door: (l, n, r) => { plaster(l, n); const c = hex(0x6b4a30); l.rect(0.33, 0, 0.67, 0.74, mix(c, [40, 30, 20], 0.4), -2, 0.6); l.rect(0.35, 0.01, 0.65, 0.72, (_u, v) => mix(c, [60, 40, 25], (Math.sin(v * 60) + 1) * 0.12), -3, 0.5); for (const [a, b] of [[0.08, 0.3], [0.36, 0.52]]) l.rect(0.39, a, 0.61, b, mix(c, [30, 22, 15], 0.3), -4, 0.5); l.rect(0.42, 0.56, 0.58, 0.68, hex(0x64727a), -4, 0.1); l.rect(0.62, 0.34, 0.64, 0.38, hex(0xcfcfcf), 0, 0.3); l.shade(0.33, 0.72, 0.67, 0.74, 0.4, 0.03); void r; },
  garage: (l, n) => { plaster(l, n); l.rect(0.09, 0, 0.91, 0.8, [150, 146, 138], -2, 0.6); l.rect(0.1, 0, 0.9, 0.79, (_u, v) => { const s = (v * 5) % 1, q = 214 - 60 * ss(0.94, 1, s) + n(_u, v, 40) * 10; return [q, q * 0.98, q * 0.95]; }, -4, 0.5); l.shade(0.09, 0.78, 0.91, 0.8, 0.45, 0.03); },
  balcony: (l, n, r) => { plaster(l, n); win(l, r, 0.14, 0.02, 0.86, 0.8, { cols: 3, sill: false }); },
  panelWin: (l, n, r) => { plaster(l, n, 212); win(l, r, 0.18, 0.32, 0.82, 0.82, { cols: 3 }); joints(l); },
  panelLog: (l, n, r) => {
    plaster(l, n, 196); l.rect(0.05, 0.03, 0.95, 0.94, (u, v) => { const q = 118 + (1 - v) * 20 - 26 * ss(0.7, 1, v) + n(u, v, 32) * 8; return [q, q * 0.98, q * 0.95]; }, -8); win(l, r, 0.12, 0.05, 0.6, 0.76, { cols: 2, sill: false, depth: -9 }); win(l, r, 0.64, 0.33, 0.9, 0.76, { cols: 1, sill: false, depth: -9 });
    l.rect(0.05, 0.03, 0.95, 0.38, (u, v) => { const s = (u * 14) % 1, q = 176 - 34 * ss(0.88, 1, s) - (1 - v) * 14; return [q, q * 0.99, q * 0.96]; }, 2, 0.7); l.rect(0.04, 0.38, 0.96, 0.405, [120, 122, 122], 4, 0.4); l.shade(0.05, 0.9, 0.95, 0.94, 0.5, 0.06); joints(l);
  },
  panelBlank: (l, n) => { plaster(l, n, 210); joints(l); },
  panelSmall: (l, n, r) => { plaster(l, n, 212); win(l, r, 0.36, 0.42, 0.64, 0.8, { cols: 1 }); joints(l); },
  shop: (l, n, r) => { plaster(l, n); l.rect(0, 0.86, 1, 1, [206, 206, 204], 2, 0.5); win(l, r, 0.04, 0.12, 0.96, 0.84, { cols: 2, frame: hex(0x6c7072), f: 0.012, curtain: 0, sill: false }); for (let i = 0; i < 26; i++) { const x = 0.07 + r() * 0.84, y = 0.14 + r() * 0.26, w = 0.02 + r() * 0.05; l.rect(x, y, Math.min(0.94, x + w), y + 0.03 + r() * 0.09, mix([60, 66, 72], [70 + r() * 185, 70 + r() * 150, 60 + r() * 120], 0.5)); } l.shade(0.04, 0.8, 0.96, 0.84, 0.4, 0.04); },
  ribbon: (l, n, r) => { plaster(l, n, 214); win(l, r, 0, 0.34, 1, 0.82, { cols: 2, frame: hex(0x9a9d9e), f: 0.014, curtain: 0.5, sill: false }); l.rect(0, 0.3, 1, 0.33, [180, 180, 178], 3, 0.5); },
  clad: (l, n) => l.px((u, v, o) => { const s = (u * 12) % 1, e = ss(0.0, 0.16, s) - ss(0.5, 0.66, s), q = 205 + e * 22 + (fbm(n, u, v, 4, 3) - 0.5) * 10 - (v < 0.012 ? 50 : 0); o.c = [q, q, q]; o.h = e * 5; o.r = 0.45; }),
  brick: (l, n, r) => brick(l, n, r, 1 / 8, 1 / 26, [hex(0xa3553c), hex(0x8f4632), hex(0xb0664a), hex(0x9a5a44)], hex(0xa79c8c)),
  brickWin: (l, n, r) => { brick(l, n, r, 1 / 12, 1 / 47, [hex(0xa3553c), hex(0x8f4632), hex(0xb0664a)], hex(0xa79c8c)); l.rect(0.21, 0.84, 0.79, 0.9, hex(0xb9ae9c), 3); win(l, r, 0.24, 0.24, 0.76, 0.84, { cols: 4, transom: 0.5, frame: hex(0x5b6660), f: 0.008, curtain: 0 }); },
  concrete: (l, n) => l.px((u, v, o) => { const a = fbm(n, u, v, 3, 5), g = n(u, v, 200), st = ss(0.55, 0.9, fbm(n, u, v * 0.25, 12, 2)) * ss(0.2, 1, v), q = 172 + (a - 0.5) * 44 + (g - 0.5) * 14 - st * 26; o.c = [q, q * 0.98, q * 0.94]; o.h = g * 0.5 + a; o.r = 0.92; }).rect(0, 0, 1, 2.2 / N, [120, 118, 112], -2),
  hiWin: (l, n, r) => { DRAW.clad(l, n, r); win(l, r, 0, 0.35, 1, 0.75, { cols: 4, frame: hex(0xb5b8b8), f: 0.008, curtain: 0, sill: false }); },
  gate: (l, n) => { l.px((u, v, o) => { const q = 205 + (fbm(n, u, v, 4, 3) - 0.5) * 12; o.c = [q, q, q]; o.h = 2; o.r = 0.6; }); l.rect(0.06, 0, 0.94, 0.92, (_u, v) => { const s = (v * 18) % 1, q = 168 - 46 * ss(0.8, 1, s); return [q, q, q]; }, -3, 0.5); l.shade(0.06, 0.9, 0.94, 0.92, 0.5, 0.03); },
  church: (l, n) => { plaster(l, n); l.px((u, v, o) => { const x = Math.abs(u - 0.5) * 3, y = v * 5, top = 3.9 - x * x * 1.0, ins = x < 0.42 && y > 1.1 && y < top - 0.1, fr = x < 0.55 && y > 0.95 && y < top + 0.05; if (fr) { o.c = [240, 238, 232]; o.h = 4; } if (ins) { const g = (Math.floor(y * 4) % 2 ? 0.9 : 1) * (Math.abs(x) < 0.03 || (y * 2) % 1 < 0.05 ? 0.4 : 1); o.c = [52 * g, 60 * g, 72 * g]; o.h = -4; o.r = 0.15; } }); },
  curtain: (l, _n, r) => { l.rect(0, 0, 1, 1, hex(0x8b9296), 0, 0.4); win(l, r, 0.02, 0.03, 0.98, 0.97, { cols: 2, transom: 0.36, frame: hex(0x6e767a), f: 0.008, curtain: 0.2, sill: false }); },
  wood: (l, n, r) => { const t = Array.from({ length: 14 }, () => r()); l.px((u, v, o) => { const x = u * 14, i = Math.floor(x) % 14, e = Math.min(x % 1, 1 - (x % 1)), g = fbm(n, u * 1, (v + t[i]) * 0.12, 48, 3), q = 0.72 + t[i] * 0.3 + (g - 0.5) * 0.5; o.c = [168 * q, 132 * q, 96 * q]; if (e < 0.04) o.c = [50, 38, 28]; o.h = e < 0.05 ? -2 : g; o.r = 0.8; }); },
  plinth: (l, n) => cobble(l, n, 5, 7, [hex(0x9a948a), hex(0x8a857c), hex(0xa8a197)], hex(0x6e6a62)),
  tile: (l, n, r) => { const R = 6, C = 8, t = Array.from({ length: 64 }, () => r()); l.px((u, v, o) => { const y = v * R, j = Math.floor(y), fy = y - j, x = u * C, i = Math.floor(x), fx = x - i, w = Math.sin(fx * Math.PI), q = 0.82 + t[(j * C + i) % 64] * 0.26 + (fbm(n, u, v, 6, 4) - 0.5) * 0.35; const lip = ss(0, 0.1, fy) * 0.35 + 0.65; const g = q * (0.72 + w * 0.36) * lip; o.c = [232 * g, 226 * g, 220 * g]; o.h = w * 5 + (1 - fy) * 5; o.r = 0.82; }); },
  shingle: (l, n, r) => { const R = 12, C = 10, t = Array.from({ length: 120 }, () => r()); l.px((u, v, o) => { const y = v * R, j = Math.floor(y), fy = y - j, x = u * C + (j % 2) * 0.5, i = Math.floor(x) % C, fx = x % 1, e = ss(0, 0.07, Math.min(fx, 1 - fx)) * ss(0, 0.12, fy), q = 0.78 + t[(j * C + i) % 120] * 0.3 + (n(u, v, 128) - 0.5) * 0.25; const g = q * (0.6 + 0.4 * e); o.c = [225 * g, 220 * g, 214 * g]; o.h = e * 2 + (1 - fy) * 2; o.r = 0.93; }); },
  slate: (l, n, r) => { const C = 6, t = Array.from({ length: 144 }, () => r()); l.px((u, v, o) => { const a = (u + v) * C, b = (u - v) * C + 40 * C, i = Math.floor(a), j = Math.floor(b), fa = a - i, fb = b - j, e = Math.min(fa, 1 - fa, fb, 1 - fb), k = (((i % C) + C) % C) * 12 + (((j % C) + C) % C), q = 0.8 + t[k] * 0.22 + (fbm(n, u, v, 5, 4) - 0.5) * 0.4, g = q * (0.68 + 0.32 * ss(0, 0.07, e)); o.c = [212 * g, 210 * g, 206 * g]; o.h = ss(0, 0.07, e) * 1.5 + (1 - fa) * 1.5; o.r = 0.9; }); },
  corr: (l, n) => l.px((u, v, o) => { const w = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 14), q = 176 + w * 40 + (fbm(n, u, v, 4, 4) - 0.5) * 50; o.c = [q, q * 0.99, q * 0.97]; o.h = w * 6; o.r = 0.7; }),
  flatRoof: (l, n) => l.px((u, v, o) => { const a = fbm(n, u, v, 3, 5), g = n(u, v, 220), q = 128 + (a - 0.5) * 60 + (g - 0.5) * 34; o.c = [q, q * 0.98, q * 0.95]; o.h = g; o.r = 0.96; if ((u * 4) % 1 < 0.012) o.c = [80, 80, 80]; }),
  seam: (l, n) => l.px((u, v, o) => { const x = (u * 5) % 1, e = Math.min(x, 1 - x), q = 190 + (fbm(n, u, v, 4, 3) - 0.5) * 26 - (e < 0.03 ? 30 : 0); o.c = [q, q, q]; o.h = e < 0.035 ? 7 : 0; o.r = 0.5; }),
  asphalt: (l, n, r) => asphalt(l, n, 94, 1, r), asphaltOld: (l, n, r) => asphalt(l, n, 122, 9, r),
  paver: (l, n, r) => { const C = 10, R = 20, t = Array.from({ length: 200 }, () => r()); l.px((u, v, o) => { const y = v * R, j = Math.floor(y), x = u * C + (j % 2) * 0.5, i = Math.floor(x) % C, fx = x % 1, fy = y - j, e = Math.min(fx * 2, (1 - fx) * 2, fy, 1 - fy), k = ss(0.02, 0.1, e), q = (150 + t[(j * C + i) % 200] * 34 + (n(u, v, 200) - 0.5) * 22) * (0.62 + 0.38 * k); o.c = [q, q * 0.97, q * 0.93]; o.h = k * 2; o.r = 0.92; }); },
  sett: (l, n) => cobble(l, n, 9, 18, [hex(0x8b8784), hex(0x76736f), hex(0x989490), hex(0x85807a)], hex(0x55524b), 4),
  slabs: (l, n) => { l.px((u, v, o) => { const x = (u * 2) % 1, y = (v * 1) % 1, e = Math.min(x * 0.5, (1 - x) * 0.5, y, 1 - y) * N, a = fbm(n, u, v, 4, 5), q = 164 + (a - 0.5) * 40 + (n(u, v, 220) - 0.5) * 16; const k = ss(1, 3, e); o.c = mix([82, 84, 70], [q, q * 0.98, q * 0.94], k); o.h = k * 2; o.r = 0.92; }); },
  gravel: (l, n) => cobble(l, n, 21, 64, [hex(0xa89f90), hex(0x958b7b), hex(0xb8b0a2), hex(0x857c6e)], hex(0x776c5a), 3),
  dirt: (l, n) => l.px((u, v, o) => { const a = fbm(n, u, v, 4, 6), g = n(u, v, 180); const c = mix(hex(0x8a7355), hex(0xa99474), a); const q = 0.88 + g * 0.24; o.c = [c[0] * q, c[1] * q, c[2] * q]; o.h = a * 6 + g; o.r = 0.97; }),
  redPath: (l, n, r) => { asphalt(l, n, 120, 0, r); l.px((_u, _v, o) => { o.c = [o.c[0] * 1.18, o.c[1] * 0.66, o.c[2] * 0.56]; }); },
  clay: (l, n) => l.px((u, v, o) => { const q = 0.9 + (fbm(n, u, v, 5, 5) - 0.5) * 0.3 + (n(u, v, 220) - 0.5) * 0.1; o.c = [178 * q, 98 * q, 66 * q]; o.h = n(u, v, 200); o.r = 0.95; }),
  turf: (l, n) => l.px((u, v, o) => { const q = 0.85 + (n(u, v, 256) - 0.5) * 0.5 + (fbm(n, u, v, 4, 3) - 0.5) * 0.2; o.c = [72 * q, 118 * q, 58 * q]; o.h = n(u, v, 256) * 2; o.r = 0.95; }),
  paint: (l, n) => l.px((u, v, o) => { const a = fbm(n, u, v, 8, 4), q = 236 - ss(0.52, 0.75, a) * 70 + (n(u, v, 200) - 0.5) * 14; o.c = [q, q, q * 0.98]; o.r = 0.75; }),
  glass: (l) => l.px((u, v, o) => { o.c = mix(hex(0x39444c), hex(0x8296a2), ss(0, 1.3, u * 0.5 + v)); o.r = 0.06; }),
  woodPole: (l, n) => l.px((u, v, o) => { const g = fbm(n, u, v * 0.1, 40, 3), q = 0.75 + g * 0.5; o.c = [128 * q, 104 * q, 80 * q]; if (g < 0.36) o.c = [60, 48, 38]; o.h = g * 3; o.r = 0.9; }),
  metal: (l, n) => l.px((u, v, o) => { const q = 200 + (fbm(n, u, v, 8, 4) - 0.5) * 36; o.c = [q, q, q]; o.r = 0.5; }),
  hedge: (l, n) => l.px((u, v, o) => { const a = fbm(n, u, v, 14, 4), g = n(u, v, 90), k = ss(0.3, 0.75, a * 0.7 + g * 0.3); o.c = mix(hex(0x1c2912), hex(0x6d8a3c), k); o.h = k * 6; o.r = 0.95; }),
  dark: (l) => l.px((_u, _v, o) => { o.c = [26, 26, 27]; o.r = 0.8; }),
  sand: (l, n) => l.px((u, v, o) => { const q = 0.9 + (fbm(n, u, v, 6, 5) - 0.5) * 0.35; o.c = [206 * q, 184 * q, 142 * q]; o.h = n(u, v, 128); o.r = 0.96; }),
  ballast: (l, n) => cobble(l, n, 33, 34, [hex(0x8d867d), hex(0x7a736a), hex(0x9c948a), hex(0x8a7a6a)], hex(0x4b453d), 5),
  graffiti: (l, n, r) => { DRAW.concrete(l, n, r); const pal = [0x2f4e8c, 0xb23a48, 0x1d1d1f, 0xe9e9e4, 0x4d9a5b, 0xd98a2b, 0x7a4aa0]; for (let g = 0; g < 6; g++) { const cx = (g + 0.2 + r() * 0.6) / 6, c = hex(pal[Math.floor(r() * pal.length)]), c2 = hex(pal[Math.floor(r() * pal.length)]), W = 0.05 + r() * 0.05, y0 = 0.18 + r() * 0.1, H = 0.22 + r() * 0.25; for (const [w, q] of [[0.024, c2], [0.014, c]] as [number, RGB][]) { const k = rng(hash(g, 5)); let x = cx - W, y = y0 + H / 2; for (let i = 0; i < 260; i++) { const t = i / 260; x = cx - W + 2 * W * t + Math.sin(i * 0.21 + k() * 0.05) * 0.02; y = y0 + H * (0.5 + 0.48 * Math.sin(i * 0.33 + g)); l.rect(x - w / 4, y - w / 2, x + w / 4, y + w / 2, q); } } } },
  car: (l, n) => l.px((u, v, o) => { const q = 238 + (n(u, v, 8) - 0.5) * 4; o.c = [q, q, q]; o.r = 0.22; }),
};
function joints(l: Layer): void { const w = 0.008; l.rect(0, 0, 1, w, [140, 138, 132], -2); l.rect(0, 0, w * 0.8, 1, [146, 144, 138], -2); }

const layers = TEX_NAMES.map((k) => { const l = new Layer(N), s = hash(k); DRAW[k](l, noise(s), rng(s)); void TEX[k]; return l.down(); });
while (layers.length < TEX_COLS * TEX_ROWS) layers.push(new Layer(N / 2));
const o = sheet(layers, TEX_COLS, TEX_ROWS, 0.5), dir = new URL('../../public/tex/buildings/', import.meta.url).pathname, raw = { raw: { width: o.w, height: o.h, channels: 3 as const } };
await sharp(o.a, raw).webp({ quality: 88, smartSubsample: true }).toFile(`${dir}env_a.webp`);
await sharp(o.n, raw).webp({ quality: 88, smartSubsample: true }).toFile(`${dir}env_n.webp`);
console.log(TEX_NAMES.length, 'réteg', o.w, 'x', o.h);
