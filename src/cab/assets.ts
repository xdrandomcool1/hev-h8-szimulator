// A fülkemodell betöltése: cab.json (csontok, állások, műszerek) + cab.bin (csúcspufferek). Készíti: tools/blender/cab.py.
import { BufferAttribute, BufferGeometry, ImageBitmapLoader, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';

type Buf = [offset: number, count: number];
export interface BoneDef {
  name: string; /** nyugalmi keret a kocsi keretében, oszlopfolytonos */ m: number[];
  type: 'rot' | 'slide' | 'rolo' | 'wiper'; axis?: [number, number, number]; /** fok vagy méter, állásonként */ vals?: number[]; sweep?: [number, number]; rest?: number;
  /** befoglaló a csont keretében */ box: [[number, number, number], [number, number, number]];
}
export interface GaugeDef { ind: string; max: number; k?: number }
interface MeshDef { verts: number; tris: number; pos: Buf; nrm: Buf; uv: Buf; lm: Buf; col: Buf; mat: Buf; bone: Buf; idx: Buf; kind: Buf }
export interface CabJson {
  meta: {
    opening: { half: number; y0: number; y1: number; pillarX: number }; desk: { y: number; tilt: number; lidZ: number[] }; sideWindow: { z0: number; z1: number; y0: number; y1: number };
    inner: { x: number; ceil: number; floor: number; rear: number }; lamps: Record<string, number>; gauges: Record<string, GaugeDef>; light?: number[];
  };
  bones: BoneDef[]; atlas: string; light: string; meshes: Record<'fix' | 'mozgo' | 'uveg' | 'kijelzo', MeshDef>; mirrors: { side: number; m: number[]; w: number; h: number }[];
}
export interface CabAssets { json: CabJson; bin: ArrayBuffer; tex: { atlas: Texture; light: Texture; detail: Texture } | null }

let assets: CabAssets | null = null;
export const cabAssets = (): CabAssets => { if (!assets) throw new Error('loadCabAssets() előbb kell'); return assets; };
export function setCabAssets(a: CabAssets): void { assets = a; }
export async function loadCabAssets(): Promise<void> {
  if (assets) return; const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const L = new ImageBitmapLoader(); L.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const tex = async (url: string, srgb: boolean, repeat: boolean, aniso: number): Promise<Texture> => {
    const t = new Texture(await L.loadAsync(base + url) as unknown as HTMLImageElement); t.flipY = false; t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; if (repeat) t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; t.name = url; return t;
  };
  const [json, bin, atlas, light, detail] = await Promise.all([fetch(base + 'models/cab.json').then((r) => r.json() as Promise<CabJson>), fetch(base + 'models/cab.bin').then((r) => r.arrayBuffer()), tex('tex/cab/atlas.webp', true, false, 8), tex('tex/cab/light.webp', false, false, 1), tex('tex/cab/detail.webp', false, true, 4)]);
  assets = { json, bin, tex: { atlas, light, detail } };
}

export function geometry(a: CabAssets, name: 'fix' | 'mozgo' | 'uveg' | 'kijelzo'): BufferGeometry {
  const d = a.json.meshes[name], g = new BufferGeometry(), f = (b: Buf) => new Float32Array(a.bin, b[0], b[1]);
  g.setAttribute('position', new BufferAttribute(f(d.pos), 3)); g.setAttribute('uv', new BufferAttribute(f(d.uv), 2)); g.setIndex(new BufferAttribute(new Uint32Array(a.bin, d.idx[0], d.idx[1]), 1));
  if (d.kind) { g.setAttribute('aKind', new BufferAttribute(f(d.kind), 1)); g.computeVertexNormals(); return g; }
  g.setAttribute('normal', new BufferAttribute(new Int8Array(a.bin, d.nrm[0], d.nrm[1]), 4, true)); g.setAttribute('aLm', new BufferAttribute(new Uint16Array(a.bin, d.lm[0], d.lm[1]), 2, true));
  g.setAttribute('aCol', new BufferAttribute(new Uint8Array(a.bin, d.col[0], d.col[1]), 4, true)); g.setAttribute('aMat', new BufferAttribute(new Uint8Array(a.bin, d.mat[0], d.mat[1]), 4, true));
  if (name === 'mozgo') { const b = new Uint8Array(a.bin, d.bone[0], d.bone[1]), w = new Uint8Array(b.length); for (let i = 0; i < w.length; i += 4) w[i] = 255; g.setAttribute('skinIndex', new BufferAttribute(b, 4)); g.setAttribute('skinWeight', new BufferAttribute(w, 4, true)); }
  return g;
}
