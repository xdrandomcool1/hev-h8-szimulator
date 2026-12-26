// Textúrabetöltés a public/tex alól: gyorstárazva, a fő szálon kívül dekódolva; a WorldView indulás előtt megvárja és előre feltölti őket.
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';

const cache = new Map<string, Texture>(), waiting = new Set<Promise<unknown>>();
export const textureErrors: string[] = [];
export interface TexOptions { /** színtextúra (albedó, emisszió): true; adat (normál, érdesség): false */ srgb?: boolean; anisotropy?: number }
/** path a public/tex/ alatt, pl. 'terrain/grass_albedo.webp' */
export function tex(path: string, o: TexOptions = {}): Texture {
  const key = `${path}|${o.srgb ? 1 : 0}`, had = cache.get(key); if (had) return had;
  const t = new Texture(); cache.set(key, t); t.name = path;
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = o.anisotropy ?? 8; t.colorSpace = o.srgb ? SRGBColorSpace : NoColorSpace; t.flipY = false; t.userData.pending = true;
  const url = new URL('tex/' + path, document.baseURI).href;
  const p = fetch(url).then((r) => { if (!r.ok || !(r.headers.get('content-type') ?? 'image').startsWith('image')) throw new Error(`${r.status} ${r.headers.get('content-type')}`); return r.blob(); })
    .then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
    .then((bmp) => { t.image = bmp; t.needsUpdate = true; t.userData.pending = false; })
    .catch((e) => { textureErrors.push(`${path}: ${e}`); console.error('textúra:', path, e); }).finally(() => waiting.delete(p));
  waiting.add(p); return t;
}
export const texturesPending = (): number => waiting.size;
export async function texturesReady(): Promise<void> { while (waiting.size) await Promise.all([...waiting]); }
