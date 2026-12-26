// GPU-tárhely: egy közös csúcs- és indexpuffer, egy példánytextúra és egy futamtábla. Szabadlistás foglalás, képkockánkénti időkeretre
// osztott feltöltés. Azért közös minden darabnak, mert így anyagonként EGY (multi-draw) hívás elég, és nincs VAO-váltás.
import { BufferGeometry, ExternalTexture, FloatType, GLBufferAttribute, InterleavedBufferAttribute, NearestFilter, RedIntegerFormat, RGBAFormat, Sphere, type InterleavedBuffer, UnsignedIntType, Vector3, type WebGLRenderer } from 'three';
import { STRIDE } from './pack.ts';

/** First-fit szabadlista, összeolvasztással. */
export class FreeList {
  private free: [number, number][]; size: number; used = 0;
  constructor(size: number) { this.size = size; this.free = [[0, size]]; }
  alloc(n: number): number { if (n <= 0) return 0; for (let i = 0; i < this.free.length; i++) { const f = this.free[i]; if (f[1] >= n) { const at = f[0]; f[0] += n; f[1] -= n; if (!f[1]) this.free.splice(i, 1); this.used += n; return at; } } return -1; }
  release(at: number, n: number): void { if (n <= 0) return; this.used -= n; let i = 0; while (i < this.free.length && this.free[i][0] < at) i++; this.free.splice(i, 0, [at, n]); const a = this.free; if (i + 1 < a.length && a[i][0] + a[i][1] === a[i + 1][0]) { a[i][1] += a[i + 1][1]; a.splice(i + 1, 1); } if (i > 0 && a[i - 1][0] + a[i - 1][1] === a[i][0]) { a[i - 1][1] += a[i][1]; a.splice(i, 1); } }
  grow(size: number): void { this.used += size - this.size; const at = this.size; this.size = size; this.release(at, size - at); }
  get fragments(): number { return this.free.length; }
}
export const INST_ROW = 256, RUN_W = 1024;
const RUN_H = 32;

