// Darab → GPU-ra kész csomag (workerben fut). Egyetlen csúcs- és egyetlen indexpuffer darabonként, a háromszögek világhoz rögzített
// rácscellák szerint csoportosítva, hogy a látótér-vágás és a láthatósági sáv ~32–128 m-es egységekben dolgozhasson.
import type { ChunkOutput, ChunkSpec, MeshPart, Range } from '../core/types.ts';

/** csúcs: 28 bájt: pozíció f32×3 @0, normális i8×3 + darabhely u8 @12, uv f32×2 @16, szín u8×4 @24 */
export const STRIDE = 28;
/** cella: [min x,y,z, max x,y,z] + [tól-cella közepe x,z, fél; ig-cella közepe x,z, fél] a darab origójához képest */
export const CELL_F = 12;
export interface PackedPart { material: string; cast: boolean; from: number; to: number; cell0: number; cells: number }
export interface PackedInst { model: string; from: number; to: number; cell0: number; cells: number; maxScale: number }
export interface PackedChunk {
  verts: Uint8Array; index: Uint32Array; parts: PackedPart[]; insts: PackedInst[];
  /** példányrekord: 16 float: 3×4-es sorfolytonos mátrix, darabhely, szorzószín */
  inst: Float32Array; cellF: Float32Array; /** [kezdet, darab] indexben vagy példányban */ cellI: Uint32Array;
  bounds: [number, number, number, number, number, number]; atlas?: { size: number; strip: number; strips: ImageBitmap[] };
}
/** Láthatósági határhoz tartozó rácsméret. Egymásba ágyazottak, ezért egy határ két oldalán ugyanaz a cella dönt. */
export const gridOf = (b: number): number => (b <= 0 || b >= 1e8 ? 0 : b < 80 ? 32 : b < 300 ? 64 : 128);
export const INST_GRID = 32, SIGN_FAR = 700;
const morton = (x: number, y: number): number => { let r = 0; for (let i = 0; i < 12; i++) r += ((x >> i) & 1) * 2 ** (2 * i) + ((y >> i) & 1) * 2 ** (2 * i + 1); return r; };

