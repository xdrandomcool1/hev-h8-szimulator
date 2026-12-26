// Rajzolósegéd a textúratömbhöz: a réteg az UV egész részébe kerül. Egy quad sem léphet ki a 256-os tartományból.
import type { MeshBuilder, V3 } from '../../../core/mesh.ts';
import { TEX, type TexName, uvBase } from './tex.ts';

/** Síklap a textúratömb egy rétegével. u0..v1 csempében (1 = egy ismétlés). Pontsorrend: óramutatóval ellentétes, kívülről nézve. */
export function tq(b: MeshBuilder, t: TexName, a: V3, c: V3, d: V3, e: V3, u0 = 0, v0 = 0, u1 = 1, v1 = 1): void { const [U, V] = uvBase(t); b.quad(a, c, d, e, [U + 1 + u0, V + 1 + v0, U + 1 + u1, V + 1 + v1]); }
/** ugyanez, a csempeszámot a méretből számolja */
export function tqm(b: MeshBuilder, t: TexName, a: V3, c: V3, d: V3, e: V3, ou = 0, ov = 0): void { const T = TEX[t], w = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), h = Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]); tq(b, t, a, c, d, e, ou / T.w, ov / T.h, (ou + w) / T.w, (ov + h) / T.h); }
/** Síkbeli (felülnézeti) leképezés: helyi x, z méterben; egy háromszöglista közös, egész csempés eltolással */
export function planar(t: TexName, xs: number[], zs: number[], rot = false): [number, number][] { const [U, V] = uvBase(t), T = TEX[t], su = Math.floor(Math.min(...(rot ? zs : xs)) / T.w), sv = Math.floor(Math.min(...(rot ? xs : zs)) / T.w); return xs.map((x, i) => { const [p, q] = rot ? [zs[i], x] : [x, zs[i]]; return [U + 1 + p / T.w - su, V + 1 + q / T.w - sv]; }); }
/** Doboz a textúratömbbel; alsó lap közepe (x, y, z), méret (w, h, d), forgatás a hívó mátrixából. skip: mint MeshBuilder.box */
export function tbox(b: MeshBuilder, t: TexName, x: number, y: number, z: number, w: number, h: number, d: number, skip = 'b'): void {
  const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
  if (!skip.includes('s')) tqm(b, t, [x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]);
  if (!skip.includes('n')) tqm(b, t, [x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0]);
  if (!skip.includes('e')) tqm(b, t, [x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]);
  if (!skip.includes('w')) tqm(b, t, [x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]);
  if (!skip.includes('t')) tqm(b, t, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
  if (!skip.includes('b')) tqm(b, t, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
}
/** Oszlop, cső: hasáb seg oldallal két pont között (fedlap nélkül, ha caps = false) */
export function tcyl(b: MeshBuilder, t: TexName, a: V3, c: V3, r0: number, r1 = r0, seg = 6, caps = false): void {
  const ax = c[0] - a[0], ay = c[1] - a[1], az = c[2] - a[2], L = Math.hypot(ax, ay, az) || 1, X = ax / L, Y = ay / L, Z = az / L; let ux = Math.abs(Y) < 0.9 ? Z : 1, uy = 0, uz = Math.abs(Y) < 0.9 ? -X : 0; const k = ux * X + uy * Y + uz * Z; ux -= k * X; uy -= k * Y; uz -= k * Z; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
  const vx = Y * uz - Z * uy, vy = Z * ux - X * uz, vz = X * uy - Y * ux, [U, V] = uvBase(t), T = TEX[t], per = Math.max(1, Math.round((2 * Math.PI * r0) / T.w)); let p0 = -1, p1 = -1; const top: number[] = [];
  for (let i = 0; i <= seg; i++) { const g = (i / seg) * 2 * Math.PI, C = Math.cos(g), S = Math.sin(g), n: V3 = [ux * C + vx * S, uy * C + vy * S, uz * C + vz * S], u = U + 1 + (i / seg) * per, i0 = b.vert([a[0] + n[0] * r0, a[1] + n[1] * r0, a[2] + n[2] * r0], n, u, V + 1), i1 = b.vert([c[0] + n[0] * r1, c[1] + n[1] * r1, c[2] + n[2] * r1], n, u, V + 1 + Math.min(250, L / T.h)); if (i) { b.idx(p0, i0, i1); b.idx(p0, i1, p1); } p0 = i0; p1 = i1; if (caps && i < seg) top.push(b.vert([c[0] + n[0] * r1, c[1] + n[1] * r1, c[2] + n[2] * r1], [X, Y, Z], U + 1.5, V + 1.5)); }
  if (caps) for (let i = 1; i < seg - 1; i++) b.idx(top[0], top[i], top[i + 1]);
}
