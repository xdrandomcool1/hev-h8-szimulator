// Darabkezelő: melyik darab kell, milyen sorrendben, és hogyan jut a GPU-ra akadás nélkül.
//   kérés (worker, fontossági sorrend) → csomag → feltöltési sor (képkockánként időkeret) → látható → kirakás hiszterézissel
import { type BufferGeometry, ClampToEdgeWrapping, type Group, LinearFilter, LinearMipmapLinearFilter, type Material, Matrix4, type PerspectiveCamera, type Scene, SRGBColorSpace, Texture, Vector3, type WebGLRenderer } from 'three';
import type { ChunkSpec } from '../core/types.ts';
import { Arena, INST_ROW } from './arena.ts';
import { Batch, type DrawChunk, type DrawInst, type DrawPart, prepareModel } from './batch.ts';
import type { Lamp, LampSet } from './lights.ts';
import { getMaterial, signMaterial } from './materials.ts';
import { getModel, getModelLamps } from './models.ts';
import { type PackedChunk, STRIDE } from './pack.ts';

interface Loaded { spec: ChunkSpec; slot: number; draw: DrawChunk; v0: number; nv: number; i0: number; ni: number; row: number; rows: number; tex?: Texture; signs: Batch[]; triangles: number }
interface Upload { L: Loaded; p: PackedChunk; stage: number; at: number }
export interface LayerTime { sum: number; max: number; n: number }
export interface StreamOptions { radius: number; layers?: string[]; synth?: number; workers?: number; /** ms képkockánként */ budget: number }
const SLICE = 96 * 1024;

