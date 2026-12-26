// Összevont, cellánként vágott rajzolás. Egy Batch = egy anyag (és árnyékvetés) MINDEN betöltött darabból, menetenként egy multi-draw hívás.
// A vágás (látótér + láthatósági sáv) a fő szálon, tömbökön megy; a nézet és a három árnyékfokozat listája egy bejárásban készül el.
import { BufferAttribute, type BufferGeometry, type Camera, type Material, Mesh, type WebGLRenderer } from 'three';
import type { Arena } from './arena.ts';
import { Arena as ArenaClass } from './arena.ts';
import { CELL_F } from './pack.ts';

/** menetek: 0 = kép, 1..3 = árnyékfokozat */
export const PASSES = 4;
class List {
  starts = new Int32Array(64); counts = new Int32Array(64); inst = new Int32Array(0); first = new Uint32Array(0); n = 0; runBase = 0; lastEnd = -1;
  grow(instanced: boolean): void { const g = <T extends Int32Array | Uint32Array>(a: T): T => { const b = new (a.constructor as new (n: number) => T)(Math.max(64, this.starts.length * 2)); b.set(a as never); return b; }; if (instanced && !this.inst.length) { this.inst = new Int32Array(this.starts.length); this.first = new Uint32Array(this.starts.length); return; } const s = g(this.starts), c = g(this.counts); if (instanced) { this.inst = g(this.inst); this.first = g(this.first); } this.starts = s; this.counts = c; }
}
/** az épp rajzolt Batch példányszámai a multi-draw híváshoz (null = nem példányos) */
let current: List | null = null;
export const drawStats = { triangles: 0, shadowTriangles: 0, draws: 0 };

