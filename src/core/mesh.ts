// Geometriaépítő. Minden kódból készült modell ezzel készül: anyag + láthatósági sáv szerint magától összevon.
// Helyi tengelyek a three szerint: X jobbra, Y fel, -Z előre. Az UV méterben értendő (1 uv = 1 m), az anyag ismétlése skálázza.
import { Matrix4, ShapeUtils, Vector2, Vector3 } from 'three';
import type { InstancePart, MeshPart, Range } from './types.ts';

export type V3 = [number, number, number];
export type V2 = [number, number];
interface Buf { material: string; range: Range; cast: boolean; p: number[]; n: number[]; uv: number[]; c: number[]; i: number[] }
interface Inst { model: string; range: Range; m: number[]; c: number[] }

const A = new Vector3(), B = new Vector3(), N = new Vector3();
export const FULL: Range = [0, 1e9];

export class MeshBuilder {
  private bufs = new Map<string, Buf>(); private insts = new Map<string, Inst>();
  private stack: Matrix4[] = []; private m = new Matrix4(); private flip = false;
  private cur!: Buf; private mat = 'default'; private rng: Range = FULL; private cst = true; private col: V3 = [255, 255, 255];
  constructor() { this.select(); }

  // --- állapot ---
  /** anyag, láthatósági sáv, árnyékvetés kiválasztása a következő elemekhez */
  use(material: string, range: Range = this.rng, cast = this.cst): this { this.mat = material; this.rng = range; this.cst = cast; this.select(); return this; }
  lod(from: number, to: number): this { return this.use(this.mat, [from, to]); }
  shadow(on: boolean): this { return this.use(this.mat, this.rng, on); }
  /** csúcsszín 0..1 (szorzódik az anyag színével), lineáris térben értendő */
  color(r: number, g = r, b = r): this { this.col = [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)]; return this; }
  hex(h: number): this { const f = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return this.color(f((h >> 16) & 255), f((h >> 8) & 255), f(h & 255)); }
  /** A transzformáció cseréje (pl. TrackPath.frame), majd visszaállítás. */
  with(m: Matrix4, fn: () => void): this { this.stack.push(this.m.clone()); this.m.multiply(m); this.upd(); fn(); this.m = this.stack.pop()!; this.upd(); return this; }
  at(x: number, y: number, z: number, fn: () => void, rotY = 0): this { const m = new Matrix4().makeRotationY(rotY); m.setPosition(x, y, z); return this.with(m, fn); }
  get matrix(): Matrix4 { return this.m.clone(); }
  private upd(): void { this.flip = this.m.determinant() < 0; }
  private select(): void {
    const k = `${this.mat}|${this.rng[0]}|${this.rng[1]}|${this.cst ? 1 : 0}`;
    let b = this.bufs.get(k); if (!b) this.bufs.set(k, (b = { material: this.mat, range: this.rng, cast: this.cst, p: [], n: [], uv: [], c: [], i: [] }));
    this.cur = b;
  }

  // --- elemi ---
  vert(p: V3, n: V3, u: number, v: number): number {
    const b = this.cur; A.set(p[0], p[1], p[2]).applyMatrix4(this.m); N.set(n[0], n[1], n[2]).transformDirection(this.m);
    b.p.push(A.x, A.y, A.z); b.n.push(N.x, N.y, N.z); b.uv.push(u, v); b.c.push(this.col[0], this.col[1], this.col[2]);
    return b.p.length / 3 - 1;
  }
  idx(a: number, b: number, c: number): void { if (this.flip) this.cur.i.push(a, c, b); else this.cur.i.push(a, b, c); }
  /** Síklap négy ponttal, óramutatóval ellentétes sorrendben (kívülről nézve). uv: bal alsó sarok és méret, alapból méterben. */
  quad(a: V3, b: V3, c: V3, d: V3, uv?: [number, number, number, number]): this {
    A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); B.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const w = A.length(), h = B.length(); N.crossVectors(A, B);
    if (N.lengthSq() < 1e-14) { A.set(c[0] - b[0], c[1] - b[1], c[2] - b[2]); B.set(c[0] - d[0], c[1] - d[1], c[2] - d[2]); N.crossVectors(A, B); }
    N.normalize(); const n: V3 = [N.x, N.y, N.z], [u0, v0, u1, v1] = uv ?? [0, 0, w, h];
    const i = this.vert(a, n, u0, v0), j = this.vert(b, n, u1, v0), k = this.vert(c, n, u1, v1), l = this.vert(d, n, u0, v1);
    this.idx(i, j, k); this.idx(i, k, l); return this;
  }
  tri(a: V3, b: V3, c: V3): this {
    A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); B.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); N.crossVectors(A, B).normalize();
    const n: V3 = [N.x, N.y, N.z], w = A.length();
    this.idx(this.vert(a, n, 0, 0), this.vert(b, n, w, 0), this.vert(c, n, w / 2, B.length())); return this;
  }
  // --- testek ---
  /** Téglatest: alsó lap közepe (x,y,z), méret (w: X, h: Y, d: Z). skip: kihagyott lapok, pl. 'b' alja, 't' teteje, 'n' -Z, 's' +Z, 'w' -X, 'e' +X */
  box(x: number, y: number, z: number, w: number, h: number, d: number, skip = ''): this {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    if (!skip.includes('s')) this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]);
    if (!skip.includes('n')) this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0]);
    if (!skip.includes('e')) this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]);
    if (!skip.includes('w')) this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (!skip.includes('b')) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
    return this;
  }
  /** Csonkakúp / henger két pont között. */
  cyl(a: V3, b: V3, r0: number, r1 = r0, seg = 12, caps = true): this {
    const ax = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = ax.length(); if (L < 1e-6) return this; ax.divideScalar(L);
    const u = new Vector3(Math.abs(ax.y) < 0.9 ? 0 : 1, Math.abs(ax.y) < 0.9 ? 1 : 0, 0).cross(ax).normalize(), v = new Vector3().crossVectors(ax, u);
    const sl = (r0 - r1) / L, ids: number[] = [], P = (q: V3, r: number, c: number, s: number): V3 => [q[0] + (u.x * c + v.x * s) * r, q[1] + (u.y * c + v.y * s) * r, q[2] + (u.z * c + v.z * s) * r];
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), n: V3 = [u.x * c + v.x * s + ax.x * sl, u.y * c + v.y * s + ax.y * sl, u.z * c + v.z * s + ax.z * sl];
      const uu = (i / seg) * 2 * Math.PI * Math.max(r0, r1);
      ids.push(this.vert(P(a, r0, c, s), n, uu, 0), this.vert(P(b, r1, c, s), n, uu, L));
    }
    for (let i = 0; i < seg; i++) { const k = i * 2; this.idx(ids[k], ids[k + 2], ids[k + 3]); this.idx(ids[k], ids[k + 3], ids[k + 1]); }
    if (caps) for (const [q, r, sgn] of [[a, r0, -1], [b, r1, 1]] as [V3, number, number][]) {
      if (r < 1e-5) continue;
      const n: V3 = [ax.x * sgn, ax.y * sgn, ax.z * sgn], o = this.vert(q, n, 0, 0), ring: number[] = [];
      for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2; ring.push(this.vert(P(q, r, Math.cos(t), Math.sin(t)), n, Math.cos(t) * r, Math.sin(t) * r)); }
      for (let i = 0; i < seg; i++) if (sgn > 0) this.idx(o, ring[i], ring[i + 1]); else this.idx(o, ring[i + 1], ring[i]);
    }
    return this;
  }
  /** Négyszög, amely biztosan felfelé néz, bármilyen körüljárással adják meg. */
  quadUp(a: V3, b: V3, c: V3, d: V3): this { return (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) >= 0 ? this.quad(a, b, c, d) : this.quad(d, c, b, a); }
  /** Cső pontsoron át (korlát, vezeték, kar). */
  tube(pts: V3[], r: number, seg = 8, caps = true): this { return this.sweep(Array.from({ length: seg }, (_, i): V2 => [Math.cos((i / seg) * 2 * Math.PI) * r, Math.sin((i / seg) * 2 * Math.PI) * r]), pts, { closed: true, smooth: true, caps }); }
  /** 2D-profil (x jobbra, y fel; óramutatóval ellentétes, a haladás felől NÉZVE hátulról) végighúzása pontsoron. */
  sweep(profile: V2[], path: V3[], o: { closed?: boolean; smooth?: boolean; caps?: boolean; up?: V3 } = {}): this {
    const n = profile.length, m = o.closed === false ? n - 1 : n, up0 = new Vector3(...(o.up ?? [0, 1, 0]));
    const pv = path.map((q) => new Vector3(...q)), fr: { r: Vector3; u: Vector3 }[] = [];
    for (let i = 0; i < pv.length; i++) {
      const t = new Vector3().subVectors(pv[Math.min(pv.length - 1, i + 1)], pv[Math.max(0, i - 1)]).normalize();
      let r = new Vector3().crossVectors(t, up0); if (r.lengthSq() < 1e-6) r = i ? fr[i - 1].r.clone() : new Vector3(1, 0, 0);
      if (o.smooth && i) r = fr[i - 1].r.clone().normalize(); // csőnél csavarodásmentes keret
      r.addScaledVector(t, -r.dot(t)).normalize();
      const u = new Vector3().crossVectors(r, t).normalize();
      // sarokpontnál a keresztmetszet nyújtása, hogy a vastagság állandó maradjon
      if (i > 0 && i < pv.length - 1) { const a = new Vector3().subVectors(pv[i], pv[i - 1]).normalize(); const k = Math.max(0.3, a.dot(t)); if (Math.abs(a.y) < 0.99 && k < 0.9999) { const h = new Vector3(t.x - a.x, t.y - a.y, t.z - a.z); if (Math.abs(h.dot(r)) > Math.abs(h.dot(u))) r.divideScalar(k); else u.divideScalar(k); } }
      fr.push({ r, u });
    }
    const len = [0]; for (let i = 1; i < pv.length; i++) len.push(len[i - 1] + pv[i].distanceTo(pv[i - 1]));
    const P = (i: number, j: number): V3 => { const q = profile[j % n], f = fr[i], c = pv[i]; return [c.x + f.r.x * q[0] + f.u.x * q[1], c.y + f.r.y * q[0] + f.u.y * q[1], c.z + f.r.z * q[0] + f.u.z * q[1]]; };
    let acc = 0;
    for (let j = 0; j < m; j++) {
      const q = profile[j], w = profile[(j + 1) % n], el = Math.hypot(w[0] - q[0], w[1] - q[1]) || 1e-6, nx = (w[1] - q[1]) / el, ny = -(w[0] - q[0]) / el;
      const nr = (a: number, i: number): V3 => {
        let x = nx, y = ny;
        if (o.smooth) { const pr = profile[(a - 1 + n) % n], ne = profile[(a + 1) % n], ex = ne[0] - pr[0], ey = ne[1] - pr[1], l = Math.hypot(ex, ey) || 1; x = ey / l; y = -ex / l; }
        const f = fr[i]; return [f.r.x * x + f.u.x * y, f.r.y * x + f.u.y * y, f.r.z * x + f.u.z * y];
      };
      let a0 = -1, b0 = -1;
      for (let i = 0; i < pv.length; i++) {
        const a = this.vert(P(i, j), nr(j, i), acc, len[i]), b = this.vert(P(i, j + 1), nr((j + 1) % n, i), acc + el, len[i]);
        if (i) { this.idx(a0, b, b0); this.idx(a0, a, b); }
        a0 = a; b0 = b;
      }
      acc += el;
    }
    if (o.caps !== false && o.closed !== false && n > 2) for (const e of [0, pv.length - 1]) {
      const f = fr[e], t = new Vector3().crossVectors(f.u, f.r).normalize(), s = e ? 1 : -1, nn: V3 = [t.x * s, t.y * s, t.z * s];
      const ids = profile.map((q, j) => this.vert(P(e, j), nn, q[0], q[1]));
      for (const [a, b, c] of ShapeUtils.triangulateShape(profile.map((q) => new Vector2(q[0], q[1])), [])) {
        const P0 = profile[a], P1 = profile[b], P2 = profile[c], ccw = (P1[0] - P0[0]) * (P2[1] - P0[1]) - (P1[1] - P0[1]) * (P2[0] - P0[0]) > 0;
        if (ccw === !e) this.idx(ids[a], ids[b], ids[c]); else this.idx(ids[a], ids[c], ids[b]);
      }
    }
    return this;
  }
  /** Vízszintes sokszög (x, z pontok, lyukakkal) y magasságban, felfelé vagy lefelé nézve. */
  flat(ring: V2[], y: number, holes: V2[][] = [], down = false): this {
    let r = ring.map((q) => new Vector2(q[0], q[1])); const hs = holes.map((h) => h.map((q) => new Vector2(q[0], q[1])));
    if (r.length > 1 && r[0].distanceTo(r[r.length - 1]) < 1e-4) r = r.slice(0, -1);
    for (const h of hs) if (h.length > 1 && h[0].distanceTo(h[h.length - 1]) < 1e-4) h.pop();
    const all = [r, ...hs].flat(), n: V3 = [0, down ? -1 : 1, 0], ids = all.map((q) => this.vert([q.x, y, q.y], n, q.x, -q.y));
    for (const [a, b, c] of ShapeUtils.triangulateShape(r, hs)) {
      const cr = (all[b].x - all[a].x) * (all[c].y - all[a].y) - (all[b].y - all[a].y) * (all[c].x - all[a].x);
      if (cr < 0 !== down) this.idx(ids[a], ids[b], ids[c]); else this.idx(ids[a], ids[c], ids[b]);
    }
    return this;
  }
  /** Függőleges falú hasáb alaprajzból (x, z). */
  prism(ring: V2[], y0: number, y1: number, o: { top?: string | false; bottom?: string | false; side?: string | false; holes?: V2[][] } = {}): this {
    const mat = this.mat, area = ring.reduce((a, p, i) => { const q = ring[(i + 1) % ring.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
    if (o.side !== false) {
      if (o.side) this.use(o.side);
      for (const [r, inv] of [[ring, false], ...(o.holes ?? []).map((h) => [h, true])] as [V2[], boolean][]) {
        const ar = r === ring ? area : r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
        let u = 0;
        for (let i = 0; i < r.length; i++) {
          const p = r[i], q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 1e-4) continue;
          if (ar > 0 !== inv) this.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], [u, y0, u + L, y1]);
          else this.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [u, y0, u + L, y1]);
          u += L;
        }
      }
    }
    if (o.top !== false) { this.use(o.top ?? mat); this.flat(ring, y1, o.holes); }
    if (o.bottom) { this.use(o.bottom); this.flat(ring, y0, o.holes, true); }
    return this.use(mat);
  }
  /** Forgástest a helyi Y tengely körül; profil: [sugár, y] alulról felfelé. */
  lathe(profile: V2[], seg = 16): this {
    for (let j = 0; j < profile.length - 1; j++) {
      const [r0, y0] = profile[j], [r1, y1] = profile[j + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l; let a0 = 0, b0 = 0;
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * 2 * Math.PI, c = Math.cos(t), s = -Math.sin(t), n: V3 = [c * nr, ny, s * nr], u = (i / seg) * 2 * Math.PI * Math.max(r0, r1);
        const a = this.vert([c * r0, y0, s * r0], n, u, y0), b = this.vert([c * r1, y1, s * r1], n, u, y1);
        if (i) { this.idx(a0, a, b); this.idx(a0, b, b0); }
        a0 = a; b0 = b;
      }
    }
    return this;
  }
  /** Példányosított modell az aktuális transzformációban. */
  inst(model: string, local?: Matrix4, range: Range = this.rng, tint?: V3): this {
    const k = `${model}|${range[0]}|${range[1]}`; let q = this.insts.get(k); if (!q) this.insts.set(k, (q = { model, range, m: [], c: [] }));
    const m = local ? this.m.clone().multiply(local) : this.m; q.m.push(...m.elements); q.c.push(...(tint ?? [1, 1, 1])); return this;
  }
  // --- kimenet ---
  build(): { meshes: MeshPart[]; instances: InstancePart[] } {
    const meshes: MeshPart[] = [], instances: InstancePart[] = [];
    for (const b of this.bufs.values()) if (b.i.length) meshes.push({ material: b.material, range: b.range, cast: b.cast, position: new Float32Array(b.p), normal: new Float32Array(b.n), uv: new Float32Array(b.uv), color: new Uint8Array(b.c), index: new Uint32Array(b.i) });
    for (const q of this.insts.values()) instances.push({ model: q.model, range: q.range, matrix: new Float32Array(q.m), color: q.c.some((v) => v !== 1) ? new Float32Array(q.c) : undefined });
    return { meshes, instances };
  }
}
