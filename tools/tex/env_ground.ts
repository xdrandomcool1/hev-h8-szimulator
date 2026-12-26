// A terep keverhető talajrétegei. Futtatás: node tools/tex/env_ground.ts
// Kimenet: public/tex/terrain/ground_a.webp, ground_n.webp: 6 réteg egymás alatt, 512 px, egy csempe 4 m. Kódból rajzolt.
import sharp from 'sharp';
import { rng } from '../../src/core/rng.ts';
import { fbm, hex, Layer, mix, noise, type RGB, sheet, ss } from './env_lib.ts';
const N = 1024;
/** szálak: rövid, hajlított vonások toroid felületen */
function blades(l: Layer, r: () => number, cnt: number, len: [number, number], pal: RGB[], w = 1.6, bright = 1): void {
  for (let i = 0; i < cnt; i++) {
    let x = r() * N, y = r() * N, a = r() * 6.283; const L = len[0] + r() * (len[1] - len[0]), c = mix(pal[Math.floor(r() * pal.length)], pal[Math.floor(r() * pal.length)], r()), cv = (r() - 0.5) * 0.06, z = i / cnt;
    for (let s = 0; s < L; s++) { a += cv; x += Math.cos(a); y += Math.sin(a); const t = s / L, q = (0.45 + 0.55 * z) * (0.62 + 0.55 * t) * bright, ww = w * (1 - t * 0.6); for (let d = 0; d < ww; d++) { const X = (((x - Math.sin(a) * d) | 0) + N) % N, Y = (((y + Math.cos(a) * d) | 0) + N) % N, k = Y * N + X; l.c[k * 3] = c[0] * q; l.c[k * 3 + 1] = c[1] * q; l.c[k * 3 + 2] = c[2] * q; l.h[k] = z * 6 + t * 3; } }
  }
}
const fill = (l: Layer, n: ReturnType<typeof noise>, a: number, b: number, g = 0.25) => l.px((u, v, o) => { const q = 0.9 + (n(u, v, 256) - 0.5) * g * 2; const c = mix(hex(a), hex(b), fbm(n, u, v, 5, 5)); o.c = [c[0] * q, c[1] * q, c[2] * q]; o.h = n(u, v, 200); o.r = 0.97; });
const mk = (s: number, f: (l: Layer, n: ReturnType<typeof noise>, r: () => number) => void) => { const l = new Layer(N); f(l, noise(s), rng(s)); return l.down(); };
const layers = [
  // 0 zöld gyep
  mk(11, (l, n, r) => { fill(l, n, 0x3d4a22, 0x55602e); blades(l, r, 46000, [10, 30], [hex(0x5f7a34), hex(0x74893e), hex(0x4d6a2c), hex(0x8b9550), hex(0x6a8038)]); }),
  // 1 száraz gyep (nyár vége)
  mk(12, (l, n, r) => { fill(l, n, 0x6f6040, 0x8a7a55); blades(l, r, 40000, [10, 34], [hex(0xa79a68), hex(0xb9a978), hex(0x8f8a55), hex(0xc7b98c), hex(0x7d8048), hex(0x9a8a5c)]); }),
  // 2 szántó, tarló: gyenge soros mintával
  mk(13, (l, n, r) => { l.px((u, v, o) => { const a = fbm(n, u, v, 8, 5), row = 0.5 + 0.5 * Math.sin(v * Math.PI * 2 * 16 + n(u, v, 6) * 2), c = mix(hex(0x6b553c), hex(0x9b8160), a * 0.7 + row * 0.3), q = 0.85 + n(u, v, 256) * 0.3; o.c = [c[0] * q, c[1] * q, c[2] * q]; o.h = row * 6 + a * 5; o.r = 0.97; }); blades(l, r, 9000, [6, 20], [hex(0xc2ac78), hex(0xb09a68), hex(0x8d8654)], 1.4); }),
  // 3 erdőtalaj, avar
  mk(14, (l, n, r) => { fill(l, n, 0x3a2f20, 0x564630); const pal = [hex(0x7a5a34), hex(0x94703f), hex(0x6a4c2c), hex(0xa1804c), hex(0x5b5a30), hex(0x4c5a2a)]; for (let i = 0; i < 15000; i++) { const cx = r() * N, cy = r() * N, R = 3 + r() * 7, a = r() * 3.14, e = 0.35 + r() * 0.3, c = pal[Math.floor(r() * pal.length)], z = i / 15000, q = 0.5 + z * 0.55; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const p = (x * Math.cos(a) + y * Math.sin(a)) / R, s = (y * Math.cos(a) - x * Math.sin(a)) / (R * e); if (p * p + s * s > 1) continue; const k = ((((cy + y) | 0) + N) % N) * N + ((((cx + x) | 0) + N) % N), g = q * (Math.abs(s) < 0.14 ? 0.75 : 0.9 + s * 0.2); l.c[k * 3] = c[0] * g; l.c[k * 3 + 1] = c[1] * g; l.c[k * 3 + 2] = c[2] * g; l.h[k] = z * 5 + s; } } }),
  // 4 murvás, zúzottköves föld gyommal (pályaszél, zúzalék)
  mk(15, (l, n, r) => { l.px((u, v, o) => { const a = fbm(n, u, v, 5, 5), c = mix(hex(0x75664f), hex(0x9a8c74), a); o.c = [...c]; o.h = a * 2; o.r = 0.96; }); for (let i = 0; i < 26000; i++) { const cx = r() * N, cy = r() * N, R = 1.5 + r() * r() * 7, q = 0.62 + r() * 0.5, c = mix(hex(0x9b9388), hex(0x83766a), r()); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const d = Math.hypot(x, y) / R; if (d > 0.7 + 0.3 * n((cx + x) / N, (cy + y) / N, 200)) continue; const k = ((((cy + y) | 0) + N) % N) * N + ((((cx + x) | 0) + N) % N), g = q * (1.1 - (x + y) / R * 0.16 - d * 0.25); l.c[k * 3] = c[0] * g; l.c[k * 3 + 1] = c[1] * g; l.c[k * 3 + 2] = c[2] * g; l.h[k] = 2 + (1 - d) * R; } } blades(l, r, 3600, [8, 26], [hex(0xa79a68), hex(0x7d8048), hex(0x8f8a55)]); }),
  // 5 burkolt udvar (kopott aszfalt, beton)
  mk(16, (l, n) => l.px((u, v, o) => { const a = fbm(n, u, v, 4, 5), g = n(u, v, 300), q = 126 + (a - 0.5) * 42 + (g - 0.5) * 34 - ss(0.6, 0.8, fbm(n, v, u, 6, 4)) * 22; o.c = [q, q * 0.985, q * 0.955]; o.h = g; o.r = 0.93; })),
];
const o = sheet(layers, 1, 6, 0.45), dir = new URL('../../public/tex/terrain/', import.meta.url).pathname, raw = { raw: { width: o.w, height: o.h, channels: 3 as const } };
await sharp(o.a, raw).webp({ quality: 86 }).toFile(`${dir}ground_a.webp`); await sharp(o.n, raw).webp({ quality: 82 }).toFile(`${dir}ground_n.webp`);