export class ChunkStreamer {
  readonly loaded = new Map<string, Loaded>(); readonly batches: Batch[] = []; readonly errors: string[]; readonly layerMs = new Map<string, LayerTime>(); readonly arena: Arena; opt: StreamOptions;
  uploadMs = 0; workerMs = 0; changed = false; dropped = 0;
  private specs: ChunkSpec[]; private byId = new Map<string, ChunkSpec>(); private pending = new Set<string>(); private queue: Upload[] = []; private slots: number[] = Array.from({ length: 255 }, (_, i) => 255 - i); private slotOf = new Map<string, number>(); private workers: { w: Worker; busy: boolean }[] = []; readonly ready: Promise<unknown>;
  private mat = new Map<string, Batch>(); private mdl = new Map<string, { radius: number; lods: { to: number; parts: Batch[] }[] } | null>(); private group: Group; private r: WebGLRenderer; private lamps: LampSet; private compiling = 0; private wanted = 1; private vel = new Vector3(); private lastEye = new Vector3(1e9, 0, 0); private origin = new Vector3();
  /** a shaderfordításhoz szükséges környezet; a WorldView adja */
  compile: (b: Batch) => Promise<unknown> = () => Promise.resolve();
  constructor(r: WebGLRenderer, group: Group, lamps: LampSet, specs: ChunkSpec[], base: string, opt: StreamOptions, errors: string[]) {
    this.r = r; this.group = group; this.lamps = lamps; this.specs = specs; this.opt = opt; this.errors = errors; for (const s of specs) this.byId.set(s.id, s);
    // mért legnagyobb igény a teljes vonalon (3 km-es sugár, 2026-12-26) ráhagyással: menet közben ne kelljen bővíteni, mert a másolás 100–200 ms-os akadás
    this.arena = new Arena(r, 5_700_000, 11_800_000, 1792);
    this.ready = Promise.all(Array.from({ length: opt.workers ?? 2 }, () => new Promise<void>((ok) => {
      const w = new Worker(new URL('../world/worker.ts', import.meta.url), { type: 'module' }), slot = { w, busy: false }; this.workers.push(slot);
      w.onerror = (e) => { this.errors.push(`worker: ${e.message}`); console.error('worker', e.message); };
      w.onmessage = (e) => { const m = e.data; if (m.type === 'ready') return ok(); if (m.type === 'chunk') { slot.busy = false; this.receive(m.id, m.pack, m.ms, m.total, m.errors); } };
      w.postMessage({ type: 'init', base });
    })));
  }
  // --- anyagok és modellek ----------------------------------------------------------------------------------------------------------
  batchFor(key: string, cast: boolean): Batch {
    const k = `${key}|${cast ? 1 : 0}`; let b = this.mat.get(k); if (b) return b;
    const m = getMaterial(key); if (m.shadowSide === null) m.shadowSide = m.side; b = new Batch(this.arena, m, cast && !(m.transparent && !m.alphaTest)); this.mat.set(k, b); this.addBatch(b); return b;
  }
  modelFor(key: string): { radius: number; lods: { to: number; parts: Batch[] }[] } | null {
    let m = this.mdl.get(key); if (m !== undefined) return m; const lods = getModel(key); if (!lods) { this.mdl.set(key, null); return null; }
    let radius = 0; const out = lods.map((l) => ({ to: l.to, parts: l.parts.map((q) => { const g: BufferGeometry = prepareModel(q.geometry, q.material); radius = Math.max(radius, g.boundingSphere!.center.length() + g.boundingSphere!.radius); if (!q.material.name) q.material.name = `modell:${key}`; const b = new Batch(this.arena, q.material, !!q.cast, g); this.addBatch(b); return b; }) }));
    m = { radius, lods: out }; this.mdl.set(key, m); return m;
  }
  private addBatch(b: Batch): void { this.batches.push(b); b.visible = false; this.group.add(b); this.compiling++; this.compile(b).catch((e) => { console.error('shaderfordítás', b.name, e); }).finally(() => { b.ready = true; this.compiling--; this.changed = true; }); }
  private dropBatch(b: Batch): void { const i = this.batches.indexOf(b); if (i >= 0) this.batches.splice(i, 1); b.removeFromParent(); (b.material as Material).dispose(); }
  // --- kérés ------------------------------------------------------------------------------------------------------------------------
  private dist(s: ChunkSpec, x: number, z: number): number { return s.kind === 'global' ? 0 : Math.max(0, Math.hypot(s.ox - x, -s.oy - z) - s.radius); }
  private receive(id: string, p: PackedChunk, ms: Record<string, number>, total: number, errors: string[]): void {
    this.pending.delete(id); this.workerMs += total; for (const x of errors) { this.errors.push(x); console.error('réteghiba', x); }
    for (const [k, v] of Object.entries(ms)) { const l = this.layerMs.get(k) ?? { sum: 0, max: 0, n: 0 }; l.sum += v; l.n++; l.max = Math.max(l.max, v); this.layerMs.set(k, l); }
    const spec = this.byId.get(id)!, slot = this.slotOf.get(id)!, nv = p.verts.byteLength / STRIDE, ni = p.index.length, rows = Math.ceil(p.inst.length / 16 / INST_ROW), v0 = this.arena.allocVerts(nv), i0 = this.arena.allocIndex(ni), row = rows ? this.arena.allocRows(p.inst.length / 16) : 0; let insts = p.insts;
    if (rows && row < 0) { this.errors.push(`${id}: betelt a példánytár`); insts = []; }
    const signs: Batch[] = []; let tex: Texture | undefined;
    if (p.atlas) { tex = new Texture(); tex.colorSpace = SRGBColorSpace; tex.anisotropy = 8; tex.flipY = false; tex.wrapS = tex.wrapT = ClampToEdgeWrapping; tex.minFilter = LinearMipmapLinearFilter; tex.magFilter = LinearFilter; tex.repeat.y = -1; tex.offset.y = 1; tex.name = `felirat:${id}`; }
    const parts: DrawPart[] = p.parts.map((q) => { let b: Batch; if (q.material === 'sign' && tex) { if (!signs.length) { b = new Batch(this.arena, signMaterial(tex), false); signs.push(b); this.addBatch(b); } b = signs[0]; } else b = this.batchFor(q.material, q.cast); return { batch: b, cast: b.castShadow, from: q.from, to: q.to, cell0: q.cell0, cells: q.cells }; });
    let margin = 1; const di: DrawInst[] = [], lamps: Lamp[] = [], M = new Matrix4(), V = new Vector3();
    for (const q of insts) {
      const m = this.modelFor(q.model); if (!m) continue; const radius = m.radius * q.maxScale; margin = Math.max(margin, radius); di.push({ lods: m.lods, from: q.from, to: q.to, cell0: q.cell0, cells: q.cells, radius });
      const ll = getModelLamps(q.model); if (ll) for (let e = q.cell0; e < q.cell0 + q.cells; e++) for (let k = p.cellI[e * 2], end = k + p.cellI[e * 2 + 1]; k < end; k++) { const f = p.inst, o = k * 16; M.set(f[o], f[o + 1], f[o + 2], f[o + 3], f[o + 4], f[o + 5], f[o + 6], f[o + 7], f[o + 8], f[o + 9], f[o + 10], f[o + 11], 0, 0, 0, 1); for (const a of ll) { V.set(a.x, a.y, a.z).applyMatrix4(M); lamps.push({ x: V.x + spec.ox, y: V.y + spec.oh, z: V.z - spec.oy, color: a.color ?? 0xffc98a, intensity: a.intensity ?? 1, range: a.range ?? 22 }); } }
    }
    this.lamps.add(id, lamps);
    const L: Loaded = { spec, slot, v0, nv, i0, ni, row, rows: row < 0 ? 0 : rows, tex, signs, triangles: ni / 3, draw: { x: spec.ox, y: spec.oh, z: -spec.oy, bounds: p.bounds, margin, cellF: p.cellF, cellI: p.cellI, index0: i0, inst0: row * INST_ROW, parts, insts: di } };
    this.queue.push({ L, p, stage: 0, at: 0 });
  }
  /** Feltöltés legfeljebb `budget` ezredmásodpercig; egy lépés legfeljebb ~96 KB. */
  private pump(budget: number): void {
    const t = performance.now(); let first = true;
    while (this.queue.length && (first || performance.now() - t < budget)) {
      first = false; const u = this.queue[0], { L, p } = u, A = this.arena;
      if (u.stage === 0) { const e = Math.min(p.verts.byteLength, u.at + SLICE); if (e > u.at) A.putVerts(L.v0, p.verts, u.at, e); u.at = e; if (e === p.verts.byteLength) { u.stage++; u.at = 0; } }
      else if (u.stage === 1) { const e = Math.min(L.ni, u.at + SLICE / 4); if (e > u.at) A.putIndex(L.i0, p.index, u.at, e, L.v0); u.at = e; if (e === L.ni) { u.stage++; u.at = 0; } }
      else if (u.stage === 2) { const e = Math.min(L.rows, u.at + 8); if (e > u.at) A.putInst(L.row, p.inst, u.at, e - u.at); u.at = e; if (e === L.rows) { u.stage++; u.at = 0; } }
      else if (u.stage === 3) { if (!L.tex || !p.atlas) { u.stage++; continue; } this.atlasStep(L.tex, p.atlas, u.at++); if (u.at > p.atlas.strips.length) { u.stage++; } }
      else { this.queue.shift(); this.loaded.set(L.spec.id, L); this.place(L); this.changed = true; }
    }
    this.uploadMs = performance.now() - t;
  }
  private atlasStep(t: Texture, a: NonNullable<PackedChunk['atlas']>, i: number): void {
    const gl = this.r.getContext() as WebGL2RenderingContext, pr = this.r.properties.get(t) as { __webglTexture?: WebGLTexture; __webglInit?: boolean; __version?: number }, st = this.r.state as unknown as { activeTexture(): void; bindTexture(t: number, x: WebGLTexture): void; pixelStorei(n: number, v: unknown): void };
    if (!pr.__webglTexture) { pr.__webglTexture = gl.createTexture()!; pr.__webglInit = true; st.activeTexture(); st.bindTexture(gl.TEXTURE_2D, pr.__webglTexture); gl.texStorage2D(gl.TEXTURE_2D, Math.log2(a.size) + 1, gl.SRGB8_ALPHA8, a.size, a.size); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    st.activeTexture(); st.bindTexture(gl.TEXTURE_2D, pr.__webglTexture);
    if (i < a.strips.length) { st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); st.pixelStorei(gl.UNPACK_ALIGNMENT, 4); const b = a.strips[i]; gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, i * a.strip, b.width, b.height, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); }
    else gl.generateMipmap(gl.TEXTURE_2D);
  }
  private place(L: Loaded): void { const d = L.draw; this.arena.setOffset(L.slot, d.x - this.origin.x, d.y - this.origin.y, d.z - this.origin.z); }
  setOrigin(o: Vector3): void { this.origin.copy(o); for (const L of this.loaded.values()) this.place(L); }
  private unload(L: Loaded): void {
    this.loaded.delete(L.spec.id); this.slotOf.delete(L.spec.id); this.slots.push(L.slot); this.arena.verts.release(L.v0, L.nv); this.arena.index.release(L.i0, L.ni); if (L.rows) this.arena.rows.release(L.row, L.rows); this.lamps.remove(L.spec.id);
    for (const b of L.signs) this.dropBatch(b); if (L.tex) { const pr = this.r.properties.get(L.tex) as { __webglTexture?: WebGLTexture }; if (pr.__webglTexture) (this.r.getContext() as WebGL2RenderingContext).deleteTexture(pr.__webglTexture); this.r.properties.remove(L.tex); } this.changed = true; this.dropped++;
  }
  update(eye: Vector3, cam: PerspectiveCamera, dt: number): void {
    // sebesség simítva; ugrásnál nulláról indul
    if (dt > 0) { const j = this.lastEye.distanceTo(eye); if (j > 60) this.vel.set(0, 0, 0); else { const k = Math.min(1, dt * 2); this.vel.x += ((eye.x - this.lastEye.x) / dt - this.vel.x) * k; this.vel.z += ((eye.z - this.lastEye.z) / dt - this.vel.z) * k; } } this.lastEye.copy(eye); void cam;
    const R = this.opt.radius; for (const L of this.loaded.values()) if (this.dist(L.spec, eye.x, eye.z) > R * 1.2 + 150) this.unload(L);
    this.pump(this.opt.budget);
    // kérések: a pillanatnyi és a 10 s múlva várható hely közül a kedvezőbb távolság, a hátul lévők hátrébb sorolva
    const v = Math.hypot(this.vel.x, this.vel.z), fx = eye.x + this.vel.x * 10, fz = eye.z + this.vel.z * 10; let n = 0, best: ChunkSpec | null = null, bk = 1e18; const free = this.workers.find((w) => !w.busy);
    if (free || this.wanted) for (const s of this.specs) {
      if (this.slotOf.has(s.id)) continue; const d = this.dist(s, eye.x, eye.z); if (d >= R) continue; n++; if (!free) continue;
      const behind = v > 2 && (s.ox - eye.x) * this.vel.x + (-s.oy - eye.z) * this.vel.z < 0, k = Math.min(d, this.dist(s, fx, fz) * 0.9) * (behind ? 1.8 : 1) + (s.kind === 'line' ? -40 : 0) + Math.hypot(s.ox - eye.x, -s.oy - eye.z) * 0.01; if (k < bk) { bk = k; best = s; }
    }
    if (free && best && this.queue.length < 3) { free.busy = true; n--; this.pending.add(best.id); const slot = this.slots.pop()!; this.slotOf.set(best.id, slot); free.w.postMessage({ type: 'build', id: best.id, slot, only: this.opt.layers, synth: this.opt.synth }); }
    this.wanted = n;
  }
  get settled(): boolean { return this.wanted === 0 && this.pending.size === 0 && this.queue.length === 0 && this.compiling === 0; }
  /** a szem körüli, adott sugarú kör kész-e (indulásnál ennyi elég) */
  nearReady(eye: Vector3, radius: number): boolean { return this.compiling === 0 && this.specs.every((s) => this.loaded.has(s.id) || this.dist(s, eye.x, eye.z) > radius); }
  get waiting(): number { return this.wanted + this.pending.size + this.queue.length; }
  get compilingCount(): number { return this.compiling; }
  *draws(): Iterable<DrawChunk> { for (const L of this.loaded.values()) yield L.draw; }
}
