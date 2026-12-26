// Procedurális, csempézhető PBR-textúrák Node-ból (sharp). Minta: tools/tex/render.ts, leírás: docs/ANYAGOK.md.
// Minden mező [0,1) × [0,1) tóruszon él: u jobbra, v FELFELÉ (three UV). A magasság méterben, a csempe mérete méterben értendő, így a normáltérkép fizikailag helyes.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export type Rgb = [number, number, number];
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix3 = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** 0xRRGGBB (sRGB) → 0..1 sRGB hármas; a színeket sRGB-ben keverjük, ahogy a szem látja */
export const hex = (h: number): Rgb => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
export const hash = (x: number, y: number, s: number): number => { let v = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); v = Math.imul(v ^ (v >>> 13), 1103515245); v = Math.imul(v ^ (v >>> 15), 2246822519); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
const wrap = (i: number, n: number): number => ((i % n) + n) % n;

/** Csempézhető gradienszaj, kb. -1..1. fu, fv: egész rácsszám a csempén (periódus). */
export function perlin(u: number, v: number, fu: number, fv = fu, seed = 0): number {
  const x = u * fu, y = v * fv, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * a * (a * (a * 6 - 15) + 10), q = b * b * b * (b * (b * 6 - 15) + 10);
  const g = (di: number, dj: number) => { const t = hash(wrap(i + di, fu), wrap(j + dj, fv), seed) * 6.283185; return Math.cos(t) * (a - di) + Math.sin(t) * (b - dj); };
  return mix(mix(g(0, 0), g(1, 0), p), mix(g(0, 1), g(1, 1), p), q) * 1.5;
}
/** Fraktálzaj, kb. -1..1. A frekvencia oktávonként duplázódik, ezért csempézhető marad. */
export function fbm(u: number, v: number, f: number, oct = 5, seed = 0, gain = 0.5, fv = f): number { let a = 0, w = 1, t = 0; for (let k = 0; k < oct; k++) { a += perlin(u, v, f << k, fv << k, seed + k * 17) * w; t += w; w *= gain; } return a / t; }
export interface Cell { /** távolság a legközelebbi és a második magig, rácsegységben */ f1: number; f2: number; /** a mag véletlenszáma 0..1 */ id: number; /** a magtól mért eltolás rácsegységben */ dx: number; dy: number }
/** Csempézhető cellazaj (kavics, zúzottkő, repedésháló). jitter 0..1. */
export function cells(u: number, v: number, fu: number, fv = fu, seed = 0, jitter = 1): Cell {
  const x = u * fu, y = v * fv, i = Math.floor(x), j = Math.floor(y), r: Cell = { f1: 9, f2: 9, id: 0, dx: 0, dy: 0 };
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const ci = wrap(i + di, fu), cj = wrap(j + dj, fv), px = i + di + 0.5 + (hash(ci, cj, seed) - 0.5) * jitter - x, py = j + dj + 0.5 + (hash(ci, cj, seed + 1) - 0.5) * jitter - y, d = Math.hypot(px, py);
    if (d < r.f1) { r.f2 = r.f1; r.f1 = d; r.id = hash(ci, cj, seed + 2); r.dx = -px; r.dy = -py; } else if (d < r.f2) r.f2 = d;
  }
  return r;
}
/** Skalármező egy n×n-es (vagy w×h) csempén; a 0. sor a kép ALJA (v = 0). */
export class Field {
  readonly w: number; readonly h: number; readonly d: Float32Array;
  constructor(w: number, h = w, d = new Float32Array(w * h)) { this.w = w; this.h = h; this.d = d; }
  static from(w: number, h: number, f: (u: number, v: number, x: number, y: number) => number): Field { const o = new Field(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.d[y * w + x] = f((x + 0.5) / w, (y + 0.5) / h, x, y); return o; }
  at(x: number, y: number): number { return this.d[wrap(y, this.h) * this.w + wrap(x, this.w)]; }
  map(f: (v: number, i: number) => number): Field { return new Field(this.w, this.h, this.d.map(f)); }
  range(): [number, number] { let a = Infinity, b = -Infinity; for (const v of this.d) { if (v < a) a = v; if (v > b) b = v; } return [a, b]; }
  /** körbeérő dobozelmosás, r képpont, kétszer (közel Gauss) */
  blur(r: number, passes = 2): Field {
    const { w, h } = this; let s = this.d; r = Math.max(1, Math.round(r));
    for (let p = 0; p < passes; p++) for (const hor of [true, false]) {
      const o = new Float32Array(w * h), n = hor ? w : h, m = hor ? h : w, ix = (k: number, l: number) => (hor ? l * w + k : k * w + l);
      for (let l = 0; l < m; l++) { let a = 0; for (let k = -r; k <= r; k++) a += s[ix(wrap(k, n), l)]; for (let k = 0; k < n; k++) { o[ix(k, l)] = a / (2 * r + 1); a += s[ix(wrap(k + r + 1, n), l)] - s[ix(wrap(k - r, n), l)]; } }
      s = o;
    }
    return new Field(w, h, s as Float32Array<ArrayBuffer>);
  }
}
/** Üregesség-alapú AO a magasságmezőből: mennyire van a pont a környezete alatt (m → 0..1). */
export function cavity(height: Field, radiusPx: number, depth: number, strength = 1): Field { const b = height.blur(radiusPx); return height.map((v, i) => clamp01(1 - (Math.max(0, b.d[i] - v) / depth) * strength)); }

export interface TexSet {
  /** csempe mérete méterben (u, v) */ size: [number, number];
  albedo?: (i: number, x: number, y: number) => Rgb; /** alfa a lombhoz */ alpha?: Field;
  /** magasság méterben → normáltérkép */ height?: Field; normalStrength?: number;
  rough?: Field; metal?: Field; ao?: Field;
  /** ne érjen körbe (matrica, levélkártya) */ clampEdges?: boolean;
}
const flip = (w: number, h: number, ch: number, f: (i: number, o: Uint8Array, k: number) => void): Buffer => { const o = new Uint8Array(w * h * ch); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f(y * w + x, o, ((h - 1 - y) * w + x) * ch); return Buffer.from(o.buffer); };
/** Kiírja: <név>_albedo.webp, _normal.webp (OpenGL, +Y fel), _orm.webp (R=AO, G=érdesség, B=fémesség) és out/tex/<név>.png előnézetet (3×3 csempe). */
export async function save(area: string, name: string, s: TexSet, root = path.resolve(import.meta.dirname, '../..')): Promise<string[]> {
  const dir = path.join(root, 'public/tex', area), prev = path.join(root, 'out/tex'), out: string[] = []; fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(prev, { recursive: true });
  const any = (s.height ?? s.rough ?? s.ao ?? s.alpha)!, { w, h } = any, B = (v: number) => Math.round(clamp01(v) * 255);
  if (w > 2048 || h > 2048) throw new Error('legfeljebb 2048²');
  const put = async (suffix: string, buf: Buffer, ch: 3 | 4, q: number) => { const f = path.join(dir, `${name}_${suffix}.webp`); await sharp(buf, { raw: { width: w, height: h, channels: ch } }).webp({ quality: q, smartSubsample: true, effort: 5, alphaQuality: 100, exact: true }).toFile(f); out.push(f); };
  if (s.albedo) {
    const ch = s.alpha ? 4 : 3, buf = flip(w, h, ch, (i, o, k) => { const c = s.albedo!(i, i % w, Math.floor(i / w)); o[k] = B(c[0]); o[k + 1] = B(c[1]); o[k + 2] = B(c[2]); if (ch === 4) o[k + 3] = B(s.alpha!.d[i]); });
    await put('albedo', buf, ch, 88);
    const t = await sharp(buf, { raw: { width: w, height: h, channels: ch } }).resize(Math.min(512, w)).png().toBuffer(), m = await sharp(t).metadata();
    await sharp({ create: { width: m.width! * 3, height: m.height! * 3, channels: 3, background: '#808080' } }).composite(Array.from({ length: 9 }, (_, k) => ({ input: t, left: (k % 3) * m.width!, top: Math.floor(k / 3) * m.height! }))).png().toFile(path.join(prev, `${name}.png`));
  }
  if (s.height) {
    const H = s.height, sx = (s.normalStrength ?? 1) / ((2 * s.size[0]) / w), sy = (s.normalStrength ?? 1) / ((2 * s.size[1]) / h), P = (x: number, y: number) => (s.clampEdges ? H.d[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))] : H.at(x, y));
    await put('normal', flip(w, h, 3, (i, o, k) => { const x = i % w, y = Math.floor(i / w), nx = -(P(x + 1, y) - P(x - 1, y)) * sx, ny = -(P(x, y + 1) - P(x, y - 1)) * sy, l = Math.hypot(nx, ny, 1); o[k] = B(nx / l / 2 + 0.5); o[k + 1] = B(ny / l / 2 + 0.5); o[k + 2] = B(1 / l / 2 + 0.5); }), 3, 94);
  }
  if (s.rough || s.ao || s.metal) await put('orm', flip(w, h, 3, (i, o, k) => { o[k] = B(s.ao ? s.ao.d[i] : 1); o[k + 1] = B(s.rough ? s.rough.d[i] : 0.85); o[k + 2] = B(s.metal ? s.metal.d[i] : 0); }), 3, 90);
  return out;
}