export class Batch extends Mesh {
  readonly isBatchedMesh = true; _matricesTexture; _indirectTexture; _colorsTexture; _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount = 0;
  readonly lists: List[] = Array.from({ length: PASSES }, () => new List()); readonly instanced: boolean; readonly indexCount: number;
  /** a shader lefordult, rajzolható */
  ready = false; users = 0; warm = false;
  constructor(arena: Arena, material: Material, cast: boolean, geometry?: BufferGeometry) {
    super(geometry ?? arena.geometry, material); this.instanced = !!geometry; this.indexCount = geometry?.index?.count ?? 0; this._matricesTexture = arena.instTex; this._indirectTexture = arena.runTex; this._colorsTexture = arena.instTex;
    this._multiDrawStarts = this.lists[0].starts; this._multiDrawCounts = this.lists[0].counts; this.castShadow = cast; this.receiveShadow = true; this.frustumCulled = false; this.matrixAutoUpdate = false; this.matrixWorldAutoUpdate = false; this.matrixWorld.elements[12] = -1;
    this.renderOrder = material.transparent ? 10 : material.alphaTest > 0 ? 5 : 0; if (this.instanced) for (const l of this.lists) l.grow(true); this.name = material.name;
  }
  private select(p: number): void { const l = this.lists[p]; this._multiDrawStarts = l.starts; this._multiDrawCounts = l.counts; this._multiDrawCount = l.n; this.matrixWorld.elements[12] = this.instanced ? l.runBase : -1; current = this.instanced ? l : null; let t = 0; if (this.instanced) for (let i = 0; i < l.n; i++) t += l.inst[i] * this.indexCount; else for (let i = 0; i < l.n; i++) t += l.counts[i]; drawStats.triangles += t / 3; if (p) drawStats.shadowTriangles += t / 3; drawStats.draws += l.n; }
  override onBeforeRender(): void { this.select(0); }
  override onAfterRender(): void { current = null; }
  override onBeforeShadow(_r: unknown, _o: unknown, _c: Camera, sc: Camera): void { this.select((sc.userData.pass as number | undefined) ?? 1); }
  override onAfterShadow(): void { current = null; }
  resetLists(): void { for (const l of this.lists) { l.n = 0; l.lastEnd = -1; } }
  /** gap: ennyi indexnyi kimaradt részt még átrajzol, ha ettől kevesebb a darabolás */
  push(p: number, start: number, count: number): void {
    const l = this.lists[p];
    if (start === l.lastEnd) l.counts[l.n - 1] += count; else { if (l.n === l.starts.length) l.grow(false); l.starts[l.n] = start * 4; l.counts[l.n++] = count; }
    l.lastEnd = start + count;
  }
  pushInst(p: number, first: number, count: number): void {
    const l = this.lists[p];
    if (first === l.lastEnd) l.inst[l.n - 1] += count; else { if (l.n === l.starts.length) l.grow(true); l.starts[l.n] = 0; l.counts[l.n] = this.indexCount; l.first[l.n] = first; l.inst[l.n++] = count; }
    l.lastEnd = first + count;
  }
}
/** A three r188 multi-draw hívása nem ismeri a példányszámot: a bővítményobjektumot egészítjük ki. */
export function installInstancedMultiDraw(r: WebGLRenderer): boolean {
  const ext = (r.getContext() as WebGL2RenderingContext).getExtension('WEBGL_multi_draw') as (WEBGL_multi_draw & { hev?: boolean }) | null; if (!ext) return false; if (ext.hev) return true;
  const plain = ext.multiDrawElementsWEBGL.bind(ext) as (...a: unknown[]) => void, inst = ext.multiDrawElementsInstancedWEBGL.bind(ext) as (...a: unknown[]) => void;
  Object.defineProperty(ext, 'multiDrawElementsWEBGL', { value: (mode: number, counts: Int32Array, co: number, type: number, starts: Int32Array, so: number, n: number) => { if (current) inst(mode, counts, co, type, starts, so, current.inst, 0, n); else plain(mode, counts, co, type, starts, so, n); } });
  ext.hev = true; return true;
}
/** Példányosításhoz: legyen index és (ha az anyag kéri) csúcsszín; a típus maradjon 32 bites. */
export function prepareModel(g: BufferGeometry, m: Material): BufferGeometry {
  const n = g.attributes.position.count; if (!g.index) g.setIndex(new BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
  if ((m as { vertexColors?: boolean }).vertexColors && !g.attributes.color) g.setAttribute('color', new BufferAttribute(new Uint8Array(n * 3).fill(255), 3, true));
  if (!g.attributes.uv) g.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2)); if (!g.boundingSphere) g.computeBoundingSphere(); return g;
}

export interface DrawPart { batch: Batch; cast: boolean; from: number; to: number; cell0: number; cells: number }
export interface DrawInst { lods: { to: number; parts: Batch[] }[]; from: number; to: number; cell0: number; cells: number; radius: number }
/** Egy betöltött darab rajzolási adatai (a darab origójához képest). */
export interface DrawChunk { x: number; y: number; z: number; bounds: ArrayLike<number>; margin: number; cellF: Float32Array; cellI: Uint32Array; index0: number; inst0: number; parts: DrawPart[]; insts: DrawInst[] }

/** 6 sík (nx, ny, nz, d), befelé mutató normálissal; menetenként egy. n = síkok száma (0 = a menet most kimarad) */
export interface CullPass { planes: Float64Array; n: number }
const P = new Float64Array(PASSES * 24);