export function packChunk(out: ChunkOutput, spec: ChunkSpec, slot: number, errors: string[] = []): PackedChunk {
  const meshes: MeshPart[] = [];
  for (const m of out.meshes) { // hibás csúcs: csak az érintett háromszög marad ki, és jelezzük
    let bad = 0; const P = m.position; for (let i = 0; i < P.length; i++) if (!(Math.abs(P[i]) < 1e6)) bad++;
    let index = m.index; if (bad) { const fin = (v: number) => Math.abs(P[v * 3]) < 1e6 && Math.abs(P[v * 3 + 1]) < 1e6 && Math.abs(P[v * 3 + 2]) < 1e6, k: number[] = []; for (let i = 0; i < index.length; i += 3) if (fin(index[i]) && fin(index[i + 1]) && fin(index[i + 2])) k.push(index[i], index[i + 1], index[i + 2]); errors.push(`${spec.id}: ${bad} hibás (NaN) koordináta, anyag ${m.material}, ${(index.length - k.length) / 3} háromszög kimarad`); index = new Uint32Array(k); }
    if (index.length) meshes.push(index === m.index ? m : { ...m, index });
  }
  let nv = 0, ni = 0, nn = 0; for (const m of meshes) { nv += m.position.length / 3; ni += m.index.length; } for (const q of out.instances) nn += q.matrix.length / 16;
  const verts = new Uint8Array(nv * STRIDE), F = new Float32Array(verts.buffer), I8 = new Int8Array(verts.buffer), index = new Uint32Array(ni), inst = new Float32Array(nn * 16), cf: number[] = [], ci: number[] = [], parts: PackedPart[] = [], insts: PackedInst[] = [];
  const OX = spec.ox, OZ = -spec.oy, B: PackedChunk['bounds'] = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], W = STRIDE / 4;
  let v0 = 0, i0 = 0;
  const rect = (cx: number, cz: number, g: number): void => { if (!g) { cf.push(0, 0, 0); return; } cf.push((Math.floor((OX + cx) / g) + 0.5) * g - OX, (Math.floor((OZ + cz) / g) + 0.5) * g - OZ, g / 2); };
  for (const m of meshes) {
    const n = m.position.length / 3, P = m.position, N = m.normal, U = m.uv, C = m.color, to = m.material === 'sign' ? Math.min(m.range[1], SIGN_FAR) : m.range[1], from = m.range[0];
    for (let i = 0; i < n; i++) {
      const f = (v0 + i) * W, b = f * 4, k = i * 3; F[f] = P[k]; F[f + 1] = P[k + 1]; F[f + 2] = P[k + 2];
      I8[b + 12] = Math.round(N[k] * 127); I8[b + 13] = Math.round(N[k + 1] * 127); I8[b + 14] = Math.round(N[k + 2] * 127); verts[b + 15] = slot; F[f + 4] = U[i * 2]; F[f + 5] = U[i * 2 + 1];
      if (C) { verts[b + 24] = C[k]; verts[b + 25] = C[k + 1]; verts[b + 26] = C[k + 2]; } else verts[b + 24] = verts[b + 25] = verts[b + 26] = 255; verts[b + 27] = 255;
    }
    const gf = gridOf(from), gt = gridOf(to), tris = m.index.length / 3, fin = Math.min(gf || 1e9, gt || 1e9), g = fin < 1e9 ? fin : spec.kind === 'global' ? 1024 : tris < 1200 ? 0 : 128;
    // háromszögek cellába sorolása a súlypont szerint, cellák Morton-sorrendben (szomszédos cellák = összefüggő indextartomány)
    const cells = new Map<number, number>(), key = new Float64Array(tris); let mx = 0, mz = 0; if (g) { mx = Math.floor((OX - 2 ** 11 * g) / g); mz = Math.floor((OZ - 2 ** 11 * g) / g); }
    for (let t = 0; t < tris; t++) { const a = m.index[t * 3] * 3, b = m.index[t * 3 + 1] * 3, c = m.index[t * 3 + 2] * 3, k = g ? morton(Math.floor((OX + (P[a] + P[b] + P[c]) / 3) / g) - mx, Math.floor((OZ + (P[a + 2] + P[b + 2] + P[c + 2]) / 3) / g) - mz) : 0; key[t] = k; cells.set(k, (cells.get(k) ?? 0) + 1); }
    const order = [...cells.keys()].sort((a, b) => a - b), at = new Map<number, number>(), cell0 = ci.length / 2; let q = i0; for (const k of order) { at.set(k, q); ci.push(q, cells.get(k)! * 3); q += cells.get(k)! * 3; }
    const box = new Float32Array(order.length * 6), idx = new Map(order.map((k, i) => [k, i])); for (let i = 0; i < order.length; i++) { box[i * 6] = box[i * 6 + 1] = box[i * 6 + 2] = 1e9; box[i * 6 + 3] = box[i * 6 + 4] = box[i * 6 + 5] = -1e9; }
    for (let t = 0; t < tris; t++) { const w = at.get(key[t])!, e = idx.get(key[t])! * 6; at.set(key[t], w + 3); for (let j = 0; j < 3; j++) { const v = m.index[t * 3 + j]; index[w + j] = v0 + v; for (let d = 0; d < 3; d++) { const c = P[v * 3 + d]; if (c < box[e + d]) box[e + d] = c; if (c > box[e + 3 + d]) box[e + 3 + d] = c; } } }
    order.forEach((_, i) => { const e = i * 6; for (let d = 0; d < 6; d++) { cf.push(box[e + d]); B[d] = d < 3 ? Math.min(B[d], box[e + d]) : Math.max(B[d], box[e + d]); }
      // a cella helyét egy benne lévő háromszögből vesszük, nem a dobozból, mert a doboz átlóghat
      const t = ci[(cell0 + i) * 2], c = [0, 0]; for (let j = 0; j < 3; j++) { const v = (index[t + j] - v0) * 3; c[0] += P[v] / 3; c[1] += P[v + 2] / 3; } rect(c[0], c[1], gf); rect(c[0], c[1], gt); });
    parts.push({ material: m.material, cast: m.cast, from, to, cell0, cells: order.length }); v0 += n; i0 += m.index.length;
  }
  let r0 = 0;
  for (const p of out.instances) {
    const n = p.matrix.length / 16, M = p.matrix, g = INST_GRID, mx = Math.floor(OX / g) - 2048, mz = Math.floor(OZ / g) - 2048, ks = new Float64Array(n), ord = Array.from({ length: n }, (_, i) => i); let ms = 0;
    for (let i = 0; i < n; i++) { ks[i] = morton(Math.floor((OX + M[i * 16 + 12]) / g) - mx, Math.floor((OZ + M[i * 16 + 14]) / g) - mz); for (let c = 0; c < 3; c++) ms = Math.max(ms, Math.hypot(M[i * 16 + c * 4], M[i * 16 + c * 4 + 1], M[i * 16 + c * 4 + 2])); }
    if (!Number.isFinite(ms) || !n) { if (n) errors.push(`${spec.id}: NaN példány, modell ${p.model}`); continue; }
    ord.sort((a, b) => ks[a] - ks[b]); const cell0 = ci.length / 2; let k = -1, box: number[] = [], start = 0, cnt = 0, cc = [0, 0];
    const flush = (): void => { if (!cnt) return; ci.push(start, cnt); cf.push(...box); for (let d = 0; d < 6; d++) B[d] = d < 3 ? Math.min(B[d], box[d]) : Math.max(B[d], box[d]); rect(cc[0], cc[1], g); rect(cc[0], cc[1], g); };
    for (let j = 0; j < n; j++) {
      const i = ord[j], s = i * 16, d = (r0 + j) * 16, x = M[s + 12], y = M[s + 13], z = M[s + 14]; if (ks[i] !== k) { flush(); k = ks[i]; start = r0 + j; cnt = 0; box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; cc = [x, z]; }
      cnt++; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.min(box[2], z); box[3] = Math.max(box[3], x); box[4] = Math.max(box[4], y); box[5] = Math.max(box[5], z);
      inst.set([M[s], M[s + 4], M[s + 8], x, M[s + 1], M[s + 5], M[s + 9], y, M[s + 2], M[s + 6], M[s + 10], z, slot, p.color ? p.color[i * 3] : 1, p.color ? p.color[i * 3 + 1] : 1, p.color ? p.color[i * 3 + 2] : 1], d);
    }
    flush(); insts.push({ model: p.model, from: (p.range as Range)[0], to: p.range[1], cell0, cells: ci.length / 2 - cell0, maxScale: ms }); r0 += n;
  }
  if (B[0] > B[3]) B.fill(0);
  return { verts, index, parts, insts, inst: r0 === nn ? inst : inst.slice(0, r0 * 16), cellF: new Float32Array(cf), cellI: new Uint32Array(ci), bounds: B };
}
export const transferList = (p: PackedChunk): Transferable[] => [p.verts.buffer, p.index.buffer, p.inst.buffer, p.cellF.buffer, p.cellI.buffer, ...(p.atlas?.strips ?? [])] as Transferable[];
