/// <reference lib="webworker" />
// Darabépítő worker: rétegek → MeshBuilder → GPU-ra kész csomag (render/pack.ts). A synth kérés szintetikus terhelés méréshez (render/synth.ts).
import { WorldContext, type WorldData } from './context.ts';
import { buildChunk } from './layers.ts';
import { packChunk, transferList, type PackedChunk } from '../render/pack.ts';
import { addSynthetic } from '../render/synth.ts';

let world: Promise<WorldContext>;
async function load(base: string): Promise<WorldContext> {
  const j = (f: string) => fetch(base + f).then((r) => r.json());
  const [track, demMeta, osm, stations, dem] = await Promise.all([j('track.json'), j('dem.json'), j('osm.json'), j('stations.json'), fetch(base + 'dem.bin').then((r) => r.arrayBuffer())]);
  return new WorldContext({ track, demMeta, osm, stations, dem: new Uint16Array(dem) } as WorldData);
}
const STRIP = 256;
/** A feliratatlasz csíkokban megy át, hogy a feltöltése több képkockára osztható legyen; az üres alja kimarad. */
async function strips(bmp: ImageBitmap): Promise<PackedChunk['atlas']> {
  const n = bmp.width, small = new OffscreenCanvas(64, Math.ceil(n / STRIP)), g = small.getContext('2d', { willReadFrequently: true })!; g.drawImage(bmp, 0, 0, small.width, small.height);
  const d = g.getImageData(0, 0, small.width, small.height).data; let last = 0; for (let y = 0; y < small.height; y++) for (let x = 0; x < small.width; x++) if (d[(y * small.width + x) * 4 + 3]) last = y;
  const out = await Promise.all(Array.from({ length: Math.min(small.height, last + 2) }, (_, i) => createImageBitmap(bmp, 0, i * STRIP, n, STRIP, { premultiplyAlpha: 'none' }))); bmp.close(); return { size: n, strip: STRIP, strips: out };
}
self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m.type === 'init') { world = load(m.base); await world; self.postMessage({ type: 'ready' }); return; }
  if (m.type === 'build') {
    const w = await world, spec = w.chunks.find((c) => c.id === m.id)!, t = performance.now();
    const { out, ms, errors } = buildChunk(w, spec, m.only); if (m.synth) { const s = performance.now(); addSynthetic(out, spec, w, m.synth); ms.synth = Math.round(performance.now() - s); }
    const t1 = performance.now(), pack = packChunk(out, spec, m.slot, errors); if (out.atlas) pack.atlas = await strips(out.atlas);
    ms.csomagolás = Math.round(performance.now() - t1);
    self.postMessage({ type: 'chunk', id: m.id, pack, ms, total: performance.now() - t, errors }, transferList(pack));
  }
};
