// Csempézhető kopásmaszk a festett lemezekhez. Futtatás: node tools/cab/detail.mjs → public/tex/cab/detail.webp (1024², egy csempe = 0,6 m)
// R: karcok, G: folt/lepattogzás-zaj, B: felületi magasság (festékhullám + karc)
import sharp from 'sharp';
const N = 1024; let s = 12345; const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const noise = (n) => { const g = Float32Array.from({ length: n * n }, rnd), o = new Float32Array(N * N), k = n / N; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x * k, fy = y * k, X = fx | 0, Y = fy | 0; let u = fx - X, v = fy - Y; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = g[Y * n + X], b = g[Y * n + ((X + 1) % n)], c = g[((Y + 1) % n) * n + X], d = g[((Y + 1) % n) * n + ((X + 1) % n)]; o[y * N + x] = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; } return o; };
const fbm = (list) => { const o = new Float32Array(N * N); let w = 0; for (const [n, a] of list) { const q = noise(n); w += a; for (let i = 0; i < o.length; i++) o[i] += q[i] * a; } for (let i = 0; i < o.length; i++) o[i] /= w; return o; };
const scr = new Float32Array(N * N);
const line = (x, y, a, l, b, w, bend) => { for (let t = 0; t < l; t += 0.5) { a += bend; x += Math.cos(a) * 0.5; y += Math.sin(a) * 0.5; const f = Math.sin((Math.PI * t) / l), X = Math.floor(x), Y = Math.floor(y); for (let j = 0; j <= 1; j++) for (let i = 0; i <= 1; i++) { const c = (1 - Math.abs(x - X - i)) * (1 - Math.abs(y - Y - j)), k = (((Y + j) % N) + N) % N * N + ((((X + i) % N) + N) % N); scr[k] = Math.max(scr[k], c * f * b * w); } } };
for (let i = 0; i < 420; i++) line(rnd() * N, rnd() * N, rnd() * 6.28, 15 + rnd() ** 3 * 260, 0.25 + rnd() * 0.5, 1, (rnd() - 0.5) * 0.012);
for (let c = 0; c < 26; c++) { const x = rnd() * N, y = rnd() * N, a = rnd() * 6.28; for (let i = 0; i < 9; i++) line(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 60, a + (rnd() - 0.5) * 0.3, 20 + rnd() * 90, 0.3 + rnd() * 0.5, 1, 0); }
for (let i = 0; i < 900; i++) line(rnd() * N, rnd() * N, rnd() * 6.28, 1 + rnd() * 4, 0.5 + rnd() * 0.5, 1, 0);
const chip = fbm([[24, 0.35], [64, 0.35], [160, 0.3], [380, 0.18]]), wave = fbm([[40, 0.4], [150, 0.35], [420, 0.25]]), out = Buffer.alloc(N * N * 3);
const st = (q) => { const z = Float32Array.from(q).sort(); return [z[(z.length * 0.01) | 0], z[(z.length * 0.99) | 0]]; }, [c0, c1] = st(chip), [w0, w1] = st(wave), cl = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
for (let i = 0; i < N * N; i++) { out[i * 3] = cl(scr[i]); out[i * 3 + 1] = cl((chip[i] - c0) / (c1 - c0)); out[i * 3 + 2] = cl(((wave[i] - w0) / (w1 - w0)) * 0.75 + 0.2 - scr[i] * 0.2); }
await sharp(out, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 90, smartSubsample: true }).toFile('public/tex/cab/detail.webp');