export class Arena {
  readonly geometry = new BufferGeometry(); readonly verts: FreeList; readonly index: FreeList; readonly rows: FreeList;
  readonly instTex: ExternalTexture; readonly runTex: ExternalTexture; uploadedBytes = 0;
  private gl: WebGL2RenderingContext; private r: WebGLRenderer; private vb: WebGLBuffer; private ib: WebGLBuffer; private it: WebGLTexture; private rt: WebGLTexture; private instRows: number; private scratch = new Uint32Array(16384); private offs = new Float32Array(256 * 4);
  constructor(r: WebGLRenderer, nVerts: number, nIndex: number, instRows = 1024) {
    this.r = r; const gl = (this.gl = r.getContext() as WebGL2RenderingContext); this.verts = new FreeList(nVerts); this.index = new FreeList(nIndex); this.rows = new FreeList(instRows); this.rows.alloc(1); this.instRows = instRows;
    this.vb = this.buf(gl.ARRAY_BUFFER, nVerts * STRIDE); this.ib = this.buf(gl.ELEMENT_ARRAY_BUFFER, nIndex * 4);
    this.it = this.tex(gl.RGBA32F, INST_ROW * 4, instRows); this.rt = this.tex(gl.R32UI, RUN_W, RUN_H); r.state.reset();
    const ext = (t: WebGLTexture, name: string): ExternalTexture => { const e = new ExternalTexture(t as never); e.name = name; e.minFilter = e.magFilter = NearestFilter; e.generateMipmaps = false; return e; };
    this.instTex = ext(this.it, 'hevInst'); this.instTex.format = RGBAFormat; this.instTex.type = FloatType; this.runTex = ext(this.rt, 'hevRuns'); this.runTex.format = RedIntegerFormat; this.runTex.type = UnsignedIntType;
    this.geometry.boundingSphere = new Sphere(new Vector3(), Infinity); this.bind();
  }
  private buf(t: number, bytes: number): WebGLBuffer { const gl = this.gl, b = gl.createBuffer()!; gl.bindVertexArray(null); gl.bindBuffer(t, b); gl.bufferData(t, bytes, gl.STATIC_DRAW); gl.bindBuffer(t, null); return b; }
  private tex(fmt: number, w: number, h: number): WebGLTexture { const gl = this.gl, t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); return t; }
  /** A three attribútumai a nyers GL-pufferekre: a three InterleavedBuffer egytípusú, ezért típusonként egy „ál-puffer” mutat ugyanarra a GL-pufferre. */
  private bind(): void {
    const gl = this.gl, n = this.verts.size, data = (type: number, array: Float32Array | Int8Array | Uint8Array): InterleavedBuffer => Object.assign(new GLBufferAttribute(this.vb, type as never, 1, array.BYTES_PER_ELEMENT as 1 | 4, n), { stride: STRIDE / array.BYTES_PER_ELEMENT, isInterleavedBuffer: true, array }) as unknown as InterleavedBuffer;
    const f = data(gl.FLOAT, new Float32Array(1)), b = data(gl.BYTE, new Int8Array(1)), u = data(gl.UNSIGNED_BYTE, new Uint8Array(1)), at = (d: InterleavedBuffer, size: number, off: number, norm: boolean) => new InterleavedBufferAttribute(d, size, off, norm), g = this.geometry;
    g.setAttribute('position', at(f, 3, 0, false)); g.setAttribute('normal', at(b, 4, 12, true)); g.setAttribute('hevNS', at(u, 4, 12, false)); g.setAttribute('uv', at(f, 2, 4, false)); g.setAttribute('color', at(u, 3, 24, true));
    g.setIndex(new GLBufferAttribute(this.ib, gl.UNSIGNED_INT as never, 1, 4, this.index.size) as never);
  }
  private growBuf(t: number, old: WebGLBuffer, from: number, to: number): WebGLBuffer { const gl = this.gl, b = this.buf(t, to); gl.bindBuffer(gl.COPY_READ_BUFFER, old); gl.bindBuffer(gl.COPY_WRITE_BUFFER, b); gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, from); gl.bindBuffer(gl.COPY_READ_BUFFER, null); gl.bindBuffer(gl.COPY_WRITE_BUFFER, null); gl.deleteBuffer(old); this.grows++; return b; }
  grows = 0;
  allocVerts(n: number): number { let a = this.verts.alloc(n); if (a < 0) { const s = Math.ceil(Math.max(this.verts.size * 1.5, this.verts.size + n)); this.vb = this.growBuf(this.gl.ARRAY_BUFFER, this.vb, this.verts.size * STRIDE, s * STRIDE); this.verts.grow(s); this.bind(); a = this.verts.alloc(n); } return a; }
  allocIndex(n: number): number { let a = this.index.alloc(n); if (a < 0) { const s = Math.ceil(Math.max(this.index.size * 1.5, this.index.size + n)); this.ib = this.growBuf(this.gl.ELEMENT_ARRAY_BUFFER, this.ib, this.index.size * 4, s * 4); this.index.grow(s); this.bind(); a = this.index.alloc(n); } return a; }
  /** egész sorokat foglal (256 példány/sor); -1, ha betelt */
  allocRows(n: number): number { return this.rows.alloc(Math.ceil(n / INST_ROW)); }
  putVerts(at: number, src: Uint8Array, from: number, to: number): void { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, at * STRIDE + from, src, from, to - from); gl.bindBuffer(gl.ARRAY_BUFFER, null); this.uploadedBytes += to - from; }
  /** indexek a csúcsok helyére eltolva; a darabonként 64 KB-os szeletek miatt a másolás tizedmilliszekundum alatti */
  putIndex(at: number, src: Uint32Array, from: number, to: number, base: number): void { const gl = this.gl, s = this.scratch; gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); for (let i = from; i < to; i += s.length) { const n = Math.min(s.length, to - i); for (let k = 0; k < n; k++) s[k] = src[i + k] + base; gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, (at + i) * 4, s, 0, n); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); this.uploadedBytes += (to - from) * 4; }
  private bindTex(gt: WebGLTexture): void { const gl = this.gl, st = this.r.state as unknown as { activeTexture(u?: number): void; bindTexture(t: number, x: WebGLTexture): void; pixelStorei?(n: number, v: unknown): void }; st.activeTexture(); st.bindTexture(gl.TEXTURE_2D, gt); const ps = (n: number, v: number | boolean) => (st.pixelStorei ? st.pixelStorei(n, v) : gl.pixelStorei(n, v)); ps(gl.UNPACK_FLIP_Y_WEBGL, false); ps(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); ps(gl.UNPACK_ALIGNMENT, 4); }
  putInst(row: number, src: Float32Array, fromRow: number, rows: number): void { const gl = this.gl; this.bindTex(this.it); const full = Math.min(rows, Math.floor(src.length / (INST_ROW * 16)) - fromRow), o = fromRow * INST_ROW * 16; if (full > 0) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row + fromRow, INST_ROW * 4, full, gl.RGBA, gl.FLOAT, src, o); const rest = src.length / 16 - (fromRow + Math.max(0, full)) * INST_ROW; if (full < rows && rest > 0) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row + fromRow + Math.max(0, full), rest * 4, 1, gl.RGBA, gl.FLOAT, src, o + Math.max(0, full) * INST_ROW * 16); this.uploadedBytes += rows * INST_ROW * 64; }
  /** a darabok eltolása a lebegő origóhoz képest */
  setOffset(slot: number, x: number, y: number, z: number): void { this.offs[slot * 4] = x; this.offs[slot * 4 + 1] = y; this.offs[slot * 4 + 2] = z; this.offsDirty = true; }
  private offsDirty = false;
  flushOffsets(): void { if (!this.offsDirty) return; this.offsDirty = false; const gl = this.gl; this.bindTex(this.it); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.FLOAT, this.offs); }
  putRuns(src: Uint32Array, n: number): void { if (!n) return; const gl = this.gl, rows = Math.min(RUN_H, Math.ceil(n / RUN_W)); this.bindTex(this.rt); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RUN_W, rows, gl.RED_INTEGER, gl.UNSIGNED_INT, src, 0); }
  static readonly MAX_RUNS = RUN_W * RUN_H;
  get gpuBytes(): number { return this.verts.size * STRIDE + this.index.size * 4 + this.instRows * INST_ROW * 64; }
}
