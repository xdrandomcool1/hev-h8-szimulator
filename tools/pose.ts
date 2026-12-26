// Fotó kamerahelyzetének illesztése ismert pontokból (Levenberg–Marquardt). Használat: node tools/pose.ts pontok.json
// pontok.json: { "w": 1280, "h": 960, "guess": { "km": 1040, "d": 6, "up": 1.7, "tkm": 1100, "td": 2, "fov": 60 },
//   "pts": [ { "px": 640, "py": 500, "km": 1100, "d": 2.2, "up": 0 } | { "px":.., "py":.., "x":.., "y":.., "h":.. } ], "fixUp": false }
// Kimenet: a tools/shot.ts / compare.ts "free" mezőjébe másolható kamera (dőlés nélkül) és a maradék hiba pixelben.
import fs from 'node:fs';
import path from 'node:path';
import { TrackNetwork } from '../src/core/track.ts';
const net = new TrackNetwork(JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../public/data/track.json'), 'utf8')));
const I = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), W = I.w, H = I.h;
const at = (q: any): number[] => { if (q.x !== undefined) return [q.x, q.y, q.h]; const p = net.out.at(q.km); return [p.x + Math.sin(p.heading) * (q.d ?? 0), p.y - Math.cos(p.heading) * (q.d ?? 0), p.h + (q.up ?? 0)]; };
const P: number[][] = I.pts.map(at), g = at(I.guess), t = at({ km: I.guess.tkm, d: I.guess.td ?? 0, up: I.guess.tup ?? I.guess.up });
// paraméterek: x, y, h, irány, emelés, ln(f/H)
let v = [g[0], g[1], g[2], Math.atan2(t[1] - g[1], t[0] - g[0]), Math.atan2(t[2] - g[2], Math.hypot(t[0] - g[0], t[1] - g[1])), Math.log(0.5 / Math.tan(((I.guess.fov ?? 55) * Math.PI) / 360))];
const free = [0, 1, ...(I.fixUp ? [] : [2]), 3, 4, ...(I.fixFov ? [] : [5])];
const proj = (v: number[], p: number[]): [number, number] => { const a = p[0] - v[0], b = p[1] - v[1], c = p[2] - v[2], ch = Math.cos(v[3]), sh = Math.sin(v[3]), cp = Math.cos(v[4]), sp = Math.sin(v[4]), f = a * ch + b * sh, r = a * sh - b * ch, z = Math.max(0.05, f * cp + c * sp), u = -f * sp + c * cp, F = Math.exp(v[5]) * H; return [W / 2 + (F * r) / z, H / 2 - (F * u) / z]; };
const res = (v: number[]): number[] => P.flatMap((p: number[], i: number) => { const q = proj(v, p); return [q[0] - I.pts[i].px, q[1] - I.pts[i].py]; }), cost = (r: number[]) => r.reduce((a, b) => a + b * b, 0);
let lam = 1e-2, r = res(v), c = cost(r);
for (let it = 0; it < 400; it++) {
  const J: number[][] = free.map((k) => { const e = k < 3 ? 1e-3 : 1e-6, w = v.slice(); w[k] += e; return res(w).map((q, i) => (q - r[i]) / e); }), n = free.length;
  const A = J.map((a, i) => J.map((b, j) => a.reduce((s, q, k) => s + q * b[k], 0) * (i === j ? 1 + lam : 1))), B = J.map((a) => -a.reduce((s, q, k) => s + q * r[k], 0));
  for (let i = 0; i < n; i++) { let m = i; for (let k = i; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k; [A[i], A[m]] = [A[m], A[i]]; [B[i], B[m]] = [B[m], B[i]]; for (let k = i + 1; k < n; k++) { const f = A[k][i] / (A[i][i] || 1e-12); for (let j = i; j < n; j++) A[k][j] -= f * A[i][j]; B[k] -= f * B[i]; } }
  const x = new Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = B[i]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / (A[i][i] || 1e-12); }
  const w = v.slice(); free.forEach((k, i) => { w[k] += x[i]; }); const rr = res(w), cc = cost(rr); if (cc < c) { const d = c - cc; v = w; r = rr; c = cc; lam = Math.max(1e-9, lam / 4); if (d < 1e-9) break; } else { lam *= 5; if (lam > 1e12) break; }
}
const L = 50, o = (q: number) => +q.toFixed(3), cp = Math.cos(v[4]), pr = net.out.project(v[0], v[1]);
console.log(JSON.stringify({ free: { x: o(v[0]), y: o(v[1]), h: o(v[2]), tx: o(v[0] + Math.cos(v[3]) * cp * L), ty: o(v[1] + Math.sin(v[3]) * cp * L), th: o(v[2] + Math.sin(v[4]) * L), fov: o((2 * Math.atan(0.5 / Math.exp(v[5])) * 180) / Math.PI) } }));
console.log('átlagos hiba px:', Math.sqrt(c / P.length).toFixed(1), '| pontonként:', P.map((_: unknown, i: number) => Math.hypot(r[2 * i], r[2 * i + 1]).toFixed(1)).join(' '), '| km', pr?.s.toFixed(1), 'oldalt', pr?.d.toFixed(1), 'sínkorona felett', pr ? (v[2] - net.out.at(pr.s).h).toFixed(2) : '-');