/** Bejárja a darabokat, és feltölti a Batch-listákat. eye: a szem helye világkoordinátában (three tengelyek). */
export function cull(chunks: Iterable<DrawChunk>, batches: Iterable<Batch>, passes: CullPass[], ex: number, ey: number, ez: number, runs: Uint32Array): number {
  for (const b of batches) b.resetLists();
  for (const c of chunks) {
    // síkok a darab keretébe
    let any = 0, full = 0; const B = c.bounds, mg = c.margin;
    for (let p = 0; p < passes.length; p++) {
      const s = passes[p]; if (!s.n) continue; let out = false, inside = true;
      for (let i = 0; i < s.n; i++) {
        const o = p * 24 + i * 4, k = i * 4, nx = s.planes[k], ny = s.planes[k + 1], nz = s.planes[k + 2], d = s.planes[k + 3] + nx * c.x + ny * c.y + nz * c.z; P[o] = nx; P[o + 1] = ny; P[o + 2] = nz; P[o + 3] = d;
        const m = mg * (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)), hi = d + (nx > 0 ? nx * B[3] : nx * B[0]) + (ny > 0 ? ny * B[4] : ny * B[1]) + (nz > 0 ? nz * B[5] : nz * B[2]) + m, lo = d + (nx > 0 ? nx * B[0] : nx * B[3]) + (ny > 0 ? ny * B[1] : ny * B[4]) + (nz > 0 ? nz * B[2] : nz * B[5]) - m;
        if (hi < 0) { out = true; break; } if (lo < 0) inside = false;
      }
      if (!out) { any |= 1 << p; if (inside) full |= 1 << p; }
    }
    if (!any) continue;
    const x = ex - c.x, z = ez - c.z, dy = Math.max(0, Math.abs(ey - c.y) - 60), F = c.cellF, I = c.cellI;
    const dist = (o: number): number => { const h = F[o + 2], dx = Math.max(0, Math.abs(x - F[o]) - h), dz = Math.max(0, Math.abs(z - F[o + 1]) - h); return Math.sqrt(dx * dx + dz * dz + dy * dy); };
    const test = (p: number, o: number, r: number): boolean => { const s = passes[p].n; for (let i = 0; i < s; i++) { const q = p * 24 + i * 4, nx = P[q], ny = P[q + 1], nz = P[q + 2]; if (P[q + 3] + (nx > 0 ? nx * F[o + 3] : nx * F[o]) + (ny > 0 ? ny * F[o + 4] : ny * F[o + 1]) + (nz > 0 ? nz * F[o + 5] : nz * F[o + 2]) + r * (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)) < 0) return false; } return true; };
    for (let q = 0; q < c.parts.length; q++) {
      const t = c.parts[q], b = t.batch; if (!b.ready) continue; const mask = t.cast ? any : any & 1; if (!mask) continue;
      for (let e = t.cell0, end = t.cell0 + t.cells; e < end; e++) {
        const o = e * CELL_F; if ((t.from > 0 && F[o + 8] > 0 && dist(o + 6) < t.from) || (F[o + 11] > 0 && dist(o + 9) >= t.to)) continue;
        for (let p = 0; p < passes.length; p++) if (mask & (1 << p) && (full & (1 << p) || test(p, o, 0))) b.push(p, c.index0 + I[e * 2], I[e * 2 + 1]);
      }
    }
    for (let q = 0; q < c.insts.length; q++) {
      const t = c.insts[q];
      for (let e = t.cell0, end = t.cell0 + t.cells; e < end; e++) {
        const o = e * CELL_F, d = dist(o + 6); if (d < t.from || d >= t.to) continue; let l = 0; while (l < t.lods.length && d >= t.lods[l].to) l++; if (l === t.lods.length) continue;
        const bs = t.lods[l].parts; let vis = 0; for (let p = 0; p < passes.length; p++) if (any & (1 << p) && (full & (1 << p) || test(p, o, t.radius))) vis |= 1 << p; if (!vis) continue;
        for (let k = 0; k < bs.length; k++) { const b = bs[k]; if (!b.ready) continue; for (let p = 0; p < passes.length; p++) if (vis & (1 << p) && (p === 0 || b.castShadow)) b.pushInst(p, c.inst0 + I[e * 2], I[e * 2 + 1]); }
      }
    }
  }
  // futamtábla: minden példányos lista egymás után, egyetlen feltöltéssel
  let n = 0;
  for (const b of batches) { let any = 0; for (const l of b.lists) { any += l.n; if (!b.instanced || !l.n) continue; const k = Math.min(l.n, ArenaClass.MAX_RUNS - n); l.n = k; l.runBase = n; runs.set(l.first.subarray(0, k), n); n += k; } b.visible = any > 0; }
  return n;
}
