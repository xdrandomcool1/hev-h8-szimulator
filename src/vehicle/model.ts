// Az MXA-modell (public/models/mxa.glb) beolvasása és egy kisegység (M+P+M) összevont, csontozott geometriájának felépítése.
// three-független rész: parseGlb (a tests/vehicle.test.ts is ezt használja). A GLB-t a tools/blender/mxa.py készíti.
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import D from './decals.json' with { type: 'json' };

export interface Prim { material: string; position: Float32Array; normal: Int8Array; uv: Float32Array; color: Uint8Array; surf: Uint8Array; bone: Uint8Array; index: Uint16Array | Uint32Array }
export interface ModelExtras { panto: { z: number; y: number; base: number; l1: number; l2: number; head: number; headTop: number }; bogie: number; wheelbase: number; wheelRadius: number; doorTravel: number; end: number; doorsM: number[]; doorsP: number[] }
export interface RawModel { meshes: Map<string, Prim[]>; extras: ModelExtras }

/** Csontok egy kocsin belül; a kisegység csontja = kocsi * BONES + helyi. */
export const BONE = { body: 0, cab: 1, bogieA: 2, bogieB: 3, wheelA1: 4, wheelA2: 5, wheelB1: 6, wheelB2: 7, doorL0: 8, doorL1: 9, doorR0: 10, doorR1: 11, pantoLowA: 12, pantoLowB: 13, pantoUpA: 14, pantoUpB: 15, pantoHead: 16 } as const;
export const BONES = 17;

export function parseGlb(buf: ArrayBuffer): RawModel {
  const v = new DataView(buf), jl = v.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), base = 28 + jl;
  const N: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const get = (i: number) => {
    const a = g.accessors[i], b = g.bufferViews[a.bufferView], at = base + b.byteOffset, n = a.count * (b.byteStride ? b.byteStride / ({ 5120: 1, 5121: 1, 5123: 2, 5125: 4, 5126: 4 } as Record<number, number>)[a.componentType] : N[a.type]);
    switch (a.componentType) { case 5120: return new Int8Array(buf, at, n); case 5121: return new Uint8Array(buf, at, n); case 5123: return new Uint16Array(buf, at, n); case 5125: return new Uint32Array(buf, at, n); default: return new Float32Array(buf, at, n); }
  };
  const meshes = new Map<string, Prim[]>();
  for (const m of g.meshes) meshes.set(m.name, m.primitives.map((p: { attributes: Record<string, number>; indices: number; material: number }) => ({ material: g.materials[p.material].name, position: get(p.attributes.POSITION), normal: get(p.attributes.NORMAL), uv: get(p.attributes.TEXCOORD_0), color: get(p.attributes.COLOR_0), surf: get(p.attributes._SURF), bone: get(p.attributes._BONE), index: get(p.indices) }) as Prim));
  return { meshes, extras: g.scenes[0].extras };
}

/** Egy LOD egy anyagának geometriája a teljes kisegységre: M + P + M (a hátsó M saját lámpaazonosítóval és matricamezővel). */
export function unitGeometry(raw: RawModel, lod: '0' | '1' | '2' | 's', material: string): BufferGeometry | null {
  const src: { p: Prim; car: number }[] = [];
  for (const [car, n] of ['M', 'P', 'M'].entries()) for (const p of raw.meshes.get(n + lod) ?? []) if (p.material === material) src.push({ p, car });
  if (!src.length) return null;
  const nv = src.reduce((a, s) => a + s.p.position.length / 3, 0), ni = src.reduce((a, s) => a + s.p.index.length, 0);
  const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), col = new Uint8Array(nv * 4), surf = new Uint8Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let o = 0, k = 0;
  for (const { p, car } of src) {
    const n = p.position.length / 3; pos.set(p.position, o * 3); nrm.set(p.normal, o * 4); uv.set(p.uv, o * 2); col.set(p.color, o * 4); surf.set(p.surf, o * 4);
    for (let i = 0; i < n; i++) {
      si[(o + i) * 4] = car * BONES + p.bone[i * 4]; sw[(o + i) * 4] = 255;
      if (car === 2 && material === 'lamp' && p.surf[i * 4 + 3] < 2) surf[(o + i) * 4 + 3] += 7; // hátsó fülke: 7 = fehér, 8 = vörös
      if (car === 2 && material === 'decal') { const x = p.uv[i * 2] * D.w, y = (1 - p.uv[i * 2 + 1]) * D.h; if (x >= D.shiftX && y < D.shiftH) uv[(o + i) * 2 + 1] -= D.shift / D.h; }
    }
    for (let i = 0; i < p.index.length; i++) idx[k + i] = p.index[i] + o;
    o += n; k += p.index.length;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nrm, 4, true)); g.setAttribute('skinIndex', new BufferAttribute(si, 4)); g.setAttribute('skinWeight', new BufferAttribute(sw, 4, true));
  if (material !== 'shadow') { g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setAttribute('color', new BufferAttribute(col, 4, true)); g.setAttribute('aSurf', new BufferAttribute(surf, 4, true)); }
  g.setIndex(new BufferAttribute(idx, 1)); g.boundingSphere = new Sphere(new Vector3(0, 2, 0), 28.5); g.name = `mxa${lod}_${material}`; return g;
}
